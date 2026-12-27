// E1 round 2: skin recolour of the human base (face, neck, hands, edge ring, blush, omega mouth) - replaces the generic gradient map for the skin regions.
// Per pixel (labels 7 blush, 8 mouth ink, 9 skin, 10 skin-edge): out = lerp( skinMap(pixel), lineInk(tone), alpha(L) ) so dark outline / anti-aliased fringe pixels become a darker
// version of THIS skin (no brown rim, no pale ring, no leftover base colour); skinMap keeps the fur texture / shading (luminance-preserving gradient map, hue follows the source
// deviation at 0.5 with a clamp); blush = per-tone warm shift of the pixels the base paints pink; mouth ink = its own colour per tone.
import { rgbToOklab, oklabToRgb, gamutAB } from './recolour-core.mjs';
export const SK_TUNE = { refL: 0.92, refC: 0.046, refH: 66, shade: 0.65, hueK: 0.5, hueClamp: 22, chromaLo: 0.85, chromaHi: 1.22, aLo: 0.52, aHi: 0.82, mouthLo: 0.40, mouthHi: 0.76,
  blushK: 1, blushDark: 0, inkL: 0.46, inkMin: 0.13, inkC: 1.0, inkCmax: 0.05, blushDh: 16, blushDC: 0.55, blushDL: 0.03 };
const smooth = (a, b, x) => { const t = (x - a) / (b - a); const u = t < 0 ? 0 : t > 1 ? 1 : t; return u * u * (3 - 2 * u); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lineInkOf = (s, T = SK_TUNE) => ({ L: Math.max(T.inkMin, s.L * T.inkL), C: Math.min(T.inkCmax, 0.012 + s.C * T.inkC * 0.7), h: s.h - 3 });
// omega mouth ink: dark brown on light skin, a light warm brown on dark skin
export const mouthOf = (s) => (s.L > 0.62 ? { L: 0.30, C: 0.05, h: 50 } : { L: Math.min(0.85, s.L + 0.30), C: 0.075, h: 38 });
export function makeSkinMapper(rgba, labels, w, h) {
  const idx = []; for (let p = 0; p < labels.length; p++) { const k = labels[p]; if (k === 7 || k === 8 || k === 9 || k === 10 || k === 13) idx.push(p); }
  const n = idx.length, Yp = new Uint16Array(n), L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), K = new Uint8Array(n);
  idx.forEach((p, i) => { Yp[i] = (p / w) | 0; const o = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]); L[i] = o[0]; A[i] = o[1]; B[i] = o[2]; K[i] = labels[p]; });
  return {
    n,
    /** writes the recoloured skin pixels into out (RGBA array); tone s = {L,C,h}; mouth = mouth ink colour; T = tuning */
    apply(out, s, mouth = mouthOf(s), T = SK_TUNE) {
      const ink = lineInkOf(s, T), R = Math.max(0.05, 0.985 - s.L);
      const lt = smooth(0.3, 0.9, s.L), bh = clamp(s.h - (4 + 12 * lt) - 9 * T.blushDark * (1 - lt) / 0.04, 14, 50), bC = s.C + 0.006 + 0.03 * lt * T.blushDC / 0.55 + T.blushDark * (1 - lt), bL = T.blushDL * lt;
      for (let i = 0; i < n; i++) {
        const l = L[i], a = A[i], b = B[i], k = K[i], C = Math.hypot(a, b); const hs = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
        let dh = ((hs - T.refH + 540) % 360) - 180; dh = clamp(dh, -T.hueClamp, T.hueClamp);
        // skin map (gradient map around refL; light side rolls off; dark side is handled by the ink alpha)
        const d = l - T.refL; const neck = Yp[i] > 535; const Ls = d >= 0 ? s.L + R * (1 - Math.exp(-d / R)) : s.L + d * (neck ? T.shade * 0.6 : T.shade);
        let Cs = s.C * clamp(C / T.refC, T.chromaLo, T.chromaHi), hn = s.h + T.hueK * dh, Lb = Ls;
        if (k === 7) { const wb = smooth(-4, -T.hueClamp, dh) * smooth(0.034, 0.05, C) * T.blushK; Cs += (bC * clamp(C / 0.06, 0.75, 1.2) - Cs) * wb; hn += (bh - hn) * wb; Lb -= bL * wb; }
        let Lo = Lb, Co = Cs, ho = hn, al;
        if (k === 13) { al = 0; Lo = s.L; Co = s.C; ho = s.h; const ab13 = gamutAB(clamp(Lo, 0, 1), Co, ho); const rgb13 = oklabToRgb(clamp(Lo, 0, 1), ab13[0], ab13[1]); const p13 = idx[i] * 4; out[p13] = rgb13[0]; out[p13 + 1] = rgb13[1]; out[p13 + 2] = rgb13[2]; continue; }
        if (k === 8) { al = smooth(T.mouthHi, T.mouthLo, l); Lo = s.L; Co = s.C; ho = s.h; const t = al; Lo = Lo + (mouth.L - Lo) * t; Co = Co + (mouth.C - Co) * t; ho = ho + (mouth.h - ho) * t; }
        else { al = smooth(neck ? T.aHi - 0.12 : T.aHi, T.aLo, l); Lo = Lb + (ink.L - Lb) * al; Co = Cs + (ink.C - Cs) * al; ho = hn + (((ink.h - hn + 540) % 360) - 180) * al; }
        const ab = gamutAB(clamp(Lo, 0, 1), Co, ho); const rgb = oklabToRgb(clamp(Lo, 0, 1), ab[0], ab[1]); const p = idx[i] * 4;
        out[p] = rgb[0]; out[p + 1] = rgb[1]; out[p + 2] = rgb[2];
      }
    },
  };
}

/** relative mapper for pixels that are shading of a cloth region (label id): L' = t.L * (L / refL)^1, chroma and hue move to the tint (keeps the darkness of the shadow, no outline protection) */
export function makeRelMapper(rgba, labels, id, refL = 0.88, refC = 0.12) {
  const idx = []; for (let p = 0; p < labels.length; p++) if (labels[p] === id) idx.push(p);
  const L = new Float32Array(idx.length), C = new Float32Array(idx.length); idx.forEach((p, i) => { const o = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]); L[i] = o[0]; C[i] = Math.hypot(o[1], o[2]); });
  return { n: idx.length, apply(out, t) { for (let i = 0; i < idx.length; i++) { const Ln = clamp(t.L * (L[i] / refL), 0, 1), Cn = t.C * clamp(C[i] / refC, 0.3, 1.2); const ab = gamutAB(Ln, Cn, t.h); const rgb = oklabToRgb(Ln, ab[0], ab[1]); const p = idx[i] * 4; out[p] = rgb[0]; out[p + 1] = rgb[1]; out[p + 2] = rgb[2]; } } };
}
