import * as THREE from 'three';
import { MEMBER_COLORS, isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';

/**
 * MEMBER-COLOUR TINT (prototype, design/spec/moon-core/MEMBER-COLOR.md). Off unless the page has ?mc=<id> (sakura, coral, tamago, wakaba, mint, sky, fuji, ruri).
 * A small shader patch on a toon material that already has its baked `map`: a per-asset MASK texture (public/lab/moon/mc/<asset>.mask.png, made by
 * scripts/moonassets/membercolor-masks.py; same UVs as the baked texture) says where the lavender is. There, in OKLab, the hue is turned to the member hue,
 * the chroma is the member's chroma clamped into a pastel band (the texture's own chroma variation kept) and the lightness is nudged inside a narrow band; the
 * result is mixed with the original by mask x strength. No new draw, no new triangle, no new geometry, ONE shared uniform set drives every tinted material
 * (so a profile / theme change is `setMemberColor(id)` and nothing else). No glow, no specular (the material stays MeshToonMaterial).
 * ?mcs=<0..1 | soft | strong> sets the strength (default soft = 0.5; strong = 0.85).
 */
export const MC_STRENGTH = { soft: 0.5, strong: 0.85 } as const;
// the lavender the masks were cut from (mean OKLCH of the masked texels): the target is expressed relative to it
const REF = { L: 0.76, C: 0.075 };
// the pastel band: chroma and lightness of the target are clamped here, whatever the member colour's own values are
export const BAND = { cMin: 0.05, cMax: 0.095, lMin: 0.7, lMax: 0.86 };
/** DECIDED (owner 2026-12-22): per-asset default strength, as a factor of the base strength (soft = 0.5): sofa soft goods 0.5, rocket 0.45 */
export const ASSET_SCALE: Record<string, number> = { sofa: 1, sofa_b: 1, rocket_door: 0.9 };
/** yellow / green member colours (hue 70..170) turn muddy grey-olive on the dark mauve blanket: their lightness is lifted by this much (OKLab L) */
export const YELLOW_GREEN_LIFT = 0.12;
/** and their target chroma is raised a little (a half-mix with a dark mauve otherwise goes grey) */
export const YELLOW_GREEN_CHROMA = 1.35;
/** and their strength is raised (x1.4, capped at 1): at 0.5 the dark blanket stays taupe whatever the lightness */
export const YELLOW_GREEN_STRENGTH = 1.4;
export const needsLift = (hueDeg: number) => hueDeg >= 70 && hueDeg <= 170;

// ---- sRGB hex -> OKLCH (JS side, only for the 8 member colours) ----
const s2l = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function hexToOklch(hex: string): { L: number; C: number; h: number } {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = s2l(((n >> 16) & 255) / 255), g = s2l(((n >> 8) & 255) / 255), b = s2l((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(a, bb), h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 };
}
/** the pastel-clamped tint target of a member colour */
export function tintTarget(id: MemberColorId) {
  const o = hexToOklch(MEMBER_COLORS[id].hex);
  const C = Math.min(BAND.cMax, Math.max(BAND.cMin, o.C * 0.8)), L = Math.min(BAND.lMax, Math.max(BAND.lMin, o.L));
  return { hue: o.h, C, L };
}

// ---- shared uniforms ----
const U = {
  uMcDir: { value: new THREE.Vector2(1, 0) }, // unit hue direction in the (a, b) plane
  uMcC: { value: 0.07 }, // target chroma (clamped)
  uMcL: { value: 0 }, // lightness shift applied to the texel (target L - reference L, damped)
  uMcK: { value: 0 }, // overall strength (0 = off)
};
let current: MemberColorId | null = null;
export function setMemberColor(id: MemberColorId | null, strength?: number) {
  current = id;
  if (!id) { U.uMcK.value = 0; return; }
  const t = tintTarget(id);
  U.uMcDir.value.set(Math.cos((t.hue * Math.PI) / 180), Math.sin((t.hue * Math.PI) / 180));
  U.uMcC.value = needsLift(t.hue) ? Math.min(0.125, t.C * YELLOW_GREEN_CHROMA) : t.C;
  U.uMcL.value = (t.L - REF.L) * 0.6 + (needsLift(t.hue) ? YELLOW_GREEN_LIFT : 0);
  if (strength != null) U.uMcK.value = Math.min(1, strength * (needsLift(t.hue) ? YELLOW_GREEN_STRENGTH : 1));
}
export const memberColorNow = () => current;

function strengthFrom(v: string | null): number {
  if (v === 'strong') return MC_STRENGTH.strong;
  if (v === 'soft' || v == null || v === '') return MC_STRENGTH.soft;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : MC_STRENGTH.soft;
}
let inited = false;
function init() {
  if (inited) return;
  inited = true;
  if (typeof location === 'undefined') return;
  const q = new URLSearchParams(location.search);
  const id = q.get('mc');
  if (isMemberColorId(id)) setMemberColor(id, strengthFrom(q.get('mcs')));
}
export const memberTintOn = () => { init(); return U.uMcK.value > 0; };

const masks = new Map<string, THREE.Texture>();
function maskTex(asset: string): THREE.Texture {
  let t = masks.get(asset);
  if (!t) {
    t = new THREE.TextureLoader().load(`/lab/moon/mc/${asset}.mask.png`);
    t.flipY = false; // glTF UVs, the same as the baked map
    t.colorSpace = THREE.NoColorSpace;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 1;
    masks.set(asset, t);
  }
  return t;
}

const GLSL_HEAD = `
uniform sampler2D uMcMask; uniform vec2 uMcDir; uniform float uMcC; uniform float uMcL; uniform float uMcK; uniform float uMcA;
vec3 mcToOk(vec3 c){ float l=pow(max(0.4122214708*c.r+0.5363325363*c.g+0.0514459929*c.b,0.),1./3.); float m=pow(max(0.2119034982*c.r+0.6806995451*c.g+0.1073969566*c.b,0.),1./3.); float s=pow(max(0.0883024619*c.r+0.2817188376*c.g+0.6299787005*c.b,0.),1./3.);
  return vec3(0.2104542553*l+0.793617785*m-0.0040720468*s, 1.9779984951*l-2.428592205*m+0.4505937099*s, 0.0259040371*l+0.7827717662*m-0.808675766*s); }
vec3 mcFromOk(vec3 c){ float l=c.x+0.3963377774*c.y+0.2158037573*c.z; float m=c.x-0.1055613458*c.y-0.0638541728*c.z; float s=c.x-0.0894841775*c.y-1.291485548*c.z; l=l*l*l; m=m*m*m; s=s*s*s;
  return vec3(4.0767416621*l-3.3077115913*m+0.2309699292*s, -1.2684380046*l+2.6097574011*m-0.3413193965*s, -0.0041960863*l-0.7034186147*m+1.707614701*s); }
`;
const GLSL_BODY = `
{
  float mcM = texture2D(uMcMask, vMapUv).r * uMcK * uMcA;
  if (mcM > 0.003) {
    vec3 lab = mcToOk(diffuseColor.rgb);
    float C = length(lab.yz);
    float Cn = uMcC * clamp(C / ${REF.C.toFixed(3)}, 0.35, 1.25);
    vec3 tgt = vec3(lab.x + uMcL, uMcDir * Cn);
    diffuseColor.rgb = clamp(mcFromOk(mix(lab, tgt, mcM)), 0.0, 1.0);
  }
}
`;

/**
 * The hook: call on a toon material that has a baked map (sofa, rocket hull). A no-op unless ?mc= is on, so the default path is untouched
 * (same shader, same program). `asset` = the mask file name (sofa, sofa_b, rocket_door).
 */
export function tintMember<M extends THREE.MeshToonMaterial>(m: M, asset: string): M {
  if (!memberTintOn() || !m.map) return m;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  const mask = maskTex(asset);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uMcMask = { value: mask };
    sh.uniforms.uMcDir = U.uMcDir; sh.uniforms.uMcC = U.uMcC; sh.uniforms.uMcL = U.uMcL; sh.uniforms.uMcK = U.uMcK; sh.uniforms.uMcA = { value: ASSET_SCALE[asset] ?? 1 };
    sh.fragmentShader = GLSL_HEAD + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + GLSL_BODY);
  };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|mc';
  return m;
}
