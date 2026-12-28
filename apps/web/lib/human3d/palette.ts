// KEPT AFTER THE HUMAN AVATAR WAS SCRAPPED (shared, relocate later): the h9 style-matching gates (scripts/profileart/h9/style_gates.mjs) read this file and the animal hair palette cites styleMatch.ts as its rule; the rest of lib/human3d was removed (history: git log -- apps/web/lib/human3d).
// Human 3D spike (PROFILE-HUMAN-3D.md): the same palettes as the 2D parts compositor (scripts/profile/hparts-compose.mjs) so 2D and 3D agree: 12 skin tones, 14 hair colours, 12 cloth colours.
// A fresh copy of the numbers (the 2D file is a node script); the parity numbers in the doc compare the two renderings.
export type Lch = { L: number; C: number; h: number };
export const SKIN: Lch[] = ([[0.93, 0.035, 65], [0.89, 0.045, 62], [0.85, 0.055, 60], [0.80, 0.065, 58], [0.74, 0.075, 57], [0.68, 0.08, 55], [0.62, 0.08, 52], [0.55, 0.075, 50], [0.48, 0.07, 48], [0.42, 0.06, 46], [0.38, 0.05, 44], [0.33, 0.04, 42]] as const).map(([L, C, h]) => ({ L, C, h }));
export const HAIR_HEX = ['#1d1a19', '#3a2a21', '#5a3d2b', '#7b4b2f', '#a8452a', '#c46a35', '#d6b56f', '#eadfb0', '#9a9a9a', '#f1f1ee', '#e87fb0', '#3fb5a6', '#4a77d8', '#8a5ad6'];
export const CLOTH_HEX = ['#f2efe6', '#bdb8ae', '#7d7870', '#3b3a3f', '#1f2a44', '#3d6e9e', '#2f7a63', '#6b8f4e', '#b7452e', '#c9822f', '#7a3f6e', '#d98aa3'];
export const EARS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'] as const;
export type EarId = (typeof EARS)[number];
/** ONE head since round 5 (the unified mochi head; the 2D maker has the same one). The retired round-3 ids stay accepted (an old spec) and mean the same head. */
export const CONTOURS = ['mochi'] as const;
export const LEGACY_CONTOURS = ['round', 'wide', 'slim'] as const;
export type ContourId = (typeof CONTOURS)[number] | (typeof LEGACY_CONTOURS)[number];
export const LOOKS = ['soft', 'normal', 'bold'] as const;
export type Look3d = (typeof LOOKS)[number];
/** hex -> OKLCH (same maths as recolourAnimal.ts) */
export function hexToLch(hex: string): Lch {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * c[0] + 0.5363325363 * c[1] + 0.0514459929 * c[2]), m = Math.cbrt(0.2119034982 * c[0] + 0.6806995451 * c[1] + 0.1073969566 * c[2]), s = Math.cbrt(0.0883024619 * c[0] + 0.2817188376 * c[1] + 0.6299787005 * c[2]);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}
export const HAIR: Lch[] = HAIR_HEX.map(hexToLch);
export const CLOTH: Lch[] = CLOTH_HEX.map(hexToLch);
/** the 2D skin mapper's tuning (scripts/profile/hparts-skin.mjs SK_TUNE) and the derived per-tone ink / mouth / blush numbers */
export const SK = { shade: 0.65, hueK: 0.5, hueClamp: 22, chromaLo: 0.85, chromaHi: 1.22, aLo: 0.52, aHi: 0.82, mouthLo: 0.40, mouthHi: 0.76, blushK: 1, inkL: 0.46, inkMin: 0.13, inkC: 1.0, inkCmax: 0.05, blushDC: 0.55, blushDL: 0.03 };
const smooth = (a: number, b: number, x: number) => { const t = (x - a) / (b - a); const u = t < 0 ? 0 : t > 1 ? 1 : t; return u * u * (3 - 2 * u); };
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lineInkOf = (s: Lch): Lch => ({ L: Math.max(SK.inkMin, s.L * SK.inkL), C: Math.min(SK.inkCmax, 0.012 + s.C * SK.inkC * 0.7), h: s.h - 3 });
export const mouthOf = (s: Lch): Lch => (s.L > 0.62 ? { L: 0.30, C: 0.05, h: 50 } : { L: Math.min(0.85, s.L + 0.30), C: 0.075, h: 38 });
/** blush of a tone; dark = the soft look's SOFT_TUNE.blushDark (0.04): stronger, redder blush on dark tones */
export const blushOf = (s: Lch, dark = 0) => { const lt = smooth(0.3, 0.9, s.L); return { h: clamp(s.h - (4 + 12 * lt) - (9 * dark * (1 - lt)) / 0.04, 14, 50), C: s.C + 0.006 + 0.03 * lt * SK.blushDC / 0.55 + dark * (1 - lt), dL: SK.blushDL * lt }; };
// looks (scripts/profile/hparts-looks.mjs): skin-derived rose cheek, the animals' fixed pink, brow colour from the hair
export const PINK: Lch = { L: 0.77, C: 0.11, h: 7 };
export const roseOf = (s: Lch): Lch => { const t = smooth(0.35, 0.9, s.L); return { L: s.L + 0.05 * (1 - t) - 0.10 * t, C: 0.125 - 0.01 * t, h: 24 - 17 * t }; };
export const cheekTint = (s: Lch): Lch => { const r = roseOf(s), k = smooth(0.58, 0.78, s.L); return { L: r.L + (PINK.L - r.L) * k, C: r.C + (PINK.C - r.C) * k, h: r.h + (PINK.h - r.h) * k }; };
export const browColour = (hair: Lch | null): Lch => { if (!hair) return { L: 0.36, C: 0.035, h: 55 }; const L = hair.L > 0.8 ? 0.62 : Math.max(0.3, hair.L - 0.1), C = hair.L > 0.8 || hair.C < 0.02 ? Math.min(hair.C, 0.01) : hair.C * 0.9; return { L, C, h: hair.h }; };
/** the きりっと swirl colour from the robe's boot tint (looksOverlay.resolveTint('swirl')) */
export const swirlTint = (boot: Lch): Lch => ({ L: boot.L + 0.01, C: boot.C * 0.73, h: boot.h });
/** OKLCH -> sRGB 0..1 (chroma reduced until it fits, same gamut rule as recolourAnimal.gamutAB) */
export function lchToSrgb(t: Lch): [number, number, number] {
  const lin = (L: number, a: number, b: number): [number, number, number] => { const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; };
  const ok = (v: number[]) => v.every((x) => x >= -0.0005 && x <= 1.0005); const cs = Math.cos((t.h * Math.PI) / 180), sn = Math.sin((t.h * Math.PI) / 180);
  let C = t.C, v = lin(t.L, C * cs, C * sn);
  if (!ok(v)) { let lo = 0, hi = C; for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (ok(lin(t.L, mid * cs, mid * sn))) lo = mid; else hi = mid; } C = lo; v = lin(t.L, C * cs, C * sn); }
  return v.map((x) => { const y = Math.min(1, Math.max(0, x)); return y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055; }) as [number, number, number];
}
export const hexToSrgb = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
