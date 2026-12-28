// Chat stage: スタイル (style stickers). A style changes how YOUR character looks for one message (7頭身, ちび, でか, ちっちゃ, ふとい, ムキムキ ...). No new asset: it is a parametric morph of the existing
// 3D avatar (animal3d / human3d through the chat3d wrapper), done in the vertex shader of every material of the avatar (a string patch like the mouth decal's): the model is cut at the neck into a HEAD band and a
// BODY band; the head is scaled uniformly (so the face, sunglasses and mouth decal are never distorted), the body is scaled in height / width / depth, the legs get their own thickness and the shoulders a bell-shaped
// extra width (the rough ムキムキ approximation). The feet stay on the ground (y is only ever scaled about 0). The same vertex path also rotates the head alone (pitch / yaw / roll) for the わざ.
// `warpPoint` is the TypeScript twin of the GLSL (tests + the lab read-out); ranges are clamped so nothing breaks.
import * as THREE from 'three';
import type { Head } from './types';

export type StyleParams = {
  /** head scale (uniform, about the neck) */ head: number;
  /** body height scale (about the feet) */ bodyH: number;
  /** body width / depth scale (about the axis) */ bodyW: number; bodyD: number;
  /** extra width of the shoulders (bell around the shoulder line), 0 = none */ shoulder: number;
  /** thickness of the legs relative to the body */ legW: number;
  /** the final figure height relative to the normal one (the stage scales the figure by size / top) */ size: number;
};
export const NORMAL: StyleParams = { head: 1, bodyH: 1, bodyW: 1, bodyD: 1, shoulder: 0, legW: 1, size: 1 };
/** the clamps: nothing outside these is ever sent to the GPU */
export const STYLE_RANGE: { [K in keyof StyleParams]: [number, number] } = { head: [0.6, 1.5], bodyH: [0.6, 1.6], bodyW: [0.6, 1.5], bodyD: [0.6, 1.5], shoulder: [0, 0.8], legW: [0.6, 1.4], size: [0.65, 1.2] };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const clampStyle = (s: StyleParams): StyleParams => { const o = { ...s }; for (const k of Object.keys(STYLE_RANGE) as (keyof StyleParams)[]) o[k] = clamp(Number.isFinite(s[k]) ? s[k] : NORMAL[k], STYLE_RANGE[k][0], STYLE_RANGE[k][1]); return o; };
/** where the neck is in the model (the avatars are normalised: feet 0, 1.0 tall); the head band is above it */
export const NECK_Y = 0.58;

export type StyleDef = { id: string; ja: string; params: StyleParams; /** shown only behind ?styles=test until the profile work lets users produce them */ test: boolean };
const S = (id: string, ja: string, p: Partial<StyleParams>, test = true): StyleDef => ({ id, ja, params: clampStyle({ ...NORMAL, ...p }), test });
export const STYLES: readonly StyleDef[] = [
  S('futsuu', 'ふつう', {}, false),
  S('nanatou', '7頭身', { head: 0.7, bodyH: 1.5, bodyW: 0.85, bodyD: 0.85, legW: 0.8 }),
  S('chibi', 'ちび', { head: 1.35, bodyH: 0.7, bodyW: 1.1, bodyD: 1.1, size: 0.85 }),
  S('deka', 'でか', { bodyH: 1.1, bodyW: 1.15, bodyD: 1.15, size: 1.15 }),
  S('chitchai', 'ちっちゃ', { head: 1.1, size: 0.7 }),
  S('futoi', 'ふとい', { bodyW: 1.4, bodyD: 1.3, legW: 1.2 }),
  S('hosoi', 'ほそい', { bodyW: 0.68, bodyD: 0.75, legW: 0.8, bodyH: 1.08 }),
  S('muki', 'ムキムキ', { head: 0.88, bodyW: 1.2, bodyD: 1.15, shoulder: 0.55, legW: 1.2 }),
];
/** PRODUCT: only ふつう exists until the profile work (production of the other styles waits for it) */
export const PRODUCT_STYLE_IDS: readonly string[] = ['futsuu'];
/** the lab flag ?styles=test: the six test styles (ほそい is defined but not offered yet) */
export const TEST_STYLE_IDS: readonly string[] = ['futsuu', 'nanatou', 'chibi', 'deka', 'chitchai', 'futoi', 'muki'];
export const STYLE_BY_ID: Readonly<Record<string, StyleDef>> = Object.fromEntries(STYLES.map((s) => [s.id, s]));
/** the styles a client offers / understands: the product list, or the test list behind the flag */
export const styleIds = (testFlag: boolean): readonly string[] => (testFlag ? TEST_STYLE_IDS : PRODUCT_STYLE_IDS);
/** a message's style id -> the style this client plays: an unknown id (an old client, a newer one, or a test style without the flag) becomes ふつう */
export function resolveStyle(id: string | null | undefined, testFlag = false): StyleDef { return id && styleIds(testFlag).includes(id) ? STYLE_BY_ID[id] : STYLE_BY_ID.futsuu; }

/** the height of the morphed figure before the size normalisation (1.0 = normal) */
export const topOf = (s: StyleParams, neck = NECK_Y): number => neck * s.bodyH + (1 - neck) * s.head;
/** the factor the stage multiplies the figure's scale by, so the morphed figure is `size` tall whatever its proportions */
export const scaleOf = (s: StyleParams, neck = NECK_Y): number => s.size / topOf(s, neck);
export const lerpStyle = (a: StyleParams, b: StyleParams, k: number): StyleParams => { const o = { ...a }; for (const key of Object.keys(a) as (keyof StyleParams)[]) o[key] = a[key] + (b[key] - a[key]) * k; return o; };

const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** the TypeScript twin of the shader's styleWarp (same maths): model point -> morphed model point */
export function warpPoint(p: [number, number, number], s: StyleParams, head: Head = { pitch: 0, yaw: 0, roll: 0 }, neck = NECK_Y): [number, number, number] {
  const wh = sstep(neck - 0.05, neck + 0.05, p[1]);
  const legs = 1 - sstep(0.2, 0.38, p[1]); const bell = Math.exp(-(((p[1] - neck * 0.78) / 0.1) ** 2));
  const wx = s.bodyW * (1 + s.shoulder * bell) * (1 + (s.legW - 1) * legs);
  const b: [number, number, number] = [p[0] * wx, p[1] * s.bodyH, p[2] * s.bodyD];
  let qx = p[0], qy = p[1] - neck, qz = p[2];
  const roll = -head.roll; const cr = Math.cos(roll), sr = Math.sin(roll); [qx, qy] = [cr * qx - sr * qy, sr * qx + cr * qy];
  const cp = Math.cos(head.pitch), sp = Math.sin(head.pitch); [qy, qz] = [cp * qy - sp * qz, sp * qy + cp * qz];
  const cy = Math.cos(head.yaw), sy = Math.sin(head.yaw); [qx, qz] = [cy * qx + sy * qz, -sy * qx + cy * qz];
  const h: [number, number, number] = [qx * s.head, qy * s.head + neck * s.bodyH, qz * s.head];
  return [b[0] + (h[0] - b[0]) * wh, b[1] + (h[1] - b[1]) * wh, b[2] + (h[2] - b[2]) * wh];
}

export const GLSL_DECL = `uniform vec4 uStA; uniform vec4 uStB; uniform vec3 uStH;
vec3 styleWarp(vec3 p){
  float ny = uStB.w; float wh = smoothstep(ny - 0.05, ny + 0.05, p.y);
  float legs = 1.0 - smoothstep(0.2, 0.38, p.y); float bell = exp(-pow((p.y - ny * 0.78) / 0.1, 2.0));
  float wx = uStA.z * (1.0 + uStB.x * bell) * (1.0 + (uStB.y - 1.0) * legs);
  vec3 b = vec3(p.x * wx, p.y * uStA.y, p.z * uStA.w);
  vec3 q = p - vec3(0.0, ny, 0.0);
  float cr = cos(uStH.z), sr = sin(uStH.z); q.xy = vec2(cr * q.x - sr * q.y, sr * q.x + cr * q.y);
  float cp = cos(uStH.x), sp = sin(uStH.x); q.yz = vec2(cp * q.y - sp * q.z, sp * q.y + cp * q.z);
  float cy = cos(uStH.y), sy = sin(uStH.y); q.xz = vec2(cy * q.x + sy * q.z, -sy * q.x + cy * q.z);
  vec3 h = q * uStA.x + vec3(0.0, ny * uStA.y, 0.0);
  return mix(b, h, wh);
}
`;
export type StyleUniforms = { uStA: { value: THREE.Vector4 }; uStB: { value: THREE.Vector4 }; uStH: { value: THREE.Vector3 } };
export const makeStyleUniforms = (): StyleUniforms => ({ uStA: { value: new THREE.Vector4(1, 1, 1, 1) }, uStB: { value: new THREE.Vector4(0, 1, 0, NECK_Y) }, uStH: { value: new THREE.Vector3() } });
/** writes a style + head pose into the uniforms (clamped) */
export function setStyleUniforms(u: StyleUniforms, s0: StyleParams, head: Head = { pitch: 0, yaw: 0, roll: 0 }) {
  const s = clampStyle(s0); u.uStA.value.set(s.head, s.bodyH, s.bodyW, s.bodyD); u.uStB.value.set(s.shoulder, s.legW, 0, NECK_Y); u.uStH.value.set(clamp(head.pitch, -1, 1), clamp(head.yaw, -1, 1), -clamp(head.roll, -1, 1));
}
const POS = /vec4\(\s*position\s*,\s*1\.0\s*\)/g;
/** patches every ShaderMaterial under `root` that reads `vec4(position, 1.0)` (animal, human body / shells / ears / hair hulls) to read the warped point; idempotent; call every frame (the human rebuilds its hair
 *  materials when its colour changes, so new materials are picked up on the next frame). Returns how many materials were patched now. */
export function patchStyle(root: THREE.Object3D, u: StyleUniforms): number {
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      const sm = mat as THREE.ShaderMaterial; if (!sm.isShaderMaterial || sm.userData.styled) continue;
      if (!POS.test(sm.vertexShader)) { POS.lastIndex = 0; sm.userData.styled = 'skip'; continue; } POS.lastIndex = 0;
      sm.vertexShader = GLSL_DECL + sm.vertexShader.replace(POS, 'vec4(styleWarp(position), 1.0)');
      Object.assign(sm.uniforms, u); sm.userData.styled = true; sm.needsUpdate = true; m.frustumCulled = false; n++;
    }
  });
  return n;
}
