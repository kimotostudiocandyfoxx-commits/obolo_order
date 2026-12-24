/**
 * Default-profile "looks" (ふんわり soft / ふつう normal / きりっと bold) composited over the recoloured base (design/spec/moon-core/PROFILE-DEFAULT.md, "Looks").
 * PURE: typed arrays in, typed array out, no DOM. TypeScript twin of scripts/profile/looks-core.mjs (the script is the reference; looksOverlay.test.ts compares
 * the two pixel for pixel). Data (layer lists per look, per-animal anchors measured from the sunglasses / region maps) = looks.json, shared with the script.
 * Browser plan: after recolourAnimal(...) (once per profile, result cached) call applyLook with the decoded sprite pixels (small transparent PNGs, loaded once
 * and shared by all animals), then cache the final bitmap; never per frame. Phase D wires the picker; animals.ts / core types are not touched here.
 */
import { type ProfileAnimalId } from './defaultProfile';
import { gamutAB, oklabToRgb } from './recolourAnimal';
import { type Tint } from './palettes';
import looksJson from './looks.json';

export const LOOK_IDS = ['soft', 'normal', 'bold'] as const;
export type LookId = (typeof LOOK_IDS)[number];
export const LOOK_JA: Record<LookId, string> = { soft: 'ふんわり', normal: 'ふつう', bold: 'きりっと' };
export const isLookId = (s: unknown): s is LookId => typeof s === 'string' && (LOOK_IDS as readonly string[]).includes(s);

export type Blush = { cx: number; cy: number; r: number };
export type LookAnchor = { lensL: { cx: number; cy: number }; lensR: { cx: number; cy: number }; r: number; blush?: (Blush | null)[]; blushStrength?: number; swirl?: boolean; swirlS?: number; swirlDx?: number; swirlDy?: number; paintedLash?: boolean; lashZone?: { r1: number; a0: number; a1: number; frame: number }; blushFur?: { region: string; L: number; C: number; h: number } };
export type LookLayer = { sprite: string; anchor: 'lens' | 'blush' | 'swirl'; tint?: string; opacity?: number };
export type Placement = { sprite: string; tint: string | null; opacity: number; cx: number; cy: number; scale: number; rot: number; mirror: boolean };
export type Sprite = { w: number; h: number; data: Uint8Array | Uint8ClampedArray };
export type LookFix = { blushOff?: boolean; lashOff?: boolean };
type LooksFile = { ppu: number; sprites: Record<string, { tint?: boolean }>; looks: Record<LookId, LookLayer[]>; fixes?: Partial<Record<LookId, LookFix>>; anchors: Record<string, LookAnchor> };
const DATA = looksJson as unknown as LooksFile;

export const LOOK_SPRITE_NAMES = Object.keys(DATA.sprites);
export const LOOK_SPRITE_PPU = DATA.ppu;
export const anchorOf = (animal: ProfileAnimalId): LookAnchor => DATA.anchors[animal];
export const fixesOf = (look: LookId): LookFix => DATA.fixes?.[look] ?? {};
export const layersOf = (look: LookId): LookLayer[] => DATA.looks[look];

/** the layer placements of one animal's look */
export function placementsFor(anchor: LookAnchor, layers: LookLayer[]): Placement[] {
  const { lensL, lensR, r } = anchor; const tilt = Math.atan2(lensR.cy - lensL.cy, lensR.cx - lensL.cx);
  const out: Placement[] = [];
  for (const l of layers) {
    const sprite = l.sprite; const base = { sprite, tint: l.tint ?? null, opacity: l.opacity ?? 1 };
    if (l.anchor === 'lens') {
      out.push({ ...base, cx: lensL.cx, cy: lensL.cy, scale: r, rot: tilt, mirror: false });
      out.push({ ...base, cx: lensR.cx, cy: lensR.cy, scale: r, rot: tilt, mirror: true });
    } else if (l.anchor === 'blush') {
      const bl = anchor.blush ?? [null, null];
      for (const [i, lens] of [[0, lensL], [1, lensR]] as const) {
        const b = bl[i]; const sgn = i === 0 ? -1 : 1;
        const c = b ?? { cx: lens.cx + sgn * 0.9 * r, cy: lens.cy + 1.7 * r, r: 0.6 * r };
        out.push({ ...base, opacity: base.opacity * (anchor.blushStrength ?? 1), cx: c.cx, cy: c.cy, scale: (c.r * 1.35) / 1.5, rot: 0, mirror: false });
      }
    } else if (l.anchor === 'swirl') {
      if (!anchor.swirl) continue; // only the animals whose face suits swirl cheeks (looks.json anchors.<animal>.swirl)
      const bl = anchor.blush ?? [null, null];
      for (const [i, lens] of [[0, lensL], [1, lensR]] as const) {
        const b = bl[i]; const sgn = i === 0 ? -1 : 1; const c = b ?? { cx: lens.cx + sgn * 0.9 * r, cy: lens.cy + 1.7 * r };
        out.push({ ...base, cx: c.cx + (anchor.swirlDx ?? 0) * sgn * r, cy: c.cy + (anchor.swirlDy ?? 0) * r, scale: (anchor.swirlS ?? 0.55) * r, rot: 0, mirror: i === 1 });
      }
    }
  }
  return out;
}

const BLUSH_ID = 7;
/**
 * palette tints (array by region id, as recolourPixels takes them) for a look: with blushOff the blush region (id 7) is recoloured to the fur around it
 * (anchor.blushFur: { region, L, C, h }; region 'fixed' = the unrecoloured fur colour measured around the cheek, any other region name = that region's palette tint),
 * so no cheek colour is left and the fur texture stays. Returns the same array when nothing changes.
 */
export function lookTints(anchor: LookAnchor, fix: LookFix, tints: (Tint | null)[]): (Tint | null)[] {
  if (!fix?.blushOff || !anchor.blushFur || !tints[BLUSH_ID]) return tints;
  const f = anchor.blushFur; const names = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
  const t: Tint = f.region === 'fixed' ? { L: f.L, C: f.C, h: f.h } : tints[names.indexOf(f.region)] ?? { L: f.L, C: f.C, h: f.h };
  const out = tints.slice(); out[BLUSH_ID] = { L: t.L, C: t.C, h: t.h }; return out;
}

/**
 * Paint out the lashes drawn into the base art of some animals (anchor.paintedLash). Per lens: the glasses (dark connected component holding the lens centre) grown by the
 * frame width (anchor.lashZone.frame, in lens radii) is protected; in the wedge outside it (lashZone: r1 = reach in lens radii, a0..a1 = degrees above the outward horizontal,
 * head tilt followed; hand-tuned per animal) every pixel far darker than the fur (min(80th percentile luma - 55, 120)) is replaced by the mean of the light fur pixels around it
 * (11 x 11 window, wedge + a margin). Mask grown 2 px (full) + 1 px (half strength). Pure, deterministic.
 */
export function eraseLashes(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, anchor: LookAnchor): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba); if (!anchor.paintedLash) return out;
  const { lensL, lensR, r } = anchor; const tilt = Math.atan2(lensR.cy - lensL.cy, lensR.cx - lensL.cx); const co = Math.cos(tilt), si = Math.sin(tilt);
  const z = anchor.lashZone ?? { r1: 1.9, a0: 10, a1: 70, frame: 0.22 };
  const luma = (q: number) => 0.299 * rgba[q] + 0.587 * rgba[q + 1] + 0.114 * rgba[q + 2];
  for (const [side, lens] of [[-1, lensL], [1, lensR]] as const) {
    const R = Math.ceil((z.r1 + 0.4) * r + 8); const x0 = Math.max(0, Math.floor(lens.cx - R)), x1 = Math.min(w - 1, Math.ceil(lens.cx + R)), y0 = Math.max(0, Math.floor(lens.cy - R)), y1 = Math.min(h - 1, Math.ceil(lens.cy + R));
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1; const at = (i: number, j: number) => ((y0 + j) * w + x0 + i) * 4;
    // 1. the glasses = the dark connected component (luma < 80, within 1.1 lens radii of the centre) holding the lens centre, grown by the frame width (gold rim + its outline) = protected
    const glass = new Uint8Array(bw * bh); const c0 = Math.round(lens.cx) - x0, c1 = Math.round(lens.cy) - y0; const stack: number[] = [c1 * bw + c0]; glass[c1 * bw + c0] = 1;
    while (stack.length) { const k = stack.pop() as number; const i = k % bw, j = (k - i) / bw; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= bw || jj >= bh || glass[jj * bw + ii]) continue; if (Math.hypot(ii + x0 + 0.5 - lens.cx, jj + y0 + 0.5 - lens.cy) <= 1.1 * r && luma(at(ii, jj)) < 80) { glass[jj * bw + ii] = 1; stack.push(jj * bw + ii); } } }
    const P = Math.round(z.frame * r); const prot = new Uint8Array(bw * bh);
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { if (!glass[j * bw + i]) continue; for (let dj = -P; dj <= P; dj++) for (let di = -P; di <= P; di++) { const jj = j + dj, ii = i + di; if (di * di + dj * dj <= P * P && jj >= 0 && jj < bh && ii >= 0 && ii < bw) prot[jj * bw + ii] = 1; } }
    // 2. zone: 1 = wedge outside the glasses (candidate lash pixels), 2 = margin fur allowed as a colour source
    const zone = new Uint8Array(bw * bh); const ys: number[] = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = x - x0, j = y - y0; if (prot[j * bw + i]) continue;
      const dx = x + 0.5 - lens.cx, dy = y + 0.5 - lens.cy; const lx = side * (dx * co + dy * si), ly = -dx * si + dy * co; // lx outward, ly down
      const d = Math.hypot(lx, ly), up = (Math.atan2(-ly, lx) * 180) / Math.PI; // degrees above the outward horizontal
      if (d <= z.r1 * r && up >= z.a0 && up <= z.a1) { zone[j * bw + i] = 1; ys.push(luma(at(i, j))); }
      else if (d <= (z.r1 + 0.35) * r && up >= z.a0 - 4 && up <= z.a1 + 12) zone[j * bw + i] = 2;
    }
    if (ys.length < 50) continue; ys.sort((p, q) => p - q); const fur = ys[Math.floor(ys.length * 0.8)]; const thr = Math.min(fur - 55, 120); // lashes are far darker than the fur around them
    const dark = new Uint8Array(bw * bh); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) if (zone[j * bw + i] === 1 && luma(at(i, j)) < thr) dark[j * bw + i] = 1;
    const grow = (src: Uint8Array, n: number) => { const g = new Uint8Array(src); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { if (!src[j * bw + i]) continue; for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) { const jj = j + dj, ii = i + di; if (jj >= 0 && jj < bh && ii >= 0 && ii < bw && zone[jj * bw + ii]) g[jj * bw + ii] = 1; } } return g; };
    const m2 = grow(dark, 2), m3 = grow(dark, 3); const srcOk = new Uint8Array(bw * bh);
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const k = j * bw + i; srcOk[k] = zone[k] && !m3[k] && luma(at(i, j)) >= thr + 20 ? 1 : 0; }
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
      const k = j * bw + i; if (!m3[k]) continue; const wgt = m2[k] ? 1 : 0.5;
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let dj = -5; dj <= 5; dj++) for (let di = -5; di <= 5; di++) { const jj = j + dj, ii = i + di; if (jj < 0 || jj >= bh || ii < 0 || ii >= bw || !srcOk[jj * bw + ii]) continue; const q = at(ii, jj); sr += rgba[q]; sg += rgba[q + 1]; sb += rgba[q + 2]; n++; }
      if (!n) continue; const o = at(i, j); const ia = 1 - wgt;
      out[o] = rgba[o] * ia + (sr / n) * wgt; out[o + 1] = rgba[o + 1] * ia + (sg / n) * wgt; out[o + 2] = rgba[o + 2] * ia + (sb / n) * wgt;
    }
  }
  return out;
}

/** grey shading (0..1) + palette tint -> sRGB bytes */
export function tintColour(t: Tint, g: number): [number, number, number] {
  const L = Math.min(0.99, Math.max(0.3, t.L + (g - 0.9) * 0.6));
  const ab = gamutAB(L, t.C, t.h);
  return oklabToRgb(L, ab[0], ab[1]);
}

/** rgba = the recoloured base pixels; sprites by name; tints = the palette tints by region name ('boot' ...). Returns a new array. */
export function compositePlacements(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, placements: Placement[], sprites: Record<string, Sprite>, ppu: number, tints: Record<string, Tint>): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  for (const pl of placements) {
    const sp = sprites[pl.sprite]; if (!sp) continue; const tint = pl.tint ? tints[pl.tint] : null;
    const halfSprite = (Math.hypot(sp.w, sp.h) / 2 / ppu) * pl.scale;
    const x0 = Math.max(0, Math.floor(pl.cx - halfSprite)), x1 = Math.min(w - 1, Math.ceil(pl.cx + halfSprite));
    const y0 = Math.max(0, Math.floor(pl.cy - halfSprite)), y1 = Math.min(h - 1, Math.ceil(pl.cy + halfSprite));
    const co = Math.cos(pl.rot), si = Math.sin(pl.rot), k = ppu / pl.scale;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - pl.cx, dy = y + 0.5 - pl.cy;
      let lx = dx * co + dy * si; const ly = -dx * si + dy * co; if (pl.mirror) lx = -lx;
      const u = lx * k + sp.w / 2 - 0.5, v = ly * k + sp.h / 2 - 0.5;
      const iu = Math.floor(u), iv = Math.floor(v); const fu = u - iu, fv = v - iv;
      let pr = 0, pg = 0, pb = 0, pa = 0;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const xx = iu + i, yy = iv + j; if (xx < 0 || yy < 0 || xx >= sp.w || yy >= sp.h) continue;
        const wt = (i ? fu : 1 - fu) * (j ? fv : 1 - fv); const q = (yy * sp.w + xx) * 4; const a = (sp.data[q + 3] / 255) * wt;
        pr += sp.data[q] * a; pg += sp.data[q + 1] * a; pb += sp.data[q + 2] * a; pa += a;
      }
      const alpha = pa * pl.opacity; if (alpha <= 0.002) continue;
      let sr: number, sg: number, sb: number;
      if (tint) { const c = tintColour(tint, pr / pa / 255); sr = c[0]; sg = c[1]; sb = c[2]; } else { sr = pr / pa; sg = pg / pa; sb = pb / pa; }
      const o = (y * w + x) * 4; const ia = 1 - alpha;
      out[o] = out[o] * ia + sr * alpha; out[o + 1] = out[o + 1] * ia + sg * alpha; out[o + 2] = out[o + 2] * ia + sb * alpha;
    }
  }
  return out;
}

/** the palette tints to recolour with for (animal, look): blushOff looks (ふつう / きりっと) turn the blush region into fur colour. Call recolourAnimalPixels with these, THEN applyLook. */
export function recolourTintsFor(animal: ProfileAnimalId, look: LookId, tints: (Tint | null)[]): (Tint | null)[] { return lookTints(anchorOf(animal), fixesOf(look), tints); }

/** the whole job: recoloured pixels of (animal, colour; recoloured with recolourTintsFor(animal, look, ...)) -> painted-in lashes removed (lashOff) + the look's layers on top. */
export function applyLook(animal: ProfileAnimalId, look: LookId, recoloured: Uint8Array | Uint8ClampedArray, w: number, h: number, sprites: Record<string, Sprite>, tints: Record<string, Tint>): Uint8ClampedArray {
  const an = anchorOf(animal); const base = fixesOf(look).lashOff ? eraseLashes(recoloured, w, h, an) : recoloured;
  return compositePlacements(base, w, h, placementsFor(an, layersOf(look)), sprites, DATA.ppu, tints);
}
