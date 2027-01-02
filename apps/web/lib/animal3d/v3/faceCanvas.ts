// The face marks of the v3 animals as ONE transparent picture over the face window, drawn from the ORIGINAL art's crops (public/animal3d-v3/marks) and the 2D look sprites (public/profile-default/looks) with the 2D maths:
//   look null = the original painting's own marks; soft = blush + lashes, normal = pink round swirls, bold = brows + swirls in the member colour (lib/profile/looks.json: the same layers, anchors and tints as the 2D default avatar).
// Member colour: forehead marks, blush and swirls go through recolourAnimalPixels / regionTarget of lib/profile (the 2D reference); colour null = the painting's own colours. Pictures are shared between avatars (cache per animal, look, colour).
import * as THREE from 'three';
import type { MemberColorId } from '@/lib/planet/memberColor';
import { anchorOf, layersOf, LOOK_SPRITE_PPU, placementsFor, resolveTint, tintColour, type LookId } from '@/lib/profile/looksOverlay';
import type { Tint } from '@/lib/profile/palettes';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { REGION_NAMES } from '@/lib/profile/defaultProfile';
import { oklabToRgb, recolourAnimalPixels, regionTarget, rgbToOklab, statsOf, tintsOf } from '@/lib/profile/recolourAnimal';
import type { FaceSpec, V3AnimalId } from './animalFace';

export type Ellipse = { u: number; dy: number; rx: number; ry: number; peak: number[]; profile: number[] };
export type MarkInfo = { name: string; kind: string; u: number; dy: number; w: number; h: number; file?: string; colour?: number[]; bgRgb?: number[]; strokes?: { pts: { u: number; dy: number; w: number }[] }[]; ellipse?: Ellipse };
export type Marks = { list: MarkInfo[]; img: Map<string, HTMLImageElement> };
export const V3_BASE = '/animal3d-v3', SPRITES = '/profile-default/looks';
export const loadImage = (url: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(url)); i.src = url; });
const marksOf = new Map<string, Promise<Marks>>(), sprites = new Map<string, Promise<HTMLImageElement>>(), faces = new Map<string, Promise<THREE.CanvasTexture>>();
export function loadMarks(a: V3AnimalId): Promise<Marks> {
  let p = marksOf.get(a); if (!p) { p = (async () => { const list = ((await (await fetch(`${V3_BASE}/marks/${a}.marks.json`)).json()) as { marks: MarkInfo[] }).marks; const img = new Map<string, HTMLImageElement>(); await Promise.all(list.filter((m) => m.file && !m.ellipse).map(async (m) => { img.set(m.name, await loadImage(`${V3_BASE}/marks/${m.file}`)); })); return { list, img }; })(); p.catch(() => marksOf.delete(a)); marksOf.set(a, p); }
  return p;
}
const sprite = (n: string) => { let p = sprites.get(n); if (!p) { p = loadImage(`${SPRITES}/${n}.png`); p.catch(() => sprites.delete(n)); sprites.set(n, p); } return p; };
const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return [c, c.getContext('2d', { willReadFrequently: true })!]; };
const REGION = { forehead: 5, cheek: 6, blush: 7 } as const;

/** the face picture of (animal, look, colour); size 1024 px over the window */
export function faceTexture(a: V3AnimalId, S: FaceSpec, look: LookId | null, colour: MemberColorId | null): Promise<THREE.CanvasTexture> {
  const key = `${a}|${look ?? ''}|${colour ?? ''}`; let p = faces.get(key);
  if (!p) { p = draw(a, S, look, colour); p.catch(() => faces.delete(key)); faces.set(key, p); } return p;
}
async function draw(a: V3AnimalId, S: FaceSpec, look: LookId | null, colour: MemberColorId | null): Promise<THREE.CanvasTexture> {
  const M = await loadMarks(a); const pa = a as ProfileAnimalId; const stats = statsOf(pa); const tints = colour ? tintsOf(pa, colour) : stats; const byName: Record<string, Tint> = {}; REGION_NAMES.forEach((n, i) => { const t = tints[i]; if (t) byName[n] = t; });
  const W = S.window, SC = 1024 / (2 * W.u); const [cv, c] = canvas(1024, (W.bottom - W.top) * SC); const CX = (u: number) => (u + W.u) * SC, CY = (dy: number) => (dy - W.top) * SC;
  const shift = (im: HTMLImageElement, region: number): HTMLCanvasElement | HTMLImageElement => { if (!colour || !tints[region]) return im; const [t, tc] = canvas(im.width, im.height); tc.drawImage(im, 0, 0); const d = tc.getImageData(0, 0, t.width, t.height); const st = stats.slice(); if (!st[region]) { /* the fox has no 2D region map: the mark's own mean is the source */ let n = 0; const q = [0, 0, 0]; for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] > 150) { const l = rgbToOklab(d.data[i], d.data[i + 1], d.data[i + 2]); for (let k = 0; k < 3; k++) q[k] += l[k]; n++; } if (!n) return im; st[region] = { L: q[0] / n, C: Math.hypot(q[1], q[2]) / n, h: ((Math.atan2(q[2], q[1]) * 180) / Math.PI + 360) % 360 }; } d.data.set(recolourAnimalPixels(d.data, t.width, t.height, new Uint8Array(t.width * t.height).fill(region), st, tints)); tc.putImageData(d, 0, 0); return t; };
  const tinted = (im: HTMLImageElement | HTMLCanvasElement, t: Tint, flat = false) => { const [q, qc] = canvas(im.width, im.height); qc.drawImage(im, 0, 0); const d = qc.getImageData(0, 0, q.width, q.height), o = d.data; for (let i = 0; i < o.length; i += 4) { if (!o[i + 3]) continue; const g = flat ? 0.9 : (o[i] * 0.299 + o[i + 1] * 0.587 + o[i + 2] * 0.114) / 255; const r = tintColour(t, g); o[i] = r[0]; o[i + 1] = r[1]; o[i + 2] = r[2]; } qc.putImageData(d, 0, 0); return q; };
  const stamp = (m: MarkInfo, im: CanvasImageSource | undefined) => { if (im) c.drawImage(im, CX(m.u) - (m.w * SC) / 2, CY(m.dy) - (m.h * SC) / 2, m.w * SC, m.h * SC); };
  const art = (re: RegExp) => M.list.filter((m) => re.test(m.name)); const bl = M.list.filter((m) => m.ellipse), artSwirl = art(/^swirl/);
  // blush: the measured soft ellipse of the painting (both sides averaged), its colour moved like the 2D blush region
  if (bl.length && (look === null || look === 'soft')) {
    const av = (f: (e: Ellipse) => number) => bl.reduce((s, m) => s + f(m.ellipse as Ellipse), 0) / bl.length; const prof = (bl[0].ellipse as Ellipse).profile.map((_, i) => av((e) => e.profile[i])); let col = [0, 1, 2].map((k) => av((e) => e.peak[k])); const fur = bl[0].bgRgb; const al = Math.max(0.15, prof[0]);
    if (colour && fur && stats[7] && tints[7]) { const mix = col.map((v, k) => fur[k] + (v - fur[k]) * al); const l = rgbToOklab(Math.round(mix[0]), Math.round(mix[1]), Math.round(mix[2])); const n = regionTarget(l[0], l[1], l[2], stats[7], tints[7]); const to = oklabToRgb(n[0], n[1], n[2]); col = to.map((v, k) => Math.max(0, Math.min(255, fur[k] + (v - fur[k]) / al))); }
    for (const s of [-1, 1]) { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); prof.forEach((v, i) => g.addColorStop(Math.min(1, (i + 0.5) / prof.length), `rgba(${col.map(Math.round).join(',')},${v.toFixed(3)})`)); g.addColorStop(1, `rgba(${col.map(Math.round).join(',')},0)`); c.save(); c.translate(CX(s * av((e) => Math.abs(e.u))), CY(av((e) => e.dy))); c.scale(av((e) => e.rx) * 1.5 * SC, av((e) => e.ry) * 1.5 * SC); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill(); c.restore(); }
  }
  for (const m of art(/^(moon|petals|spiral)/)) { const im = M.img.get(m.name); if (im) stamp(m, m.name === 'moon' ? im : shift(im, REGION.forehead)); } // the wolf's moon is cream in the painting and stays cream in every colour (the 2D tint would hide it on the blue fur)
  if (look === null) { for (const m of artSwirl) { const im = M.img.get(m.name); if (im) stamp(m, shift(im, REGION.cheek)); } for (const m of art(/^lash/)) stamp(m, M.img.get(m.name)); }
  else {
    // the 2D look layers at their 2D anchors (art px -> head widths); an animal whose painting already has swirls keeps that drawing for the coloured swirl
    const A = S.art, an = anchorOf(pa);
    if (an) for (const q of placementsFor(an, layersOf(look))) { if (q.sprite.startsWith('swirl') && look === 'bold' && artSwirl.length) continue; if (q.sprite === 'blush' && bl.length) continue;
      const src = await sprite(q.sprite); if (an && (q.sprite === 'lash' || q.sprite === 'brow')) { const sd = q.mirror ? 1 : -1; q.cx = A.cx + sd * S.lens.du * A.hw; q.cy = A.eyeY + S.lens.dy * A.hw; q.scale = S.lens.r * A.hw; q.rot = 0; } // sit on OUR lenses (level, same size), not on the slightly tilted painted pair: a lower left lens hid its lashes
      const t = q.tint ? resolveTint(q.tint, byName) : null; const im = t ? tinted(src, t) : src; const k = (q.scale / LOOK_SPRITE_PPU / A.hw) * SC; c.save(); c.globalAlpha = Math.min(1, q.opacity); c.translate(CX((q.cx - A.cx) / A.hw), CY((q.cy - A.eyeY) / A.hw)); c.rotate(q.rot); c.scale(q.mirror ? -k : k, k); c.drawImage(im, -src.width / 2, -src.height / 2); c.restore(); }
    if (look === 'bold' || (look === 'normal' && !an?.swirl)) { const t = resolveTint('swirl', byName); for (const m of artSwirl) { const im = M.img.get(m.name); if (im) stamp(m, t ? shift(im, REGION.cheek) : im); } }
  }
  for (const m of art(/^mouth/)) stamp(m, M.img.get(m.name));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = true; return t;
}
