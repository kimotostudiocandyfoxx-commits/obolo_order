/**
 * Member-colour ROBE recolour for the 2D chibi art (design/spec/moon-core/MEMBER-COLOR.md §10-13). PURE: typed arrays in, typed arrays out, no DOM.
 * DORMANT: nothing in the shipped screens calls it unless the preview flag is on (lib/memberColor/previewFlag.ts, ?mc=<id>&robe=whitish|full).
 *
 * Two styles (owner 2026-12-22: R3 and F2, two choices per member colour; trousers, boots and the undershirt stay in their ORIGINAL dark look):
 *   whitish (R3): the coat almost white (10% member tint, the cloth's shading kept), trim white with thin deep member lines, gem and tassels a darker strong member colour.
 *   full    (F2): the whole coat in the member colour (0.8), trim about 60% whiter, the hood lining lighter, gem deeper, tassels a light tint.
 * Per art image there is one mask tile (public/lab/**\/mc/*.m.webp, made by scripts/moonassets/robevariants/export_masks.py): R coat, G trim, B gem, and
 * (right half, R) tassels + cords. Yellow / green (hue 70..170) get a lightness lift so they stay clean, never muddy.
 * One pass over the masked pixels in OKLab; an unmasked pixel is never touched. Deterministic.
 */
import { MEMBER_COLORS, type MemberColorId } from '@/lib/planet/memberColor';

export type RobeStyle = 'whitish' | 'full';
export const ROBE_STYLES: readonly RobeStyle[] = ['whitish', 'full'];
export const DEFAULT_ROBE_STYLE: RobeStyle = 'whitish';
export const isRobeStyle = (s: unknown): s is RobeStyle => s === 'whitish' || s === 'full';

type V3 = [number, number, number];
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const labOf = (L: number, C: number, hDeg: number): V3 => [L, C * Math.cos((hDeg * Math.PI) / 180), C * Math.sin((hDeg * Math.PI) / 180)];
const mixV = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---- sRGB <-> OKLab ----
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const enc = (c: number) => { const v = clamp(c, 0, 1); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
export function rgbToOklab(r: number, g: number, b: number, out: V3 = [0, 0, 0]): V3 {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  out[0] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s; out[1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s; out[2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return out;
}
export function oklabToRgb(L: number, a: number, b: number): V3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), enc(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
export function hexToOklch(hex: string): { L: number; C: number; h: number } {
  const n = parseInt(hex.slice(1), 16); const [L, a, b] = rgbToOklab((n >> 16) & 255, (n >> 8) & 255, n & 255);
  return { L, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

// ---- the palette of a member colour (shared by both styles) ----
export const isYellowGreen = (hDeg: number) => hDeg >= 70 && hDeg <= 170;
export type RobePalette = { soft: V3; strong: V3; deep: V3; hue: number; L: number; C: number; yg: boolean };
const paletteCache = new Map<MemberColorId, RobePalette>();
export function robePalette(id: MemberColorId): RobePalette {
  let p = paletteCache.get(id);
  if (!p) {
    const o = hexToOklch(MEMBER_COLORS[id].hex); const yg = isYellowGreen(o.h); const lift = yg ? 0.07 : 0;
    p = {
      soft: labOf(Math.min(0.9, Math.max(0.78, o.L + 0.02)), Math.min(0.12, Math.max(0.05, o.C * 0.9)), o.h),
      strong: labOf(Math.min(0.86, Math.max(yg ? 0.78 : 0.62, o.L - 0.05 + lift)), Math.min(0.17, o.C * 1.05), o.h),
      deep: labOf(Math.min(0.78, Math.max(yg ? 0.7 : 0.5, o.L - 0.17 + lift)), Math.min(0.16, o.C), o.h),
      hue: o.h, L: o.L, C: o.C, yg,
    };
    paletteCache.set(id, p);
  }
  return p;
}

export const WHITE: V3 = [0.975, 0, 0.01];
export const CREAM: V3 = [0.95, 0.004, 0.02];

/** the recipe constants (exported for the tests and for tuning) */
export const RECIPE = {
  whitish: { coatTint: 0.1, trimShade: 0.15, trimDeepDark: 0.06, jewelDark: 0.07, jewelChroma: 1.1 },
  full: { coatK: 0.8, coatUp: 0.05, ygLift: 0.08, trimWhite: 0.1, trimDeep: 0.45, liningUp: 0.15, gemDeeper: 0.12, gemChroma: 1.25, tasselTint: 0.45 },
} as const;

export type RobeMasks = {
  w: number; h: number;
  /** 0..255 per pixel (length w*h): coat, trim, gem, tassels+cords */
  coat: Uint8Array | Uint8ClampedArray; trim: Uint8Array | Uint8ClampedArray; gem: Uint8Array | Uint8ClampedArray; tas: Uint8Array | Uint8ClampedArray;
};

/** the first row where the coat mask has body (the hood's top): the lining band is measured from it */
export function coatTopRow(m: RobeMasks): number {
  for (let y = 0; y < m.h; y++) { let n = 0; for (let x = 0; x < m.w; x++) if (m.coat[y * m.w + x] > 127) n++; if (n > 3 * (m.w / 512)) return y; }
  return 0;
}

/**
 * Recolour `rgba` (w*h*4, straight alpha) IN PLACE for a member colour and a robe style. `scale` = art height / 768 (the recipes' pixel distances are in the 512x768 art's units;
 * a 256x384 sticker cell has scale 0.5). Only pixels with a non-zero mask are touched; alpha is never changed.
 */
export function recolourPixels(rgba: Uint8ClampedArray | Uint8Array, m: RobeMasks, color: MemberColorId, style: RobeStyle, scale = 1, topRow = coatTopRow(m)): void {
  const P = robePalette(color); const { w, h } = m; const lab: V3 = [0, 0, 0];
  const n = w * h;
  let coatT: V3 = CREAM, trimLight: V3, trimDeep: V3, gemCol: V3, tasCol: V3, shadeTas = 0.8;
  if (style === 'whitish') {
    const R = RECIPE.whitish;
    coatT = [CREAM[0] + (P.soft[0] - CREAM[0]) * R.coatTint, CREAM[1] + (P.soft[1] - CREAM[1]) * R.coatTint, CREAM[2] + (P.soft[2] - CREAM[2]) * R.coatTint];
    trimLight = WHITE; trimDeep = [P.strong[0] - R.trimDeepDark, P.strong[1], P.strong[2]];
    gemCol = [P.strong[0] - R.jewelDark, P.strong[1] * R.jewelChroma, P.strong[2] * R.jewelChroma]; tasCol = gemCol;
  } else {
    const R = RECIPE.full;
    trimLight = mixV(WHITE, P.soft, R.trimWhite); trimDeep = mixV(WHITE, P.strong, R.trimDeep);
    gemCol = [Math.max(P.strong[0] - R.gemDeeper, P.yg ? 0.62 : 0.45), P.strong[1] * R.gemChroma, P.strong[2] * R.gemChroma];
    tasCol = mixV(WHITE, P.strong, R.tasselTint); shadeTas = 0.8;
  }
  const Lt = Math.min(0.86, Math.max(0.7, P.L)), Ct = Math.min(0.095, Math.max(0.05, P.C * 0.8)) * 1.1, lift = P.yg ? RECIPE.full.ygLift : 0;
  const hr = (P.hue * Math.PI) / 180, ch = Math.cos(hr), sh = Math.sin(hr);
  const hoodA = topRow + 30 * scale, hoodB = topRow + 64 * scale;
  for (let i = 0; i < n; i++) {
    const wc = m.coat[i] / 255, wt = m.trim[i] / 255, wg = m.gem[i] / 255, ws = m.tas[i] / 255;
    const any = Math.min(1, wc + wt + wg + ws);
    if (any <= 0.003) continue;
    const o = i * 4; rgbToOklab(rgba[o], rgba[o + 1], rgba[o + 2], lab);
    const L = lab[0], C = Math.hypot(lab[1], lab[2]); let oL = L, oa = lab[1], ob = lab[2];
    const blend = (tl: number, ta: number, tb: number, wt_: number) => { oL = oL * (1 - wt_) + tl * wt_; oa = oa * (1 - wt_) + ta * wt_; ob = ob * (1 - wt_) + tb * wt_; };
    if (wc > 0) {
      if (style === 'whitish') {
        const dL = L - 0.47, k = 0.55 + 0.45 * clamp((-dL - 0.06) / 0.14, 0, 1), sc = clamp(C / 0.14, 0.5, 1.2);
        blend(coatT[0] + dL * k * 0.9, coatT[1] * sc, coatT[2] * sc, wc);
      } else {
        const Cn = Ct * clamp(C / 0.125, 0.35, 1.25), Ln = L + (Lt - 0.5) * 0.55 + lift + RECIPE.full.coatUp, K = RECIPE.full.coatK;
        blend(Ln, Cn * ch, Cn * sh, wc * K);
        const y = Math.floor(i / w); const hood = 1 - smooth(hoodA, hoodB, y); const lin = smooth(0.46, 0.3, L) * hood;
        if (lin > 0) blend(clamp(Ln + RECIPE.full.liningUp + 0.1, 0, 0.97), oa, ob, clamp(wc * lin, 0, 1) * K);
      }
    }
    if (wt > 0) {
      const wl = clamp((L - 0.3) / 0.62, 0, 1), shade = 0.15;
      blend(trimDeep[0] + (trimLight[0] - trimDeep[0]) * wl + (L - (0.3 + 0.62 * wl)) * shade, trimDeep[1] + (trimLight[1] - trimDeep[1]) * wl, trimDeep[2] + (trimLight[2] - trimDeep[2]) * wl, wt);
    }
    if (wg > 0 || ws > 0) {
      const f = clamp(0.7 + (C / 0.12) * 0.3, 0.7, 1.1);
      if (wg > 0) { const sh_ = style === 'full' ? 0.9 : 0.8; blend(clamp(gemCol[0] + (L - 0.42) * sh_, 0.25, 0.97), gemCol[1] * f, gemCol[2] * f, wg); }
      if (ws > 0) blend(clamp(tasCol[0] + (L - 0.42) * shadeTas, 0.25, 0.97), tasCol[1] * f, tasCol[2] * f, ws);
    }
    const rgb = oklabToRgb(oL, oa, ob);
    rgba[o] = Math.round(rgba[o] * (1 - any) + rgb[0] * any); rgba[o + 1] = Math.round(rgba[o + 1] * (1 - any) + rgb[1] * any); rgba[o + 2] = Math.round(rgba[o + 2] * (1 - any) + rgb[2] * any);
  }
}

/** the cache key of one recoloured picture (art url + colour + style) */
/** a member's GENERATED figure (stage 2B: `.../fig.webp`, 512 x 768 webp with alpha): it has no offline mask tile; its masks are computed from its pixels (robeMasks.ts) */
export const isFigureUrl = (srcUrl: string): boolean => /\/fig\.webp(\?|#|$)/.test(srcUrl);
export const recolourKey = (srcUrl: string, color: MemberColorId, style: RobeStyle) => `${srcUrl}|${color}|${style}`;

/** which mask file belongs to an art url (null = no masks, the picture stays as it is) */
export function maskUrlFor(srcUrl: string): { url: string; kind: 'flat' | 'sheet' | 'still' } | null {
  let m = /^\/lab\/chibi2d\/([a-z]\d{2})\.webp$/.exec(srcUrl);
  if (m) return { url: `/lab/chibi2d/mc/${m[1]}.m.webp`, kind: 'flat' };
  m = /^\/lab\/motion-stickers\/defaults\/([\w-]+)\.(sheet|still)\.webp$/.exec(srcUrl);
  if (m && MASKED_STICKERS.includes(m[1])) return { url: `/lab/motion-stickers/defaults/mc/${m[1]}.${m[2]}.m.webp`, kind: m[2] as 'sheet' | 'still' };
  return null;
}
/** the sticker sets that have masks (the lab's own figure e01, its default three) */
export const MASKED_STICKERS = ['e01-talk', 'e01-happy-talk', 'e01-surprised-talk'];
