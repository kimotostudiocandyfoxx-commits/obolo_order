// Default-profile recolour: PURE core (no IO). The TypeScript runtime twin is apps/web/lib/profile/recolourAnimal.ts: keep the two in step
// (a unit test compares them pixel for pixel). Algorithm: per region, in OKLab keep each pixel's lightness variation (gradient map around the
// region's source mean) and its relative chroma, move the mean to the palette tint; soft masks (5x5 binomial blur of the region id map), dark
// outline pixels protected, soft highlight roll-off, chroma-only gamut mapping. Deterministic, double precision.
export const REGION_NAMES = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
export const TUNE = { outlineLo: 0.42, outlineHi: 0.28, chromaMax: 1.8, hueFollow: 0.3, hueClamp: 60, rollTop: 0.985 };

const LIN = new Float64Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const enc = (c) => { const v = c < 0 ? 0 : c > 1 ? 1 : c; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
const smooth = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };

/** sRGB bytes -> OKLab [L,a,b] */
export function rgbToOklab(r, g, b) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const linRgb = (L, a, b) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
const inGamut = (v) => v[0] >= -0.0005 && v[0] <= 1.0005 && v[1] >= -0.0005 && v[1] <= 1.0005 && v[2] >= -0.0005 && v[2] <= 1.0005;
/** OKLCH -> [a,b] with chroma reduced (L and hue fixed) until the colour fits sRGB */
export function gamutAB(L, C, hDeg) {
  const cs = Math.cos((hDeg * Math.PI) / 180), sn = Math.sin((hDeg * Math.PI) / 180);
  if (inGamut(linRgb(L, C * cs, C * sn))) return [C * cs, C * sn];
  let lo = 0, hi = C;
  for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (inGamut(linRgb(L, mid * cs, mid * sn))) lo = mid; else hi = mid; }
  return [lo * cs, lo * sn];
}
export function oklabToRgb(L, a, b) { const v = linRgb(L, a, b); return [enc(v[0]), enc(v[1]), enc(v[2])]; }
export function hexToOklch(hex) {
  const n = parseInt(hex.slice(1), 16); const [L, a, b] = rgbToOklab((n >> 16) & 255, (n >> 8) & 255, n & 255);
  return { L, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

/** soft weight planes: 5x5 binomial blur of the region indicator, one Float32 plane per region present */
export function softWeights(labels, w, h, ids) {
  const K = [1, 4, 6, 4, 1]; const planes = {};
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

/** one pixel's colour moved into region tint t (given the region's source mean ref); returns [L,a,b] */
export function regionTarget(L, a, b, ref, t) {
  const C = Math.hypot(a, b); let hDeg = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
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

/**
 * rgba: Uint8(Clamped)Array w*h*4; labels: Uint8Array w*h (region ids 0..8, 0 = fixed); stats / tints: arrays indexed by region id of {L,C,h}
 * (stats = the source mean of that region, tints = the palette target). Returns a new Uint8ClampedArray; alpha copied, fixed pixels bit-exact.
 */
export function recolourPixels(rgba, w, h, labels, stats, tints) {
  const out = new Uint8ClampedArray(rgba); const present = new Set();
  for (let i = 0; i < labels.length; i++) if (labels[i] > 0) present.add(labels[i]);
  const ids = [...present].filter((k) => stats[k] && tints[k]);
  const planes = softWeights(labels, w, h, ids);
  for (let p = 0; p < w * h; p++) {
    let tot = 0; for (const k of ids) tot += planes[k][p];
    if (tot < 0.004) continue;
    const r = rgba[p * 4], g = rgba[p * 4 + 1], bl = rgba[p * 4 + 2];
    const [L, a, b] = rgbToOklab(r, g, bl);
    let dL = 0, da = 0, db = 0, wsum = 0;
    for (const k of ids) {
      const wk0 = planes[k][p]; if (wk0 < 0.004) continue;
      const ref = stats[k];
      const wk = wk0 * smooth(ref.L - TUNE.outlineLo, ref.L - TUNE.outlineHi, L);
      if (wk <= 0) continue;
      const n = regionTarget(L, a, b, ref, tints[k]);
      dL += wk * (n[0] - L); da += wk * (n[1] - a); db += wk * (n[2] - b); wsum += wk;
    }
    if (wsum <= 0) continue;
    const norm = wsum > 1 ? 1 / wsum : 1;
    const rgb = oklabToRgb(L + dL * norm, a + da * norm, b + db * norm);
    out[p * 4] = rgb[0]; out[p * 4 + 1] = rgb[1]; out[p * 4 + 2] = rgb[2];
  }
  return out;
}

/** source mean (L, C, circular-mean hue weighted by chroma) of every region present */
export function regionStats(rgba, w, h, labels) {
  const acc = {};
  for (let p = 0; p < w * h; p++) {
    const k = labels[p]; if (!k) continue;
    const [L, a, b] = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
    const s = (acc[k] ??= { n: 0, L: 0, C: 0, x: 0, y: 0 }); s.n++; s.L += L; s.C += Math.hypot(a, b); s.x += a; s.y += b;
  }
  const res = [];
  for (const k of Object.keys(acc)) { const s = acc[k]; res[Number(k)] = { L: s.L / s.n, C: s.C / s.n, h: ((Math.atan2(s.y, s.x) * 180) / Math.PI + 360) % 360 }; }
  return res;
}
