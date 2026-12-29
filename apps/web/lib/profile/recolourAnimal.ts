/**
 * Default-profile animal recolour (design/spec/moon-core/PROFILE-DEFAULT.md). PURE: typed arrays in, typed array out, no DOM.
 * TypeScript twin of scripts/profile/recolour-core.mjs (the script is the reference, recolourAnimal.test.ts compares the two pixel for pixel).
 * Per region, in OKLab: keep each pixel's lightness variation (gradient map around the region's source mean, soft highlight roll-off) and its
 * relative chroma, move the mean to the palette tint; soft masks (5x5 binomial blur of the region id map), dark outline pixels protected, chroma-only
 * gamut mapping. Deterministic, double precision.
 * Browser plan: draw the base webp to an offscreen canvas -> getImageData -> recolourAnimalPixels -> putImageData (about 40-80 ms for 1024x1536 on a
 * phone, so run it once per (animal, colour) when the profile is set and cache the result as an ImageBitmap / blob URL; chat bubbles etc. use the cached
 * bitmap, never recolour per frame). If it ever has to be live (colour picker preview), the same maths ports 1:1 to a fragment shader (region id map as a
 * R8 texture, 8 tints as uniforms): the per-pixel work is one OKLab round trip plus the tiny gamut search.
 */
import { type MemberColorId } from '@/lib/planet/memberColor';
import { type ProfileAnimalId, REGION_NAMES, TINT_REGIONS } from './defaultProfile';
import { paletteFor, type Tint } from './palettes';
import regionStatsJson from './regionStats.json';
import { applyRobe, DEFAULT_ROBE, gainHem, gainRobeTints, robeHem, type RobeId } from './robePattern';

export type RegionStat = { L: number; C: number; h: number };
export const TUNE = { outlineLo: 0.42, outlineHi: 0.28, chromaMax: 1.8, hueFollow: 0.3, hueClamp: 60, rollTop: 0.985 } as const;

const LIN = new Float64Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const enc = (c: number) => { const v = c < 0 ? 0 : c > 1 ? 1 : c; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
const smooth = (a: number, b: number, x: number) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };

export function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const linRgb = (L: number, a: number, b: number): [number, number, number] => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
const inGamut = (v: [number, number, number]) => v[0] >= -0.0005 && v[0] <= 1.0005 && v[1] >= -0.0005 && v[1] <= 1.0005 && v[2] >= -0.0005 && v[2] <= 1.0005;
export function gamutAB(L: number, C: number, hDeg: number): [number, number] {
  const cs = Math.cos((hDeg * Math.PI) / 180), sn = Math.sin((hDeg * Math.PI) / 180);
  if (inGamut(linRgb(L, C * cs, C * sn))) return [C * cs, C * sn];
  let lo = 0, hi = C;
  for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (inGamut(linRgb(L, mid * cs, mid * sn))) lo = mid; else hi = mid; }
  return [lo * cs, lo * sn];
}
export function oklabToRgb(L: number, a: number, b: number): [number, number, number] { const v = linRgb(L, a, b); return [enc(v[0]), enc(v[1]), enc(v[2])]; }

export function softWeights(labels: Uint8Array, w: number, h: number, ids: number[]): Record<number, Float32Array> {
  const K = [1, 4, 6, 4, 1]; const planes: Record<number, Float32Array> = {};
  for (const k of ids) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0; for (let d = -2; d <= 2; d++) { const xx = x + d; if (xx >= 0 && xx < w && labels[y * w + xx] === k) s += K[d + 2]; } tmp[y * w + x] = s / 16;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0; for (let d = -2; d <= 2; d++) { const yy = y + d; if (yy >= 0 && yy < h) s += K[d + 2] * tmp[yy * w + x]; } out[y * w + x] = s / 16;
    }
    planes[k] = out;
  }
  return planes;
}

/** one pixel's colour moved into region tint t (given the region's source mean ref) -> [L, a, b] */
export function regionTarget(L: number, a: number, b: number, ref: RegionStat, t: Tint): [number, number, number] {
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

/** stats / tints indexed by region id (0 = fixed = null) */
export function recolourAnimalPixels(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, labels: Uint8Array, stats: (RegionStat | null)[], tints: (Tint | null)[]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba); const present = new Set<number>();
  for (let i = 0; i < labels.length; i++) if (labels[i] > 0) present.add(labels[i]);
  const ids = [...present].filter((k) => stats[k] && tints[k]);
  const planes = softWeights(labels, w, h, ids);
  for (let p = 0; p < w * h; p++) {
    let tot = 0; for (const k of ids) tot += planes[k][p];
    if (tot < 0.004) continue;
    const [L, a, b] = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
    let dL = 0, da = 0, db = 0, wsum = 0;
    for (const k of ids) {
      const wk0 = planes[k][p]; if (wk0 < 0.004) continue;
      const ref = stats[k] as RegionStat;
      const wk = wk0 * smooth(ref.L - TUNE.outlineLo, ref.L - TUNE.outlineHi, L);
      if (wk <= 0) continue;
      const n = regionTarget(L, a, b, ref, tints[k] as Tint);
      dL += wk * (n[0] - L); da += wk * (n[1] - a); db += wk * (n[2] - b); wsum += wk;
    }
    if (wsum <= 0) continue;
    const norm = wsum > 1 ? 1 / wsum : 1;
    const rgb = oklabToRgb(L + dL * norm, a + da * norm, b + db * norm);
    out[p * 4] = rgb[0]; out[p * 4 + 1] = rgb[1]; out[p * 4 + 2] = rgb[2];
  }
  return out;
}

/** decode a region map's RGBA pixels (R channel) into region ids: id = round((R - 20) / 26) */
export function regionIdsFromRgba(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number): Uint8Array {
  const ids = new Uint8Array(w * h);
  for (let i = 0; i < ids.length; i++) ids[i] = Math.max(0, Math.round((rgba[i * 4] - 20) / 26));
  return ids;
}

type StatsFile = Record<string, { regions: Record<string, RegionStat> }>;
/** source means of an animal's regions as an array by region id */
export function statsOf(animal: ProfileAnimalId): (RegionStat | null)[] {
  const reg = (regionStatsJson as unknown as StatsFile)[animal]?.regions ?? {};
  return REGION_NAMES.map((n) => (n !== 'fixed' && reg[n] ? { L: reg[n].L, C: reg[n].C, h: reg[n].h } : null));
}
/** the palette tints (base + per-combo override) as an array by region id */
export function tintsOf(animal: ProfileAnimalId, colour: MemberColorId, robe: RobeId = DEFAULT_ROBE): (Tint | null)[] {
  const p = paletteFor(animal, colour);
  const t = REGION_NAMES.map((n) => (n === 'fixed' ? null : p[n as (typeof TINT_REGIONS)[number]]));
  return robe === DEFAULT_ROBE ? t : applyRobe(t, robe);
}
/** the whole job: base image pixels + region ids -> the recoloured pixels of (animal, colour) */
export function recolourAnimal(animal: ProfileAnimalId, colour: MemberColorId, rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, labels: Uint8Array): Uint8ClampedArray {
  return recolourAnimalPixels(rgba, w, h, labels, statsOf(animal), tintsOf(animal, colour));
}

/** the tints of the 3D avatar (and its thumbnails / CPU twin): tintsOf + the per-animal robe chroma gain (ROBE_CHROMA_GAIN). tintsOf itself stays the 2D reference (script parity). */
export function tints3dOf(animal: ProfileAnimalId, colour: MemberColorId, robe: RobeId = DEFAULT_ROBE): (Tint | null)[] { return gainRobeTints(animal, tintsOf(animal, colour, robe)); }
/** the ombre / deep / midnight hem tint of the 3D avatar, with the gain (null = no gradient) */
export function hem3dOf(animal: ProfileAnimalId, colour: MemberColorId, robe: RobeId = DEFAULT_ROBE): Tint | null { return gainHem(animal, robeHem(tintsOf(animal, colour), robe)); }
/** the whole job as the 3D shader sees it (gain included): CPU twin used by the parity tests / contact sheets */
export function recolourAnimal3d(animal: ProfileAnimalId, colour: MemberColorId, rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, labels: Uint8Array, robe: RobeId = DEFAULT_ROBE): Uint8ClampedArray {
  return recolourAnimalPixels(rgba, w, h, labels, statsOf(animal), tints3dOf(animal, colour, robe));
}
