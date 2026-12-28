// KEPT AFTER THE HUMAN AVATAR WAS SCRAPPED (shared, relocate later): the h9 style-matching gates (scripts/profileart/h9/style_gates.mjs) read this file and the animal hair palette cites styleMatch.ts as its rule; the rest of lib/human3d was removed (history: git log -- apps/web/lib/human3d).
// Human 3D round 9: STYLE MATCHING of the 3D hair (and, optionally, the body parts) to the soft felt look of the body / animal fur (PROFILE-HUMAN-3D.md "Round 9").
// Treatments are shader options switched by ONE global mode (lab URL param ?hs=, default 'all'); every material registers itself and re-reads the mode, so the lab / harness can flip it at run time.
//   soft    (T1) colour softening: soft hair palette (no pure black: warm black-brown floor), painted contrast compressed, shadows = a darker + redder version of the hair hue (3-stop gradient map), floor guard
//   outline (T2) one thin soft warm-brown edge line (constant width in device px) on hair, ears, body, robe (screen-space derivative of n.v: no extra draw, no extra triangles)
//   felt    (T3) the body's fine felt grain on the hair, the CG sheen band / strand streak contrast weakened
//   shade   (T4) the body's soft wrapped light (no strong shading gradient, no bright fuzz rim) + a soft warm contact AO at the hairline / under the fringe
//   off     the round 8 look (kept reachable: ?hs=off); 'all' = soft+outline+felt+shade; any '+' list works: ?hs=soft+felt
import { hexToLch, lchToSrgb, HAIR_HEX, type Lch } from './palette';

export type HsFlags = { soft: number; outline: number; felt: number; shade: number };
export const HS_NAMES = ['soft', 'outline', 'felt', 'shade'] as const;
export const HS_DEFAULT = 'all';
export function parseHs(s: string | null | undefined): HsFlags {
  const m = (s ?? HS_DEFAULT).toLowerCase(), f: HsFlags = { soft: 0, outline: 0, felt: 0, shade: 0 };
  if (m === 'all') return { soft: 1, outline: 1, felt: 1, shade: 1 };
  if (m === 'off' || m === '0') return f;
  for (const k of m.split(/[+,]/)) if ((HS_NAMES as readonly string[]).includes(k)) f[k as keyof HsFlags] = 1;
  return f;
}
let mode = typeof location === 'undefined' ? HS_DEFAULT : new URLSearchParams(location.search).get('hs') ?? HS_DEFAULT;
export const HS: HsFlags = parseHs(mode);
const listeners = new Set<() => void>();
export const getHsMode = () => mode;
/** switch the mode at run time (lab / harness); every registered material updates its uniforms */
export function setHsMode(m: string) { mode = m; Object.assign(HS, parseHs(m)); listeners.forEach((l) => l()); }
/** a material registers a function that copies HS into its uniforms; it is called now and on every later change. Returns the unsubscribe function. */
export function onHs(fn: () => void): () => void { listeners.add(fn); fn(); return () => { listeners.delete(fn); }; }
export const hsVec = (): [number, number, number, number] => [HS.soft, HS.outline, HS.felt, HS.shade];
/** outline width in DEVICE pixels: 1.3 css px * the device pixel ratio (the same thin line at every screen density; in the app: pass the renderer's pixel ratio) */
export const OUTLINE_CSS_PX = 1.3;
export const outlinePx = (): number => OUTLINE_CSS_PX * (typeof window === 'undefined' ? 2 : Math.min(window.devicePixelRatio || 1, 3));

/** GLSL shared by hair / shell / ear / body materials: hsEdge = 1 inside a thin band along the silhouette (constant width in px, soft edge). d = 0.5 * (n.v) / fwidth(n.v) is the pixel distance to the edge of a smooth convex surface. */
export const HS_EDGE_GLSL = /* glsl */ `
uniform float uOutPx;
float hsEdge(float ndv) { float d = 0.5 * ndv / max(fwidth(ndv), 1e-3); return 1.0 - smoothstep(uOutPx * 0.55, uOutPx * 1.25 + 0.6, d); }
// the shared line colour: a darker, warmer version of the local colour, never black (same rule on hair, ears, skin, robe)
vec3 hsLine(vec3 c) { return c * vec3(0.60, 0.47, 0.43) + vec3(0.045, 0.028, 0.022); }
`;
/** soft felt grain of the body, shared (same octaves as humanMaterial.ts cute pass) */
export const HS_FELT_GLSL = /* glsl */ `
float hsH3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hsVn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hsH3(i), hsH3(i + vec3(1,0,0)), f.x), mix(hsH3(i + vec3(0,1,0)), hsH3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hsH3(i + vec3(0,0,1)), hsH3(i + vec3(1,0,1)), f.x), mix(hsH3(i + vec3(0,1,1)), hsH3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float hsFelt(vec3 vP) { float px = max(fwidth(vP.x) + fwidth(vP.y) + fwidth(vP.z), 1e-5), fineFade = 1.0 - smoothstep(0.35, 0.9, px * 230.0), midFade = 1.0 - smoothstep(0.35, 0.9, px * 80.0);
  return (hsVn(vP * 70.0) - 0.5) * 0.026 * midFade + (hsVn(vP * 210.0 + 7.3) - 0.5) * 0.050 * fineFade + (hsVn(vP * vec3(30.0, 160.0, 30.0) + 3.1) - 0.5) * 0.026 * fineFade + 0.008; }
`;

/** T1: the soft hair palette. A 3-stop gradient (shadow / base / light) in OKLCH per hair colour: natural colours lifted to a warm black-brown ... light brown family, shadows a darker and redder version
 *  of the hue (never black), highlights a lighter version of the same hue; fantasy colours softened the same way (lightness floor, chroma cap). The floor of the darkest stop is L 0.31 (2D hair parts: p1 0.35 .. 0.38). */
export const SOFT_BASE: Lch[] = [
  { L: 0.405, C: 0.034, h: 42 }, { L: 0.46, C: 0.048, h: 46 }, { L: 0.53, C: 0.066, h: 52 }, { L: 0.60, C: 0.082, h: 56 }, // soft black-brown, dark brown, chestnut, light brown
];
export type SoftTriple = { shade: [number, number, number]; base: [number, number, number]; light: [number, number, number] };
export function softHair(index: number): SoftTriple {
  const o = hexToLch(HAIR_HEX[index] ?? HAIR_HEX[1]);
  // natural 0-3: the hand-set family; others: lift the lightness a little towards the pastel body and cap the chroma
  const b: Lch = SOFT_BASE[index] ?? { L: Math.min(0.93, Math.max(o.L, 0.5) + 0.03 * (1 - o.L)), C: Math.min(o.C, 0.15) * 0.9, h: o.h };
  const dark = 1 - Math.min(1, Math.max(0, (b.L - 0.4) / 0.4)); // darker hair: more chroma in the shadow stop (reddish brown shadows)
  const shade: Lch = { L: Math.max(0.31, b.L - 0.085), C: b.C * (1.1 + 0.25 * dark) + 0.006, h: b.h - 6 }, light: Lch = { L: Math.min(0.97, b.L + 0.08), C: b.C * 0.9, h: b.h + 4 };
  return { shade: lchToSrgb(shade), base: lchToSrgb(b), light: lchToSrgb(light) };
}
