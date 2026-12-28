import { rgbToOklab, softWeights, TUNE, type RegionStat } from '../recolourAnimal';
import { basePalette, type Tint } from '../palettes';
import { compositePlacements, placementsFor, type LookLayer, type Sprite } from '../looksOverlay';
import looksJson from '../looks.json';
import regionStatsJson from '../regionStats.json';
import type { ProfileAnimalId } from '../defaultProfile';
import type { HumanCatalog, ContourMeta, EarFitEntry, EarPartMeta } from './catalog';
import { CLOTH_HEX, HAIR_HEX, SKIN_TONES, coverHidesHair, type HumanContour, type HumanRender } from './spec';

/**
 * The human maker's COMPOSITOR for the web (design/spec/moon-core/PROFILE-HUMAN-PARTS.md; the reference is scripts/profile/hparts-compose.mjs + hparts-skin.mjs + hparts-looks.mjs, and a test compares the two).
 * PURE typed-array code: it never touches the DOM. Images come through `Assets` (the browser decodes with createImageBitmap, the tests with sharp), so the same code runs in a worker, on the page and in node.
 * Layers on one fixed 1024 x 1536 canvas, bottom to top: ears behind < base (skin, marks, look, robe) < ears mid < beard < hair < cover < ears front < glasses. Colours are recoloured in OKLab like the animals.
 * Cost model: a contour's one-off setup (decode, soft masks, sparse pixel lists) ~ 0.3-0.6 s; a robe layer, a skin layer and a coloured sprite are each computed once and kept; a compose of an already seen
 * combination is a few blits.
 */
export const HW = 1024, HH = 1536;
export type Img = { w: number; h: number; rgba: Uint8ClampedArray };
export interface Assets {
  /** decoded straight (non-premultiplied) RGBA of a file under /profile-human or /profile-default/looks */
  image(path: string): Promise<Img>;
}
export type Crop = { x: number; y: number; w: number; h: number };
export type ComposeOpts = { crop?: Crop; noGlasses?: boolean; only?: 'base' };
export type Composed = { w: number; h: number; x: number; y: number; rgba: Uint8ClampedArray };


// ---- fast OKLab <-> sRGB (the same maths as recolourAnimal.ts, with the cubes multiplied out, one linear conversion per colour and a table for the sRGB encode: about 3x faster, within one level of the reference) ----
const ENC = new Uint8Array(65536); for (let i = 0; i < 65536; i++) { const c = i / 65535; ENC[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)); }
const enc = (c: number) => ENC[c <= 0 ? 0 : c >= 1 ? 65535 : (c * 65535 + 0.5) | 0];
let LR = 0, LG = 0, LB = 0;
const linInto = (L: number, a: number, b: number) => {
  let l = L + 0.3963377774 * a + 0.2158037573 * b, m = L - 0.1055613458 * a - 0.0638541728 * b, s = L - 0.0894841775 * a - 1.291485548 * b;
  l = l * l * l; m = m * m * m; s = s * s * s;
  LR = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s; LG = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s; LB = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
};
const fits = () => LR >= -0.0005 && LR <= 1.0005 && LG >= -0.0005 && LG <= 1.0005 && LB >= -0.0005 && LB <= 1.0005;
const gamutAB = (L: number, C: number, hDeg: number): [number, number] => {
  const cs = Math.cos((hDeg * Math.PI) / 180), sn = Math.sin((hDeg * Math.PI) / 180);
  linInto(L, C * cs, C * sn); if (fits()) return [C * cs, C * sn];
  let lo = 0, hi = C;
  for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; linInto(L, mid * cs, mid * sn); if (fits()) lo = mid; else hi = mid; }
  return [lo * cs, lo * sn];
};
const oklabToRgb = (L: number, a: number, b: number): [number, number, number] => { linInto(L, a, b); return [enc(LR), enc(LG), enc(LB)]; };
function regionTarget(L: number, a: number, b: number, ref: RegionStat, t: Tint): [number, number, number] {
  const C = Math.hypot(a, b); const hDeg = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const d = L - ref.L; const R = Math.max(0.05, TUNE.rollTop - t.L);
  const Ln = d >= 0 ? t.L + R * (1 - Math.exp(-d / R)) : t.L + d;
  const ratio = ref.C > 1e-6 ? C / ref.C : 1;
  const Cn = t.C * Math.min(TUNE.chromaMax, ratio);
  let dh = hDeg - ref.h; dh = ((dh + 540) % 360) - 180; dh = Math.max(-TUNE.hueClamp, Math.min(TUNE.hueClamp, dh));
  const hn = t.h + TUNE.hueFollow * dh;
  const Lc = Ln < 0 ? 0 : Ln > 1 ? 1 : Ln;
  const ab = gamutAB(Lc, Cn, hn);
  return [Lc, ab[0], ab[1]];
}
const smooth = (a: number, b: number, x: number) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
const smooth2 = (a: number, b: number, x: number) => { const t = (x - a) / (b - a); const u = t < 0 ? 0 : t > 1 ? 1 : t; return u * u * (3 - 2 * u); };
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const hexToOklch = (hex: string): Tint => { const n = parseInt(hex.slice(1), 16); const [L, a, b] = rgbToOklab((n >> 16) & 255, (n >> 8) & 255, n & 255); return { L, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 }; };
const HAIR = HAIR_HEX.map(hexToOklch), CLOTH = CLOTH_HEX.map(hexToOklch), SKIN = SKIN_TONES;

// ---- recolour core (the animals' maths, see recolourAnimal.ts): per-region mean, soft weights, per pixel target ----------------------
function regionStatsOf(rgba: Uint8ClampedArray, w: number, h: number, labels: Uint8Array, only?: number[]): (RegionStat | undefined)[] {
  const acc: Record<number, { n: number; L: number; C: number; x: number; y: number }> = {};
  for (let p = 0; p < w * h; p++) {
    const k = labels[p]; if (!k || (only && !only.includes(k))) continue;
    const [L, a, b] = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
    const s = (acc[k] ??= { n: 0, L: 0, C: 0, x: 0, y: 0 }); s.n++; s.L += L; s.C += Math.hypot(a, b); s.x += a; s.y += b;
  }
  const res: (RegionStat | undefined)[] = [];
  for (const k of Object.keys(acc)) { const s = acc[Number(k)]; res[Number(k)] = { L: s.L / s.n, C: s.C / s.n, h: ((Math.atan2(s.y, s.x) * 180) / Math.PI + 360) % 360 }; }
  return res;
}
/** one recolour region applied through precomputed sparse pixels (the same maths as recolourPixels for the regions in `ids`) */
type Sparse = { n: number; pix: Int32Array; L: Float32Array; a: Float32Array; b: Float32Array; ids: number[]; wts: Float32Array[]; stats: RegionStat[] };
function sparseOf(rgba: Uint8ClampedArray, w: number, h: number, labels: Uint8Array, ids: number[], stats: (RegionStat | undefined)[]): Sparse {
  const use = ids.filter((k) => stats[k]);
  const planes = use.map((k) => softWeights(labels, w, h, [k])[k]);
  const pix: number[] = [];
  for (let p = 0; p < w * h; p++) { let tot = 0; for (const pl of planes) tot += pl[p]; if (tot >= 0.004) pix.push(p); }
  const n = pix.length, P = Int32Array.from(pix), L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  const wts = planes.map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) { const p = P[i]; const o = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]); L[i] = o[0]; A[i] = o[1]; B[i] = o[2]; planes.forEach((pl, j) => { wts[j][i] = pl[p]; }); }
  return { n, pix: P, L, a: A, b: B, ids: use, wts, stats: use.map((k) => stats[k] as RegionStat) };
}
function recolourSparse(out: Uint8ClampedArray, sp: Sparse, tints: (Tint | undefined)[]): void {
  const ks = sp.ids.map((k, j) => ({ j, t: tints[k] })).filter((x) => x.t);
  for (let i = 0; i < sp.n; i++) {
    const L = sp.L[i], a = sp.a[i], b = sp.b[i];
    let dL = 0, da = 0, db = 0, wsum = 0;
    for (const { j, t } of ks) {
      const wk0 = sp.wts[j][i]; if (wk0 < 0.004) continue;
      const ref = sp.stats[j];
      const wk = wk0 * smooth(ref.L - TUNE.outlineLo, ref.L - TUNE.outlineHi, L);
      if (wk <= 0) continue;
      const n = regionTarget(L, a, b, ref, t as Tint);
      dL += wk * (n[0] - L); da += wk * (n[1] - a); db += wk * (n[2] - b); wsum += wk;
    }
    if (wsum <= 0) continue;
    const norm = wsum > 1 ? 1 / wsum : 1;
    const rgb = oklabToRgb(L + dL * norm, a + da * norm, b + db * norm); const p = sp.pix[i] * 4;
    out[p] = rgb[0]; out[p + 1] = rgb[1]; out[p + 2] = rgb[2];
  }
}

// ---- skin (hparts-skin.mjs) ---------------------------------------------------------------------------------------------------------
const SK_TUNE = { refL: 0.92, refC: 0.046, refH: 66, shade: 0.65, hueK: 0.5, hueClamp: 22, chromaLo: 0.85, chromaHi: 1.22, aLo: 0.52, aHi: 0.82, mouthLo: 0.40, mouthHi: 0.76, blushK: 1, blushDark: 0, inkL: 0.46, inkMin: 0.13, inkC: 1.0, inkCmax: 0.05, blushDh: 16, blushDC: 0.55, blushDL: 0.03 };
type SkinTune = typeof SK_TUNE;
const SOFT_TUNE = { blushDark: 0.04 };
const lineInkOf = (s: Tint, T = SK_TUNE) => ({ L: Math.max(T.inkMin, s.L * T.inkL), C: Math.min(T.inkCmax, 0.012 + s.C * T.inkC * 0.7), h: s.h - 3 });
const mouthOf = (s: Tint): Tint => (s.L > 0.62 ? { L: 0.30, C: 0.05, h: 50 } : { L: Math.min(0.85, s.L + 0.30), C: 0.075, h: 38 });
type SkinMap = { n: number; apply(out: Uint8ClampedArray, s: Tint, mouth: Tint, T: SkinTune): void };
function makeSkinMapper(rgba: Uint8ClampedArray, labels: Uint8Array, w: number): SkinMap {
  const idx: number[] = []; for (let p = 0; p < labels.length; p++) { const k = labels[p]; if (k === 7 || k === 8 || k === 9 || k === 10 || k === 13) idx.push(p); }
  const n = idx.length, Yp = new Uint16Array(n), L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), K = new Uint8Array(n);
  idx.forEach((p, i) => { Yp[i] = (p / w) | 0; const o = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]); L[i] = o[0]; A[i] = o[1]; B[i] = o[2]; K[i] = labels[p]; });
  return {
    n,
    apply(out, s, mouth, T) {
      const ink = lineInkOf(s, T), R = Math.max(0.05, 0.985 - s.L);
      const lt = smooth2(0.3, 0.9, s.L), bh = clamp(s.h - (4 + 12 * lt) - 9 * T.blushDark * (1 - lt) / 0.04, 14, 50), bC = s.C + 0.006 + 0.03 * lt * T.blushDC / 0.55 + T.blushDark * (1 - lt), bL = T.blushDL * lt;
      for (let i = 0; i < n; i++) {
        const l = L[i], a = A[i], b = B[i], k = K[i], C = Math.hypot(a, b); const hs = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
        let dh = ((hs - T.refH + 540) % 360) - 180; dh = clamp(dh, -T.hueClamp, T.hueClamp);
        const d = l - T.refL; const neck = Yp[i] > 535; const Ls = d >= 0 ? s.L + R * (1 - Math.exp(-d / R)) : s.L + d * (neck ? T.shade * 0.6 : T.shade);
        let Cs = s.C * clamp(C / T.refC, T.chromaLo, T.chromaHi), hn = s.h + T.hueK * dh, Lb = Ls;
        if (k === 7) { const wb = smooth2(-4, -T.hueClamp, dh) * smooth2(0.034, 0.05, C) * T.blushK; Cs += (bC * clamp(C / 0.06, 0.75, 1.2) - Cs) * wb; hn += (bh - hn) * wb; Lb -= bL * wb; }
        let Lo = Lb, Co = Cs, ho = hn, al: number;
        if (k === 13) { Lo = s.L; Co = s.C; ho = s.h; const ab13 = gamutAB(clamp(Lo, 0, 1), Co, ho); const rgb13 = oklabToRgb(clamp(Lo, 0, 1), ab13[0], ab13[1]); const p13 = idx[i] * 4; out[p13] = rgb13[0]; out[p13 + 1] = rgb13[1]; out[p13 + 2] = rgb13[2]; continue; }
        if (k === 8) { al = smooth2(T.mouthHi, T.mouthLo, l); Lo = s.L; Co = s.C; ho = s.h; const t = al; Lo = Lo + (mouth.L - Lo) * t; Co = Co + (mouth.C - Co) * t; ho = ho + (mouth.h - ho) * t; }
        else { al = smooth2(neck ? T.aHi - 0.12 : T.aHi, T.aLo, l); Lo = Lb + (ink.L - Lb) * al; Co = Cs + (ink.C - Cs) * al; ho = hn + (((ink.h - hn + 540) % 360) - 180) * al; }
        const ab = gamutAB(clamp(Lo, 0, 1), Co, ho); const rgb = oklabToRgb(clamp(Lo, 0, 1), ab[0], ab[1]); const p = idx[i] * 4;
        out[p] = rgb[0]; out[p + 1] = rgb[1]; out[p + 2] = rgb[2];
      }
    },
  };
}
/** the robe's own shading pixels (region 12): lightness relative to the source, chroma / hue move to the robe tint */
function makeRelMapper(rgba: Uint8ClampedArray, labels: Uint8Array, id: number, refL = 0.88, refC = 0.12) {
  const idx: number[] = []; for (let p = 0; p < labels.length; p++) if (labels[p] === id) idx.push(p);
  const L = new Float32Array(idx.length), C = new Float32Array(idx.length); idx.forEach((p, i) => { const o = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]); L[i] = o[0]; C[i] = Math.hypot(o[1], o[2]); });
  return { n: idx.length, apply(out: Uint8ClampedArray, t: Tint) { for (let i = 0; i < idx.length; i++) { const Ln = clamp(t.L * (L[i] / refL), 0, 1), Cn = t.C * clamp(C[i] / refC, 0.3, 1.2); const ab = gamutAB(Ln, Cn, t.h); const rgb = oklabToRgb(Ln, ab[0], ab[1]); const p = idx[i] * 4; out[p] = rgb[0]; out[p + 1] = rgb[1]; out[p + 2] = rgb[2]; } } };
}

// ---- looks (hparts-looks.mjs) --------------------------------------------------------------------------------------------------------
const PINK: Tint = { L: 0.77, C: 0.11, h: 7 };
const roseOf = (s: Tint): Tint => { const t = smooth2(0.35, 0.9, s.L); return { L: s.L + 0.05 * (1 - t) - 0.10 * t, C: 0.125 - 0.01 * t, h: 24 - 17 * t }; };
const cheekTint = (s: Tint): Tint => { const r = roseOf(s); const k = smooth2(0.58, 0.78, s.L); return { L: r.L + (PINK.L - r.L) * k, C: r.C + (PINK.C - r.C) * k, h: r.h + (PINK.h - r.h) * k }; };
function browColour(hair: Tint | null): Tint { if (!hair) return { L: 0.36, C: 0.035, h: 55 }; const L = hair.L > 0.8 ? 0.62 : Math.max(0.3, hair.L - 0.1), C = hair.L > 0.8 || hair.C < 0.02 ? Math.min(hair.C, 0.01) : hair.C * 0.9; return { L, C, h: hair.h }; }
const layersOfLook = (look: string): LookLayer[] => (look === 'soft' ? [{ sprite: 'lash', anchor: 'lens' }] : look === 'normal' ? [{ sprite: 'swirl-round', anchor: 'swirl', tint: 'cheek', opacity: 0.8 }] : [{ sprite: 'swirl-wolf', anchor: 'swirl', tint: 'swirl', size: 1.25 }, { sprite: 'browTint', anchor: 'lens', tint: 'brow' }]);
const PPU = (looksJson as unknown as { ppu: number }).ppu;
export const LOOK_SPRITE_FILES = ['lash', 'brow', 'swirl-round', 'swirl-wolf'] as const;

// ---- image helpers --------------------------------------------------------------------------------------------------------------------
/** premultiplied-alpha hygiene: the colour of every partly transparent pixel is taken from the nearest (almost) opaque pixel (4-neighbour flood, fixed order) */
export function bleed(im: Img, thr = 250): Img {
  const { rgba, w, h } = im, n = w * h, q = new Int32Array(n); let qh = 0, qt = 0; const seen = new Uint8Array(n);
  for (let p = 0; p < n; p++) if (rgba[p * 4 + 3] >= thr) { seen[p] = 1; q[qt++] = p; }
  while (qh < qt) {
    const p = q[qh++], x = p % w, y = (p / w) | 0;
    for (let d = 0; d < 4; d++) { const xx = x + (d === 0 ? 1 : d === 1 ? -1 : 0), yy = y + (d === 2 ? 1 : d === 3 ? -1 : 0); if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const r = yy * w + xx; if (seen[r]) continue; seen[r] = 1; rgba[r * 4] = rgba[p * 4]; rgba[r * 4 + 1] = rgba[p * 4 + 1]; rgba[r * 4 + 2] = rgba[p * 4 + 2]; q[qt++] = r; }
  }
  return im;
}
/** parts were cut from model renders: leftover skin-coloured / grey slivers (much brighter than the part's own colour) are removed (alpha 0) */
function despeckle(im: Img): number {
  const { rgba, w, h } = im, Ls: number[] = []; for (let p = 0; p < w * h; p += 7) if (rgba[p * 4 + 3] > 200) Ls.push(rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2])[0]);
  Ls.sort((a, b) => a - b); const med = Ls[Ls.length >> 1]; let n = 0;
  for (let p = 0; p < w * h; p++) { if (rgba[p * 4 + 3] === 0) continue; const [L, a, b] = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]); const C = Math.hypot(a, b), hh = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360; if (L > med + 0.2 && L > 0.7 && (C < 0.03 || (hh > 25 && hh < 95))) { rgba[p * 4 + 3] = 0; n++; } }
  return n;
}
/** source-over of a straight-alpha sprite onto a straight-alpha canvas (the canvas origin is (ox, oy) of the big canvas); integer placement */
function blit(out: Uint8ClampedArray, ow: number, oh: number, ox: number, oy: number, sp: Img, left: number, top: number): void {
  const x0 = Math.max(0, left - ox), y0 = Math.max(0, top - oy), x1 = Math.min(ow, left - ox + sp.w), y1 = Math.min(oh, top - oy + sp.h);
  for (let y = y0; y < y1; y++) {
    let o = (y * ow + x0) * 4, s = ((y + oy - top) * sp.w + (x0 + ox - left)) * 4;
    for (let x = x0; x < x1; x++, o += 4, s += 4) {
      const sa = sp.rgba[s + 3]; if (sa === 0) continue;
      if (sa === 255) { out[o] = sp.rgba[s]; out[o + 1] = sp.rgba[s + 1]; out[o + 2] = sp.rgba[s + 2]; out[o + 3] = 255; continue; }
      const da = out[o + 3];
      if (da === 0) { out[o] = sp.rgba[s]; out[o + 1] = sp.rgba[s + 1]; out[o + 2] = sp.rgba[s + 2]; out[o + 3] = sa; continue; }
      const a = sa / 255, d = (da / 255) * (1 - a), ta = a + d;
      out[o] = (sp.rgba[s] * a + out[o] * d) / ta; out[o + 1] = (sp.rgba[s + 1] * a + out[o + 1] * d) / ta; out[o + 2] = (sp.rgba[s + 2] * a + out[o + 2] * d) / ta; out[o + 3] = ta * 255;
    }
  }
}
/** scale then rotate about the centre (bilinear on premultiplied colour), the canvas grows to the rotated bounds; returns the image and the new position of a point of the source */
function transformSprite(im: Img, sc: number, rotDeg: number, pt: [number, number]): { img: Img; pt: [number, number] } {
  const w2 = Math.max(1, Math.round(im.w * sc)), h2 = Math.max(1, Math.round(im.h * sc));
  const th = (rotDeg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  const W2 = rotDeg ? Math.ceil(Math.abs(w2 * c) + Math.abs(h2 * s) - 1e-6) : w2, H2 = rotDeg ? Math.ceil(Math.abs(w2 * s) + Math.abs(h2 * c) - 1e-6) : h2;
  const out = new Uint8ClampedArray(W2 * H2 * 4), kx = im.w / w2, ky = im.h / h2;
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    // output pixel centre -> (rotate back about the centre) -> scaled image -> source image
    const dx = x + 0.5 - W2 / 2, dy = y + 0.5 - H2 / 2; const ux = dx * c + dy * s + w2 / 2, uy = -dx * s + dy * c + h2 / 2;
    const fx = ux * kx - 0.5, fy = uy * ky - 0.5; const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const xx = ix + i, yy = iy + j; if (xx < 0 || yy < 0 || xx >= im.w || yy >= im.h) continue;
      const wt = (i ? tx : 1 - tx) * (j ? ty : 1 - ty); const q = (yy * im.w + xx) * 4; const al = (im.rgba[q + 3] / 255) * wt;
      r += im.rgba[q] * al; g += im.rgba[q + 1] * al; b += im.rgba[q + 2] * al; a += al;
    }
    if (a <= 0) continue; const o = (y * W2 + x) * 4; out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = Math.round(a * 255);
  }
  const vx = pt[0] * sc - w2 / 2, vy = pt[1] * sc - h2 / 2;
  return { img: { w: W2, h: H2, rgba: out }, pt: rotDeg ? [W2 / 2 + vx * c - vy * s, H2 / 2 + vx * s + vy * c] : [pt[0] * sc, pt[1] * sc] };
}

// ---- the composer ----------------------------------------------------------------------------------------------------------------------
type Contour = {
  id: HumanContour; meta: ContourMeta; base: Img; lab: Uint8Array; glasses: Img; robeSparse: Sparse; skin: SkinMap; shade: ReturnType<typeof makeRelMapper>;
  robeLayers: Map<string, Uint8ClampedArray>; baseLayers: Map<string, Uint8ClampedArray>; sprites: Map<string, Img>; looks: Record<string, Sprite> | null;
};
type PreparedSprite = { im: Img; sparse: Sparse; /** alpha > 128 of the art as drawn (before the speckle clean-up): the silhouette the ears grow out of */ mask: Uint8Array };
const LRU = <K, V>(m: Map<K, V>, k: K, v: V, max: number) => { m.delete(k); m.set(k, v); while (m.size > max) m.delete(m.keys().next().value as K); return v; };
const touch = <K, V>(m: Map<K, V>, k: K): V | undefined => { const v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v); } return v; };
const EAR_C0: [number, number] = [511, 366], EAR_R0: [number, number] = [202, 201];

export type HumanComposer = ReturnType<typeof createHumanComposer>;
export function createHumanComposer(assets: Assets, catalog: HumanCatalog) {
  const contours = new Map<HumanContour, Promise<Contour>>();
  const prepared = new Map<string, Promise<PreparedSprite>>();
  const coloured = new Map<string, Promise<Img>>();
  const earRaw = new Map<string, Promise<{ im: Img; lab: Uint8Array }>>();
  const earLayers = new Map<string, Promise<{ pt: EarPartMeta; img: Img; root: [number, number]; fit: ReturnType<typeof fitOf> }[]>>();
  const markImgs = new Map<string, Promise<Img>>();
  let looksSprites: Promise<Record<string, Sprite>> | null = null;
  const dir = (id: HumanContour) => `/profile-human/${catalog.contours[id].dir}`;
  const hidesHair = (c: { id: string } | null) => !!c && coverHidesHair(c.id);

  const loadContour = (id: HumanContour): Promise<Contour> => {
    let p = contours.get(id);
    if (!p) {
      p = (async () => {
        const meta = catalog.contours[id]; const [base, reg, glasses] = await Promise.all([assets.image(`${dir(id)}/base.webp`), assets.image(`${dir(id)}/base.region.png`), assets.image(`${dir(id)}/glasses.webp`)]);
        const lab = new Uint8Array(HW * HH); for (let i = 0; i < lab.length; i++) lab[i] = Math.round(reg.rgba[i * 4] / 16);
        const robeLab = new Uint8Array(lab.length); for (let i = 0; i < lab.length; i++) robeLab[i] = lab[i] === 1 || lab[i] === 3 || lab[i] === 11 ? lab[i] : 0;
        const stats = regionStatsOf(base.rgba, HW, HH, lab, [1, 3, 11]);
        return { id, meta, base, lab, glasses: bleed(glasses), robeSparse: sparseOf(base.rgba, HW, HH, robeLab, [1, 3, 11], stats), skin: makeSkinMapper(base.rgba, lab, HW), shade: makeRelMapper(base.rgba, lab, 12), robeLayers: new Map(), baseLayers: new Map(), sprites: new Map(), looks: null } as Contour;
      })();
      p.catch(() => contours.delete(id));
      contours.set(id, p);
    }
    return p;
  };
  const loadLooks = (): Promise<Record<string, Sprite>> => (looksSprites ??= (async () => {
    const out: Record<string, Sprite> = {};
    await Promise.all(LOOK_SPRITE_FILES.map(async (n) => { const i = await assets.image(`/profile-default/looks/${n}.png`); out[n] = { w: i.w, h: i.h, data: i.rgba }; }));
    const b = out.brow, bt = new Uint8ClampedArray(b.data); for (let i = 0; i < bt.length; i += 4) { bt[i] = bt[i + 1] = bt[i + 2] = 230; } out.browTint = { w: b.w, h: b.h, data: bt };
    return out;
  })().catch((e) => { looksSprites = null; throw e; }));

  // robe recolour of the base (regions 1, 3, 11 + the robe's shading), kept per robe colour
  const robeLayer = (c: Contour, robe: HumanRender['robe']): Uint8ClampedArray => {
    const hit = touch(c.robeLayers, robe); if (hit) return hit;
    const r = basePalette(robe) as unknown as Record<string, Tint>; const out = new Uint8ClampedArray(c.base.rgba);
    const t: (Tint | undefined)[] = []; t[1] = r.robe; t[3] = r.boot; t[11] = r.trim;
    recolourSparse(out, c.robeSparse, t); c.shade.apply(out, r.robe);
    return LRU(c.robeLayers, robe, out, 2);
  };
  const markImg = (c: Contour, id: string) => { const k = `${c.id}:${id}`; let p = markImgs.get(k); if (!p) { p = assets.image(`${dir(c.id)}/parts/${id}.webp`); markImgs.set(k, p); } return p; };
  async function applyMark(c: Contour, out: Uint8ClampedArray, skin: Tint, id: string): Promise<void> {
    const e = catalog.parts[id].mark!, off = c.meta.parts[id].o, im = await markImg(c, id), t = e.tint, k = e.k;
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
      const a = (im.rgba[(y * im.w + x) * 4 + 3] / 255) * k; if (a < 0.01) continue; const X = x + off[0], Y = y + off[1]; if (X < 0 || Y < 0 || X >= HW || Y >= HH) continue; const p = Y * HW + X; if (c.lab[p] !== 9 && c.lab[p] !== 7) continue;
      const o = rgbToOklab(out[p * 4], out[p * 4 + 1], out[p * 4 + 2]); const C = Math.hypot(o[1], o[2]), h = ((Math.atan2(o[2], o[1]) * 180) / Math.PI + 360) % 360;
      let L2: number, C2: number, h2 = h;
      if (e.kind === 'lighten') { L2 = o[0] + (Math.max(o[0], t.toL as number) - o[0]) * (t.k as number); C2 = C * (t.C as number); } else { L2 = o[0] * (t.L as number); C2 = C * (t.C ?? 1) + (t.addC ?? 0); h2 = h + (t.dh ?? 0); }
      L2 = o[0] + (L2 - o[0]) * Math.min(1, a); C2 = C + (C2 - C) * Math.min(1, a); h2 = h + (h2 - h) * Math.min(1, a);
      const ab = gamutAB(Math.min(1, Math.max(0, L2)), C2, h2), rgb = oklabToRgb(Math.min(1, Math.max(0, L2)), ab[0], ab[1]); out[p * 4] = rgb[0]; out[p * 4 + 1] = rgb[1]; out[p * 4 + 2] = rgb[2];
    }
  }
  // the base layer: robe + skin + marks + look, kept per (skin, robe, look, marks[, hair colour for the bold look's brows])
  async function baseLayer(c: Contour, r: HumanRender): Promise<Uint8ClampedArray> {
    const hairC = r.hair ? r.hair.c : null;
    const key = `${r.skin}:${r.robe}:${r.look}:${r.look === 'bold' ? hairC : ''}:${r.marks.join(',')}`;
    const hit = touch(c.baseLayers, key); if (hit) return hit;
    const s = SKIN[r.skin], pal = basePalette(r.robe) as unknown as Record<string, Tint>;
    const out = new Uint8ClampedArray(robeLayer(c, r.robe));
    const tune: SkinTune = { ...SK_TUNE, ...(r.look === 'soft' ? SOFT_TUNE : { blushK: 0 }) };
    c.skin.apply(out, s, mouthOf(s), tune);
    for (const m of r.marks) await applyMark(c, out, s, m);
    const looks = await loadLooks();
    const hair = hairC == null ? null : HAIR[hairC];
    let layers = layersOfLook(r.look); const dark = 1 - smooth2(0.35, 0.9, s.L);
    layers = layers.map((l) => (l.sprite === 'swirl-round' ? { ...l, opacity: Math.min(1, (l.opacity ?? 1) + 0.2 * dark) } : l));
    const T: Record<string, Tint> = { ...pal, cheek: cheekTint(s), brow: browColour(hair) };
    const pls = placementsFor(c.meta.anchor, layers).map((p) => (p.sprite === 'lash' || p.sprite === 'browTint' ? { ...p, rot: 0 } : p));
    const comp = compositePlacements(out, HW, HH, pls, looks, PPU, T);
    for (let p = 0; p < HW * HH; p++) { const k = c.lab[p]; if (k === 7 || k === 9 || k === 10) { out[p * 4] = comp[p * 4]; out[p * 4 + 1] = comp[p * 4 + 1]; out[p * 4 + 2] = comp[p * 4 + 2]; } }
    return LRU(c.baseLayers, key, out, 3);
  }

  // hair / beard / cover sprites: cleaned once per contour, recoloured once per colour
  const prepare = (c: Contour, id: string): Promise<PreparedSprite> => {
    const k = `${c.id}:${id}`; let p = prepared.get(k);
    if (!p) {
      p = (async () => {
        const im0 = await assets.image(`${dir(c.id)}/parts/${id}.webp`);
        const mask = new Uint8Array(im0.w * im0.h); for (let i = 0; i < mask.length; i++) mask[i] = im0.rgba[i * 4 + 3] > 128 ? 1 : 0;
        despeckle(im0); const im = bleed(im0, 235);
        const n = im.w * im.h, l = new Uint8Array(n); for (let i = 0; i < n; i++) if (im.rgba[i * 4 + 3] > 8) l[i] = 10;
        const st = regionStatsOf(im.rgba, im.w, im.h, l, [10]);
        return { im, sparse: sparseOf(im.rgba, im.w, im.h, l, [10], st), mask };
      })();
      p.catch(() => prepared.delete(k));
      prepared.set(k, p);
      while (prepared.size > 12) prepared.delete(prepared.keys().next().value as string);
    }
    return p;
  };
  const colouredSprite = (c: Contour, id: string, tint: Tint, tkey: string): Promise<Img> => {
    const k = `${c.id}:${id}:${tkey}`; let p = coloured.get(k);
    if (!p) {
      p = (async () => { const ps = await prepare(c, id); const out = new Uint8ClampedArray(ps.im.rgba); const t: (Tint | undefined)[] = []; t[10] = tint; recolourSparse(out, ps.sparse, t); return { w: ps.im.w, h: ps.im.h, rgba: out }; })();
      p.catch(() => coloured.delete(k));
      coloured.set(k, p);
      while (coloured.size > 24) coloured.delete(coloured.keys().next().value as string);
    }
    return p;
  };

  // ears (round 2 / 3): anchored parts, see hparts-compose.mjs
  const strip = (id: string) => id.replace(/^(hair|cover)-/, '');
  const situationOf = (r: HumanRender) => (r.cover && hidesHair(r.cover) ? strip(r.cover.id) : r.hair ? strip(r.hair.id) : r.cover ? strip(r.cover.id) : 'bald');
  /** the ear fit table of a head: `puffy-<contour>` when the catalog has one, else the shared `puffy` table (the node twin: hparts-compose.mjs) */
  const fitTable = (cid: HumanContour) => catalog.ears.fit[`puffy-${cid}`] ?? catalog.ears.fit.puffy ?? {};
  const fitOf = (cid: HumanContour, animal: string, sit: string, pt: { side: string; k: number }) => {
    const t = fitTable(cid)[animal] ?? {}; const o: Required<Pick<EarFitEntry, 'rot' | 'scale' | 'dx' | 'dy' | 'sink'>> & { trim?: number; trimRamp?: number; mode?: EarPartMeta['mode'] } = { rot: 0, scale: 1, dx: 0, dy: 0, sink: 0 };
    for (const k of ['*', sit]) for (const kk of ['all', pt.side, `k${pt.k}`]) { const f = t[k]?.[kk]; if (f) for (const [n, v] of Object.entries(f)) { if (n === 'scale') o.scale *= v as number; else if (n === 'trim' || n === 'trimRamp') (o as unknown as Record<string, number>)[n] = v as number; else if (n === 'mode') o.mode = v as EarPartMeta['mode']; else (o as unknown as Record<string, number>)[n] = ((o as unknown as Record<string, number>)[n] ?? 0) + (v as number); } }
    return o;
  };
  const earSource = (animal: string, file: string) => {
    const k = file; let p = earRaw.get(k);
    if (!p) { p = (async () => { const [im, lab] = await Promise.all([assets.image(`/profile-human/ears/${file}.webp`), assets.image(`/profile-human/ears/${file}.lab.png`)]); const l = new Uint8Array(im.w * im.h); for (let i = 0; i < l.length; i++) l[i] = lab.rgba[i * 4] === 4 ? 4 : 0; return { im, lab: l }; })(); p.catch(() => earRaw.delete(k)); earRaw.set(k, p); }
    return p;
  };
  const earParts = (cid: HumanContour, animal: ProfileAnimalId, colour: HumanRender['robe'], sit: string) => {
    const key = `${cid}:${animal}:${colour}:${sit}`; let p = earLayers.get(key);
    if (!p) {
      p = (async () => {
        const out: { pt: EarPartMeta; img: Img; root: [number, number]; fit: ReturnType<typeof fitOf> }[] = [];
        const e = (regionStatsJson as unknown as Record<string, { regions: Record<string, RegionStat> }>)[animal].regions.ear; const tint = (basePalette(colour) as unknown as Record<string, Tint>).ear;
        const meta = catalog.ears.meta[animal];
        for (const pt of meta.parts) {
          const { im, lab } = await earSource(animal, pt.file);
          const f = fitOf(cid, animal, sit, pt), sc = (meta.scale ?? 1) * (catalog.contours[cid].earScale ?? 1) * f.scale,   // earScale (round 4): a bigger head carries bigger ears
           rot = f.rot * (pt.side === 'L' ? -1 : 1);
          const rc = new Uint8ClampedArray(im.rgba); const st: (RegionStat | undefined)[] = []; st[4] = e; const sp = sparseOf(im.rgba, im.w, im.h, lab, [4], st); const tt: (Tint | undefined)[] = []; tt[4] = tint; recolourSparse(rc, sp, tt);
          const bl = bleed({ w: im.w, h: im.h, rgba: rc });
          if (f.trim) { const ramp = f.trimRamp ?? 12, y1 = im.h - f.trim; for (let y = Math.max(0, y1 - ramp); y < im.h; y++) { const k = y >= y1 ? 0 : (y1 - y) / ramp; for (let x = 0; x < im.w; x++) bl.rgba[(y * im.w + x) * 4 + 3] = Math.round(bl.rgba[(y * im.w + x) * 4 + 3] * k); } }
          const tr = sc !== 1 || rot ? transformSprite(bl, sc, rot, pt.rootPx) : { img: bl, pt: pt.rootPx as [number, number] };
          out.push({ pt, img: tr.img, root: tr.pt, fit: f });
        }
        return out;
      })();
      p.catch(() => earLayers.delete(key));
      earLayers.set(key, p);
      while (earLayers.size > 12) earLayers.delete(earLayers.keys().next().value as string);
    }
    return p;
  };
  const patterns = new Map<string, Promise<Img>>();
  const patternSprite = (c: Contour, id: string, file: string): Promise<Img> => { const k = `${c.id}:${id}`; let p = patterns.get(k); if (!p) { p = assets.image(`${dir(c.id)}/${file}`).then(bleed); p.catch(() => patterns.delete(k)); patterns.set(k, p); } return p; };
  async function earPlacement(c: Contour, r: HumanRender) {
    const parts = await earParts(c.id, r.ears, r.robe, situationOf(r));
    const HC = c.meta.head.c, HR = c.meta.head.r, k = 215 / 202, yMax = HC[1] + 224;
    const hm = (x: number, y: number) => { if (x < 0 || y < 0 || x >= HW || y >= HH || y >= yMax) return false; return c.base.rgba[(y * HW + x) * 4 + 3] > 128 && ((x - HC[0]) / (HR[0] * k)) ** 2 + ((y - HC[1]) / (HR[1] * k)) ** 2 < 1; };
    const gear: { id: string; w: number; h: number; mask: Uint8Array; o: [number, number] }[] = [];
    const gearOf = async (id: string) => { const ps = await prepare(c, id); return { id, w: ps.im.w, h: ps.im.h, mask: ps.mask, o: c.meta.parts[id].o }; };
    if (r.hair && !(r.cover && hidesHair(r.cover))) gear.push(await gearOf(r.hair.id));
    if (r.cover) gear.push(await gearOf(r.cover.id));
    const inGear = (x: number, y: number) => gear.some((g) => { const xx = x - g.o[0], yy = y - g.o[1]; return xx >= 0 && yy >= 0 && xx < g.w && yy < g.h && g.mask[yy * g.w + xx] === 1; });
    const opaque = (x: number, y: number) => { const X = Math.round(x), Y = Math.round(y); if (X < 0 || Y < 0 || X >= HW || Y >= HH) return false; return hm(X, Y) || inGear(X, Y); };
    const res: { mode: string; img: Img; left: number; top: number }[] = [];
    for (const { pt, img, root, fit } of parts) {
      const dx = pt.uv[0] * EAR_R0[0], dy = pt.uv[1] * EAR_R0[1], rn = Math.hypot(pt.uv[0], pt.uv[1]), len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const De = len / rn, hit = (f: (x: number, y: number) => boolean, r0: number) => { for (let rr = r0; rr > 20; rr -= 1) if (f(EAR_C0[0] + ux * rr, EAR_C0[1] + uy * rr)) return rr; return null; };
      const Db = hit((x, y) => hm(Math.round(x), Math.round(y)), De * 1.9) ?? De, Ds = hit(opaque, De * 1.9) ?? Db;
      const q = Math.max(Ds / Db, 0.9); const sink = ((pt.adj?.[2] ?? 0) + fit.sink) * (1 + 2 * Math.max(0, q - 1)); const tx = EAR_C0[0] + dx * q - ux * sink, ty = EAR_C0[1] + dy * q - uy * sink;
      const sg = pt.side === 'L' ? -1 : 1, ax = ((pt.adj?.[0] ?? 0) + fit.dx) * sg, ay = (pt.adj?.[1] ?? 0) + fit.dy;
      res.push({ mode: fit.mode ?? pt.mode, img, left: Math.round(tx - root[0] + ax), top: Math.round(ty - root[1] + ay) });
    }
    return res;
  }

  async function compose(r: HumanRender, o: ComposeOpts = {}): Promise<Composed> {
    const c = await loadContour(r.contour);
    const crop = o.crop ?? { x: 0, y: 0, w: HW, h: HH };
    const [base0, ears] = await Promise.all([baseLayer(c, r), earPlacement(c, r)]);
    const out = new Uint8ClampedArray(crop.w * crop.h * 4);
    const put = (im: Img, left: number, top: number) => blit(out, crop.w, crop.h, crop.x, crop.y, im, left, top);
    const earL = (mode: string) => ears.filter((e) => e.mode === mode);
    for (const e of earL('behind')) put(e.img, e.left, e.top);
    // the base layer is a full canvas: copy the crop window (alpha comes from the source art)
    blit(out, crop.w, crop.h, crop.x, crop.y, { w: HW, h: HH, rgba: base0 }, 0, 0);
    for (const e of earL('mid')) put(e.img, e.left, e.top);
    if (o.only !== 'base') {
      const hairC = r.hair?.c ?? 2;
      if (r.facial) put(await colouredSprite(c, r.facial.id, HAIR[r.facial.c === 'same' ? hairC : r.facial.c], `h${r.facial.c === 'same' ? hairC : r.facial.c}`), c.meta.parts[r.facial.id].o[0], c.meta.parts[r.facial.id].o[1]);
      if (r.hair && !(r.cover && hidesHair(r.cover))) put(await colouredSprite(c, r.hair.id, HAIR[r.hair.c], `h${r.hair.c}`), c.meta.parts[r.hair.id].o[0], c.meta.parts[r.hair.id].o[1]);
      if (r.cover) { const t = r.cover.c === 'robe' ? (basePalette(r.robe) as unknown as Record<string, Tint>).robe : CLOTH[r.cover.c]; put(await colouredSprite(c, r.cover.id, t, r.cover.c === 'robe' ? `r${r.robe}` : `c${r.cover.c}`), c.meta.parts[r.cover.id].o[0], c.meta.parts[r.cover.id].o[1]); }
      for (const e of earL('front')) put(e.img, e.left, e.top);
    }
    if (!o.noGlasses) {
      const gp = r.glasses ? c.meta.glasses.patterns?.[r.glasses] : undefined;   // round 4: pattern A..E = its own sprite + offset on the same base (tooling / parity; not part of the stored spec)
      if (gp) put(await patternSprite(c, r.glasses as string, gp.file), gp.o[0], gp.o[1]); else put(c.glasses, c.meta.glasses.o[0], c.meta.glasses.o[1]);
    }
    return { w: crop.w, h: crop.h, x: crop.x, y: crop.y, rgba: out };
  }
  /** drop everything decoded of the contours not in `keep` (memory on a phone) */
  function release(keep: HumanContour[]) { for (const id of [...contours.keys()]) if (!keep.includes(id)) { contours.delete(id); for (const k of [...prepared.keys()]) if (k.startsWith(`${id}:`)) prepared.delete(k); for (const k of [...coloured.keys()]) if (k.startsWith(`${id}:`)) coloured.delete(k); } }
  return { compose, release, catalog, earSituation: situationOf };
}
