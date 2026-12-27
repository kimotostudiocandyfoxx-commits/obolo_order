// Human 3D spike (PROFILE-HUMAN-3D.md section 6): the 3 looks as ONE decal patch on the face (soft: lashes + stronger blush on dark tones (material), normal: round swirl cheeks, bold: wolf swirl + brows).
// Same sprites (public/profile-default/looks/*.png), the same placement rule as lib/profile/looksOverlay.ts placementsFor / compositePlacements (sprite px * scale / ppu = art px) and the same tints as the 2D parts maker
// (hparts-looks.mjs). The decal is painted into a small canvas in ART space around the face (1 art px = 1 canvas px) and carried by a grid patch that is laid on the REAL head surface (headmap).
import * as THREE from 'three';
import type { Head } from './parts';
import { warpPoint, type HeadMap } from './parts';
import { browColour, cheekTint, hexToLch, HAIR_HEX, swirlTint, type Look3d, type Lch } from './palette';

export const LOOKS_BASE = '/profile-default/looks';
const ANCHOR = { xc: 514.5, hl: 92.4, yl: 390, r: 50, hb: 128, yb: 462.3 }; // measured on the frozen human base (lens centres, blush centroids), mirrored
const X0 = 256, Y0 = 300, CW = 512, CH = 256, PPU = 80;
const CAL = { cx: 508, by: 1449, sx: 1270.5, sy: 1294 }; // art px -> model units (scripts/profileart/h3d-masks.mjs calibration)
type Img = { w: number; h: number; data: Uint8ClampedArray };
const imgCache = new Map<string, Promise<Img>>();
const loadSprite = (url: string): Promise<Img> => { let p = imgCache.get(url); if (!p) { p = new Promise((res, rej) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d')!; g.drawImage(im, 0, 0); res({ w: im.width, h: im.height, data: g.getImageData(0, 0, im.width, im.height).data }); }; im.onerror = rej; im.src = url; }); imgCache.set(url, p); } return p; };
const lab2srgb = (L: number, a: number, b: number): [number, number, number] => { const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; };
const tintColour = (t: Lch, g: number): [number, number, number] => { // lib/profile/looksOverlay.tintColour
  const L = Math.min(0.99, Math.max(0.3, t.L + (g - 0.9) * 0.6)), cs = Math.cos((t.h * Math.PI) / 180), sn = Math.sin((t.h * Math.PI) / 180); let C = t.C;
  const ok = (v: number[]) => v.every((x) => x >= -0.0005 && x <= 1.0005); if (!ok(lab2srgb(L, C * cs, C * sn))) { let lo = 0, hi = C; for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (ok(lab2srgb(L, mid * cs, mid * sn))) lo = mid; else hi = mid; } C = lo; }
  return lab2srgb(L, C * cs, C * sn).map((x) => { const y = Math.min(1, Math.max(0, x)); return Math.round(255 * (y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055)); }) as [number, number, number];
};
type Place = { sprite: string; cx: number; cy: number; scale: number; mirror: boolean; tint?: Lch | null; opacity: number };
const placements = (look: Look3d, skin: Lch, boot: Lch, hairC: number | null): Place[] => {
  const A = ANCHOR, out: Place[] = [], lens: [number, number][] = [[A.xc - A.hl, A.yl], [A.xc + A.hl, A.yl]], cheeks: [number, number][] = [[A.xc - A.hb, A.yb], [A.xc + A.hb, A.yb]];
  const dark = 1 - Math.min(1, Math.max(0, (skin.L - 0.35) / 0.55));
  if (look === 'soft') lens.forEach(([cx, cy], i) => out.push({ sprite: 'lash', cx, cy, scale: A.r, mirror: i === 1, opacity: 1 }));
  if (look === 'normal') cheeks.forEach(([cx, cy], i) => out.push({ sprite: 'swirl-round', cx, cy, scale: 0.55 * A.r, mirror: i === 1, tint: cheekTint(skin), opacity: Math.min(1, 0.8 + 0.2 * dark) }));
  if (look === 'bold') { cheeks.forEach(([cx, cy], i) => out.push({ sprite: 'swirl-wolf', cx, cy, scale: 0.55 * A.r * 1.25, mirror: i === 1, tint: swirlTint(boot), opacity: 1 })); lens.forEach(([cx, cy], i) => out.push({ sprite: 'browTint', cx, cy, scale: A.r, mirror: i === 1, tint: browColour(hairC == null ? null : hexToLch(HAIR_HEX[hairC])), opacity: 1 })); }
  return out;
};
/** paint a look into a CW x CH canvas (art space X0..X0+CW, Y0..Y0+CH); transparent elsewhere */
export async function paintLook(look: Look3d, skin: Lch, boot: Lch, hairC: number | null, base = LOOKS_BASE): Promise<HTMLCanvasElement> {
  const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH; const out = new Uint8ClampedArray(CW * CH * 4);
  const sp: Record<string, Img> = {}; for (const n of ['lash', 'brow', 'swirl-round', 'swirl-wolf']) sp[n] = await loadSprite(`${base}/${n}.png`);
  const bt = new Uint8ClampedArray(sp.brow.data); for (let i = 0; i < bt.length; i += 4) bt[i] = bt[i + 1] = bt[i + 2] = 230; sp.browTint = { w: sp.brow.w, h: sp.brow.h, data: bt };
  for (const pl of placements(look, skin, boot, hairC)) {
    const s = sp[pl.sprite], half = (Math.hypot(s.w, s.h) / 2 / PPU) * pl.scale, k = PPU / pl.scale;
    for (let y = Math.max(0, Math.floor(pl.cy - half - Y0)); y <= Math.min(CH - 1, Math.ceil(pl.cy + half - Y0)); y++) for (let x = Math.max(0, Math.floor(pl.cx - half - X0)); x <= Math.min(CW - 1, Math.ceil(pl.cx + half - X0)); x++) {
      let lx = x + X0 + 0.5 - pl.cx; const ly = y + Y0 + 0.5 - pl.cy; if (pl.mirror) lx = -lx;
      const u = lx * k + s.w / 2 - 0.5, v = ly * k + s.h / 2 - 0.5, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv; let pr = 0, pg = 0, pb = 0, pa = 0;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const xx = iu + i, yy = iv + j; if (xx < 0 || yy < 0 || xx >= s.w || yy >= s.h) continue; const wt = (i ? fu : 1 - fu) * (j ? fv : 1 - fv), q = (yy * s.w + xx) * 4, a = (s.data[q + 3] / 255) * wt; pr += s.data[q] * a; pg += s.data[q + 1] * a; pb += s.data[q + 2] * a; pa += a; }
      const alpha = pa * pl.opacity; if (alpha <= 0.002) continue;
      const c = pl.tint ? tintColour(pl.tint, pr / pa / 255) : [pr / pa, pg / pa, pb / pa], o = (y * CW + x) * 4, ia = 1 - alpha, oa = out[o + 3] / 255, na = alpha + oa * ia;
      for (let q = 0; q < 3; q++) out[o + q] = (c[q] * alpha + out[o + q] * oa * ia) / (na || 1); out[o + 3] = na * 255;
    }
  }
  cv.getContext('2d')!.putImageData(new ImageData(out, CW, CH), 0, 0); return cv;
}
/** a grid patch over the art rectangle, laid on the real head surface (z from the head map, scaled by the contour's z factor) */
export function buildLookPatch(h: Head, map: HeadMap): THREE.BufferGeometry {
  const NX = 32, NY = 16, pos: number[] = [], uv: number[] = [], idx: number[] = [], k = h.k ?? [1, 1, 1];
  const sample = (x: number, y: number) => { // unwarped surface z at (x, y): march a ray from the head centre through (x, y, ellipsoid z)
    const c = map.c; const dx = x - c[0], dy = y - c[1]; const rz = Math.sqrt(Math.max(0.0004, 0.168 ** 2 * (1 - (dx / 0.158) ** 2 - (dy / 0.152) ** 2))); let z = rz;
    for (let it = 0; it < 3; it++) { const L = Math.hypot(dx, dy, z), th = Math.atan2(dx, z), ph = Math.asin(dy / L), fu = (((th / (Math.PI * 2)) % 1) + 1) % 1 * map.nu, fv = Math.min(map.nv - 1.001, Math.max(0, (ph / Math.PI + 0.5) * (map.nv - 1))), i0 = Math.floor(fu) % map.nu, i1 = (i0 + 1) % map.nu, j0 = Math.floor(fv), a = fu - Math.floor(fu), b = fv - j0; const R = (map.r[j0 * map.nu + i0] * (1 - a) + map.r[j0 * map.nu + i1] * a) * (1 - b) + (map.r[(j0 + 1) * map.nu + i0] * (1 - a) + map.r[(j0 + 1) * map.nu + i1] * a) * b; z = Math.sqrt(Math.max(1e-6, R * R - dx * dx - dy * dy)); }
    return z;
  };
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const X = X0 + (i / NX) * CW, Y = Y0 + (j / NY) * CH, x = (X - CAL.cx) / CAL.sx, y = (CAL.by - Y) / CAL.sy;
    const xu = x / k[0], yu = 0.70 + (y - 0.70) / k[1]; // inverse contour warp (head region): the surface under (x, y) of the warped head is the unwarped surface at (xu, yu), z scaled by kz
    const z = sample(xu, yu) * k[2] + 0.002; pos.push(x, y, z); uv.push(i / NX, j / NY);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
export const lookTris = 32 * 16 * 2;
void warpPoint;
