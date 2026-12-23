import type { MemberColorId } from '@/lib/planet/memberColor';
import { CREAM, RECIPE, WHITE, oklabToRgb, rgbToOklab, robePalette, type RobeStyle } from './robeRecolour';

/**
 * THE 2D ROBE RECOLOUR ON A 3D BODY (stage 3B). The same recipe as `recolourPixels` (lib/memberColor/robeRecolour.ts: palette values, strengths, both styles), evaluated per texel
 * in the fragment shader of the figure body from a MASK ATLAS (public/lab/head3d/body/body-fig.mask.png: R coat, G trim, B gem, A tassels + cords, made by scripts/head3d/body-masks.mjs
 * with the same colour rules as robeMasks.ts / rv.py) instead of per-picture masks. The per-member numbers are computed here (once per member colour + style) and sent as 5 per-instance vec4 (4 of them).
 *   A: coat target (whitish: the tinted cream; full: Lt, Ct*cos(hue), Ct*sin(hue)), w = 0 off | 1 whitish | 2 full, +4 for a yellow-green colour (the lightness lift)
 *   B: trim light + tassel a   C: trim deep + tassel b   D: gem colour + tassel L   (4 vec4: the figure body is at the 16-vertex-attribute limit of the weakest GPUs)
 * `robeTexel` is the same maths in TypeScript (the reference the tests hold against `recolourPixels`); ROBE_GLSL is its shader twin.
 */
type V3 = [number, number, number];
export type RobeVec = { A: [number, number, number, number]; B: [number, number, number, number]; C: [number, number, number, number]; D: [number, number, number, number] };
const mixV = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function robeVec(color: MemberColorId, style: RobeStyle): RobeVec {
  const P = robePalette(color);
  let coat: V3, trimLight: V3, trimDeep: V3, gemCol: V3, tasCol: V3;
  const Lt = Math.min(0.86, Math.max(0.7, P.L)), Ct = Math.min(0.095, Math.max(0.05, P.C * 0.8)) * 1.1, lift = P.yg ? RECIPE.full.ygLift : 0;
  const hr = (P.hue * Math.PI) / 180;
  if (style === 'whitish') {
    const R = RECIPE.whitish;
    coat = mixV(CREAM, P.soft, R.coatTint);
    trimLight = WHITE; trimDeep = [P.strong[0] - R.trimDeepDark, P.strong[1], P.strong[2]];
    gemCol = [P.strong[0] - R.jewelDark, P.strong[1] * R.jewelChroma, P.strong[2] * R.jewelChroma]; tasCol = gemCol;
  } else {
    const R = RECIPE.full;
    coat = [Lt, Ct * Math.cos(hr), Ct * Math.sin(hr)];
    trimLight = mixV(WHITE, P.soft, R.trimWhite); trimDeep = mixV(WHITE, P.strong, R.trimDeep);
    gemCol = [Math.max(P.strong[0] - R.gemDeeper, P.yg ? 0.62 : 0.45), P.strong[1] * R.gemChroma, P.strong[2] * R.gemChroma];
    tasCol = mixV(WHITE, P.strong, R.tasselTint);
  }
  void lift;
  return { A: [...coat, (style === 'whitish' ? 1 : 2) + (P.yg ? 4 : 0)], B: [...trimLight, tasCol[1]], C: [...trimDeep, tasCol[2]], D: [...gemCol, tasCol[0]] };
}

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** the shader's maths in TypeScript: one texel (linear RGB 0..1) + its masks (0..1) + the hood weight (0..1) -> the recoloured linear RGB */
export function robeTexel(rgb: V3, m: { coat: number; trim: number; gem: number; tas: number }, hood: number, v: RobeVec): V3 {
  const yg = v.A[3] > 3.5, style = v.A[3] - (yg ? 4 : 0), lift = yg ? RECIPE.full.ygLift : 0, shadeTas = 0.8;
  const any = Math.min(1, m.coat + m.trim + m.gem + m.tas);
  if (style < 0.5 || any <= 0.003) return rgb;
  const lab = rgbLinToOklab(rgb), L = lab[0], C = Math.hypot(lab[1], lab[2]);
  let o: V3 = [...lab];
  const blend = (t: V3, w: number) => { o = [o[0] * (1 - w) + t[0] * w, o[1] * (1 - w) + t[1] * w, o[2] * (1 - w) + t[2] * w]; };
  if (m.coat > 0) {
    if (style < 1.5) {
      const dL = L - 0.47, k = 0.55 + 0.45 * clamp((-dL - 0.06) / 0.14, 0, 1), sc = clamp(C / 0.14, 0.5, 1.2);
      blend([v.A[0] + dL * k * 0.9, v.A[1] * sc, v.A[2] * sc], m.coat);
    } else {
      const Cn = Math.hypot(v.A[1], v.A[2]) * clamp(C / 0.125, 0.35, 1.25), hue = Math.atan2(v.A[2], v.A[1]);
      const Ln = L + (v.A[0] - 0.5) * 0.55 + lift + RECIPE.full.coatUp, K = RECIPE.full.coatK;
      blend([Ln, Cn * Math.cos(hue), Cn * Math.sin(hue)], m.coat * K);
      const lin = sm(0.46, 0.3, L) * hood;
      if (lin > 0) blend([clamp(Ln + RECIPE.full.liningUp + 0.1, 0, 0.97), o[1], o[2]], clamp(m.coat * lin, 0, 1) * K);
    }
  }
  if (m.trim > 0) {
    const wl = clamp((L - 0.3) / 0.62, 0, 1), shade = 0.15;
    blend([v.C[0] + (v.B[0] - v.C[0]) * wl + (L - (0.3 + 0.62 * wl)) * shade, v.C[1] + (v.B[1] - v.C[1]) * wl, v.C[2] + (v.B[2] - v.C[2]) * wl], m.trim);
  }
  if (m.gem > 0 || m.tas > 0) {
    const f = clamp(0.7 + (C / 0.12) * 0.3, 0.7, 1.1);
    if (m.gem > 0) blend([clamp(v.D[0] + (L - 0.42) * (style > 1.5 ? 0.9 : 0.8), 0.25, 0.97), v.D[1] * f, v.D[2] * f], m.gem);
    if (m.tas > 0) blend([clamp(v.D[3] + (L - 0.42) * shadeTas, 0.25, 0.97), v.B[3] * f, v.C[3] * f], m.tas);
  }
  const out = oklabToLin(o[0], o[1], o[2]);
  return [rgb[0] * (1 - any) + out[0] * any, rgb[1] * (1 - any) + out[1] * any, rgb[2] * (1 - any) + out[2] * any];
}
function rgbLinToOklab(c: V3): V3 {
  const l = Math.cbrt(0.4122214708 * c[0] + 0.5363325363 * c[1] + 0.0514459929 * c[2]), m = Math.cbrt(0.2119034982 * c[0] + 0.6806995451 * c[1] + 0.1073969566 * c[2]), s = Math.cbrt(0.0883024619 * c[0] + 0.2817188376 * c[1] + 0.6299787005 * c[2]);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function oklabToLin(L: number, a: number, b: number): V3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, 0, 1), clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, 0, 1), clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s, 0, 1)];
}
void rgbToOklab; void oklabToRgb;

/** the shader twin of robeTexel: declarations (vertex part adds the varyings) and the fragment block that replaces `#include <color_fragment>`'s tail */
export const ROBE_GLSL_DECL = `
uniform sampler2D uRobeMask; uniform float uRobeDbg;
varying vec4 vRA; varying vec4 vRB; varying vec4 vRC; varying vec4 vRD; varying float vHood;
float rss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
vec3 rLab(vec3 c) { float l = pow(max(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b, 0.0), 1.0 / 3.0), m = pow(max(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b, 0.0), 1.0 / 3.0), s = pow(max(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b, 0.0), 1.0 / 3.0);
  return vec3(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s); }
vec3 rRgb(vec3 k) { float l = k.x + 0.3963377774 * k.y + 0.2158037573 * k.z, m = k.x - 0.1055613458 * k.y - 0.0638541728 * k.z, s = k.x - 0.0894841775 * k.y - 1.291485548 * k.z; l = l * l * l; m = m * m * m; s = s * s * s;
  return clamp(vec3(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), 0.0, 1.0); }
vec3 robeRecolour(vec3 rgb, vec4 m, vec2 uvv) {
  bool yg = vRA.w > 3.5; float style = vRA.w - (yg ? 4.0 : 0.0); float lift = yg ? 0.08 : 0.0; float any = min(1.0, m.r + m.g + m.b + m.a);
  if (style < 0.5 || any <= 0.003) return rgb;
  vec3 lab = rLab(rgb); float L = lab.x, C = length(lab.yz); vec3 o = lab;
  if (m.r > 0.0) {
    if (style < 1.5) { float dL = L - 0.47, k = 0.55 + 0.45 * clamp((-dL - 0.06) / 0.14, 0.0, 1.0), sc = clamp(C / 0.14, 0.5, 1.2); o = mix(o, vec3(vRA.x + dL * k * 0.9, vRA.y * sc, vRA.z * sc), m.r); }
    else { float Cn = length(vRA.yz) * clamp(C / 0.125, 0.35, 1.25); vec2 dir = normalize(vRA.yz); float Ln = L + (vRA.x - 0.5) * 0.55 + lift + 0.05;
      o = mix(o, vec3(Ln, Cn * dir.x, Cn * dir.y), m.r * 0.8);
      float lin = rss(0.46, 0.3, L) * vHood; if (lin > 0.0) o = mix(o, vec3(clamp(Ln + 0.25, 0.0, 0.97), o.y, o.z), clamp(m.r * lin, 0.0, 1.0) * 0.8); }
  }
  if (m.g > 0.0) { float wl = clamp((L - 0.3) / 0.62, 0.0, 1.0); o = mix(o, vec3(vRC.x + (vRB.x - vRC.x) * wl + (L - (0.3 + 0.62 * wl)) * 0.15, vRC.y + (vRB.y - vRC.y) * wl, vRC.z + (vRB.z - vRC.z) * wl), m.g); }
  if (m.b > 0.0 || m.a > 0.0) { float f = clamp(0.7 + (C / 0.12) * 0.3, 0.7, 1.1);
    if (m.b > 0.0) o = mix(o, vec3(clamp(vRD.x + (L - 0.42) * (style > 1.5 ? 0.9 : 0.8), 0.25, 0.97), vRD.y * f, vRD.z * f), m.b);
    if (m.a > 0.0) o = mix(o, vec3(clamp(vRD.w + (L - 0.42) * 0.8, 0.25, 0.97), vRB.w * f, vRC.w * f), m.a); }
  return mix(rgb, rRgb(o), any);
}
`;
export const ROBE_GLSL_FRAG = '  diffuseColor.rgb = robeRecolour(diffuseColor.rgb, texture2D(uRobeMask, vMapUv), vMapUv);';
