/**
 * One template mini for many members (client 2026-12-16, /lab/mini3d). The crowd is ONE set of meshes drawn with
 * InstancedMesh; everything that makes a member different is a per-instance attribute read by the vertex/fragment
 * shader, and every animation (wander, hop, limbs, wing flap, jelly pulse, balloon sway) is computed in the vertex
 * shader from one time uniform. So the CPU cost of a frame does not grow with the number of members.
 *
 * per-instance attributes
 *   iA = (x, z, phase 0..1, scale)      iB = (tint rgb (linear), face index)
 *   iC = (ear length, ear width, ear spread, ear roundness)     iD = (speed, grow, variant, walk)
 * skins ("what the planet turns the shared ball into"): ball | limbs | wings | jelly | mini (stand-in 2-head + balloon)
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export type Skin = 'ball' | 'limbs' | 'wings' | 'jelly' | 'body' | 'mini';
export type Acc = 'none' | 'balloon' | 'wings' | 'jelly';
export const SKINS: Skin[] = ['ball', 'limbs', 'wings', 'jelly', 'body', 'mini'];

export interface Crowd {
  n: number;
  iA: Float32Array;
  iB: Float32Array;
  iC: Float32Array;
  iD: Float32Array;
  hw: number;
  hd: number;
  scale: number;
}

const EARS: [number, number, number, number][] = [
  [0.62, 0.3, 0.42, 0], // fox
  [0.42, 0.28, 0.46, 0], // cat
  [1.1, 0.2, 0.3, 1], // rabbit
  [0.22, 0.26, 0.52, 1], // bear
  [0.1, 0.13, 0.5, 1], // hamster
];
const TINTS = ['#3f6fd0', '#d05f8a', '#3fb089', '#e0a13a', '#8a5fd0', '#d0603f', '#2fa6c8', '#9bb83a', '#c05fb8', '#5f6fa0', '#e07a5f', '#4fa070'];

const mulberry = (a: number) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** members on a jittered grid that fills the (hw x hd) ground, each a little different */
export function makeCrowd(n: number, hw: number, hd: number, seed = 7): Crowd {
  const rnd = mulberry(seed);
  const s = Math.sqrt((4 * hw * hd) / n);
  const scale = Math.min(0.95, Math.max(0.08, s * 0.4));
  const cols = Math.max(1, Math.round((2 * hw) / s));
  const rows = Math.ceil(n / cols);
  const iA = new Float32Array(n * 4), iB = new Float32Array(n * 4), iC = new Float32Array(n * 4), iD = new Float32Array(n * 4);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const cx = i % cols, cz = Math.floor(i / cols);
    iA.set([-hw + (cx + 0.5) * ((2 * hw) / cols) + (rnd() - 0.5) * s * 0.3, -hd + (cz + 0.5) * ((2 * hd) / rows) + (rnd() - 0.5) * s * 0.3, rnd(), scale * (0.85 + rnd() * 0.3)], i * 4);
    c.set(TINTS[Math.floor(rnd() * TINTS.length)]);
    iB.set([c.r, c.g, c.b, Math.floor(rnd() * 8)], i * 4);
    const e = EARS[Math.floor(rnd() * EARS.length)];
    iC.set([e[0] * (0.9 + rnd() * 0.2), e[1], e[2], e[3]], i * 4);
    iD.set([0.35 + rnd() * 0.25, 1, Math.floor(rnd() * 4), 1], i * 4);
  }
  return { n, iA, iB, iC, iD, hw, hd, scale };
}

export const attach = (g: THREE.BufferGeometry, c: Crowd) => {
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(c.iA, 4));
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(c.iB, 4));
  g.setAttribute('iC', new THREE.InstancedBufferAttribute(c.iC, 4));
  g.setAttribute('iD', new THREE.InstancedBufferAttribute(c.iD, 4));
  return g;
};

export type Uniforms = {
  uT: { value: number };
  uWander: { value: number };
  uGrow: { value: number };
  uAlpha: { value: number };
};
export const makeUniforms = (): Uniforms => ({ uT: { value: 0 }, uWander: { value: 0.9 }, uGrow: { value: 1 }, uAlpha: { value: 1 } });

// ---------------------------------------------------------------------------------------------- shared GLSL
const HEAD = /* glsl */ `
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD;
uniform float uT; uniform float uWander; uniform float uLift; uniform float uGrow;
varying vec3 vTint; varying vec3 vN; varying vec3 vObj; varying vec2 vUv; varying float vFace; varying float vVar; varying float vK; varying float vView; varying float vMir;
float gT, gYaw, gHop, gWalk; vec2 gOff;
void setup() {
  gT = uT * iD.x + iA.z * 6.2831853;
  float R = iA.w * uWander;
  gOff = R * vec2(cos(gT), sin(gT));
  vec2 vel = vec2(-sin(gT), cos(gT));
  gYaw = atan(vel.x, vel.y);
  gWalk = gT * 7.0;
  gHop = abs(sin(gWalk)) * 0.10 * iD.w;
  vTint = iB.rgb; vFace = iB.w; vVar = iD.z;
}
vec3 rotY(vec3 p) { float c = cos(gYaw), s = sin(gYaw); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
vec3 place(vec3 p) { return rotY(p * iA.w) + vec3(iA.x + gOff.x, (uLift + gHop) * iA.w, iA.y + gOff.y); }
`;
const FS_HEAD = /* glsl */ `
uniform float uAlpha;
varying vec3 vTint; varying vec3 vN; varying vec3 vObj; varying vec2 vUv; varying float vFace; varying float vVar; varying float vK; varying float vView; varying float vMir;
float shade(vec3 n) { return 0.74 + 0.26 * dot(normalize(n), normalize(vec3(0.35, 0.8, 0.5))); }
`;
const OUT = /* glsl */ `
  gl_FragColor = vec4(col, uAlpha);
  #include <colorspace_fragment>
`;
const mat = (vs: string, fs: string, u: Uniforms, extra: Record<string, unknown> = {}, opts: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ vertexShader: HEAD + vs, fragmentShader: FS_HEAD + fs, uniforms: { ...u, uLift: { value: 1 }, ...(extra as object) } as never, ...opts });

// ---------------------------------------------------------------------------------------------- geometry
/** ?seg=lo: the lower-poly ball and head (about 560 triangles instead of 2240) for the far crowd */
export const cfg = { lo: false };
export const ballGeo = () => (cfg.lo ? new THREE.SphereGeometry(1, 20, 14) : new THREE.SphereGeometry(1, 40, 28));
const hoodGeo = () => {
  const pts = [[0.66, 0.78], [0.64, 0.95], [0.52, 1.18], [0.36, 1.4], [0.18, 1.56], [0.0, 1.62]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 20);
};
const earGeo = () => {
  const out: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const g = new THREE.ConeGeometry(0.5, 1, 8, 3).translate(0, 0.5, 0).toNonIndexed();
    g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(side), 1));
    out.push(g);
  }
  return mergeGeometries(out)!;
};
const faceGeo = () => new THREE.PlaneGeometry(0.62, 0.93);

/** four thin tubes (left arm, right arm, left leg, right leg); aLimb = which, y in [-1, 0] is the way out of the root */
const limbGeo = () => {
  const out: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const g = new THREE.CylinderGeometry(0.12, 0.1, 1, 8, 3).translate(0, -0.5, 0);
    g.setAttribute('aLimb', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1));
    out.push(g);
  }
  return mergeGeometries(out)!;
};
const wingGeo = () => {
  const out: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const g = new THREE.PlaneGeometry(1, 1, 10, 10).translate(0.5, 0, 0);
    g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(side), 1));
    out.push(g);
  }
  return mergeGeometries(out)!;
};
const bellGeo = () => new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const tentacleGeo = () => {
  const K = 10, S = 8;
  const pos: number[] = [], aK: number[] = [], aT: number[] = [], idx: number[] = [];
  for (let k = 0; k < K; k++) {
    const a = (k / K) * Math.PI * 2;
    for (let s = 0; s <= S; s++) {
      for (const w of [-1, 1]) {
        pos.push(Math.cos(a) * 0.62 - Math.sin(a) * 0.035 * w, 0, Math.sin(a) * 0.62 + Math.cos(a) * 0.035 * w);
        aK.push(k);
        aT.push(s / S);
      }
    }
    const b = k * (S + 1) * 2;
    for (let s = 0; s < S; s++) {
      const i = b + s * 2;
      idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(aK, 1));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1));
  g.setIndex(idx);
  return g;
};
const miniHeadGeo = () => (cfg.lo ? new THREE.SphereGeometry(0.24, 16, 11) : new THREE.SphereGeometry(0.24, 32, 22));
const miniBodyGeo = () => new THREE.LatheGeometry([[0.0, 0.0], [0.34, 0.0], [0.3, 0.4], [0.22, 0.85], [0.16, 1.0], [0.0, 1.0]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
const balloonGeo = () => new THREE.SphereGeometry(0.75, 24, 16);
const stringGeo = () => new THREE.CylinderGeometry(0.01, 0.01, 1, 4, 1).translate(0, 0.5, 0);

// ---------------------------------------------------------------------------------------------- materials
export interface Atlas {
  master: THREE.Texture;
  faces: THREE.Texture;
  /** whole 4.3-head bodies (hood on), 4 views x 8 members: the 2D rig's pictures */
  bodies: THREE.Texture;
}

function ballMat(u: Uniforms, a: Atlas, lift: number, outline = false) {
  const m = mat(
    outline
      ? `void main(){ setup(); vec3 wp = place(position + normal * 0.045); gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }`
      : `void main(){ setup(); vN = rotY(normal); vObj = position; gl_Position = projectionMatrix * viewMatrix * vec4(place(position), 1.0); }`,
    outline
      ? `void main(){ vec3 col = vec3(0.05, 0.05, 0.13);${OUT} }`
      : `uniform sampler2D uMap;
void main(){
  vec2 uv = vec2(0.5 + vObj.x * 0.5, 1.0 - (286.5 - vObj.y * 225.5) / 512.0);
  vec4 c = texture2D(uMap, uv);
  float lum = dot(c.rgb, vec3(0.3, 0.59, 0.11));
  float gold = smoothstep(0.02, 0.14, c.r - c.b);
  float hl = smoothstep(0.3, 0.7, lum);
  vec3 sky = vTint * (lum * 3.2 + 0.05);
  vec3 col = mix(sky, c.rgb, max(gold, hl)) * shade(vN);${OUT}
}`,
    u,
    { uMap: { value: a.master } },
    outline ? { side: THREE.BackSide } : {},
  );
  m.uniforms.uLift.value = lift;
  return m;
}
function hoodMat(u: Uniforms, lift: number) {
  const m = mat(`void main(){ setup(); vN = rotY(normal); vObj = position; gl_Position = projectionMatrix * viewMatrix * vec4(place(position), 1.0); }`,
    `void main(){ vec3 col = (vTint * 0.32 + vec3(0.03, 0.04, 0.09)) * shade(vN) * (0.8 + 0.4 * smoothstep(0.8, 1.6, vObj.y));${OUT} }`, u);
  m.uniforms.uLift.value = lift;
  return m;
}
function earMat(u: Uniforms, lift: number, hoodY: number, k = 1) {
  // ears stand on the hood's top; len/width/spread/roundness are the member's ear kind
  const m = mat(
    `attribute float aSide; uniform float uHoodY; uniform float uEarK;
void main(){
  setup();
  vec3 p = position;
  float r = mix(1.0 - p.y, sqrt(max(0.0, 1.0 - p.y * p.y)), iC.w);
  p.xz *= r * iC.y * 3.0 * uEarK;
  p.y *= iC.x * 1.3 * uEarK;
  float tilt = aSide * 0.28;
  p = vec3(p.x * cos(tilt) - p.y * sin(tilt), p.x * sin(tilt) + p.y * cos(tilt), p.z);
  p += vec3(aSide * iC.z * 0.62 * uEarK, uHoodY, 0.0);
  vN = rotY(normalize(vec3(position.x, 0.4, position.z)));
  vObj = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(place(p), 1.0);
}`,
    `void main(){ vec3 col = (vTint * 0.4 + vec3(0.06, 0.07, 0.12)) * shade(vN) + vec3(0.18, 0.1, 0.1) * smoothstep(0.1, 0.9, vObj.y) * 0.4;${OUT} }`,
    u, { uHoodY: { value: hoodY }, uEarK: { value: k } },
  );
  m.uniforms.uLift.value = lift;
  return m;
}
function faceMat(u: Uniforms, a: Atlas, lift: number, size: number, yOff: number, zOff: number, views = false, crop = 1) {
  const m = mat(
    `uniform float uSize; uniform float uYOff; uniform float uZOff; uniform float uViews; uniform float uCrop;
void main(){
  setup();
  vec3 c = place(vec3(0.0, uYOff, 0.0));
  vec4 mv = viewMatrix * vec4(c, 1.0);
  vec2 qp = position.xy;
  if (uCrop < 0.99) qp.y = (qp.y + 0.465) * uCrop - 0.2;
  mv.xy += qp * uSize * iA.w;
  mv.z += uZOff * iA.w;
  vUv = uv;
  vec3 fw = rotY(vec3(0.0, 0.0, 1.0));
  vec2 cd = normalize(cameraPosition.xz - c.xz);
  float cs = dot(fw.xz, cd);
  float vw = cs > 0.8 ? 0.0 : (cs > 0.3 ? 1.0 : (cs > -0.4 ? 2.0 : 3.0));
  vView = uViews > 0.5 ? vw : 0.0;
  vMir = (fw.x * cd.y - fw.z * cd.x) < 0.0 ? -1.0 : 1.0;
  gl_Position = projectionMatrix * mv;
}`,
    `uniform sampler2D uFaces; uniform float uCrop;
void main(){
  float ux = (vView > 0.5 && vView < 2.5 && vMir < 0.0) ? 1.0 - vUv.x : vUv.x;
  vec2 uv = vec2((vView + ux) / 4.0, 1.0 - (vFace + 1.0) / 8.0 + vUv.y * uCrop / 8.0);
  vec4 c = texture2D(uFaces, uv);
  if (c.a < 0.5) discard;
  vec3 col = c.rgb;${OUT}
}`,
    u, { uFaces: { value: a.faces }, uSize: { value: size }, uYOff: { value: yOff }, uZOff: { value: zOff }, uViews: { value: views ? 1 : 0 }, uCrop: { value: views ? crop : 0.62 } },
  );
  m.uniforms.uLift.value = lift;
  return m;
}
function limbMat(u: Uniforms, lift: number, armRoot: THREE.Vector3, legRoot: THREE.Vector3, lens: THREE.Vector2) {
  const m = mat(
    `attribute float aLimb; uniform vec3 uArmRoot; uniform vec3 uLegRoot; uniform vec2 uLens;
void main(){
  setup();
  float k = aLimb;
  bool arm = k < 1.5;
  float side = (k < 0.5 || (k > 1.5 && k < 2.5)) ? -1.0 : 1.0;
  float len = (arm ? uLens.x : uLens.y) * uGrow;
  vec3 lp = position;
  float tip = -position.y;
  lp.xz *= smoothstep(0.0, 0.25, uGrow) * (1.0 + 0.5 * smoothstep(0.82, 1.0, tip));
  lp.y *= len;
  if (arm) { float a = side * 0.5; lp = vec3(lp.x * cos(a) - lp.y * sin(a), lp.x * sin(a) + lp.y * cos(a), lp.z); }
  float ph = (k < 0.5 || k > 2.5) ? 0.0 : 3.14159;
  float ang = sin(gWalk + ph) * (arm ? 0.6 : 0.75) * iD.w;
  lp = vec3(lp.x, lp.y * cos(ang) - lp.z * sin(ang), lp.y * sin(ang) + lp.z * cos(ang));
  vec3 root = arm ? vec3(side * uArmRoot.x, uArmRoot.y, uArmRoot.z) : vec3(side * uLegRoot.x, uLegRoot.y, uLegRoot.z);
  vN = rotY(normalize(vec3(position.x, 0.2, position.z)));
  vK = tip;
  gl_Position = projectionMatrix * viewMatrix * vec4(place(root + lp), 1.0);
}`,
    `void main(){ vec3 col = mix(vTint * 0.55 + vec3(0.25, 0.2, 0.2), vec3(0.95, 0.8, 0.7), smoothstep(0.7, 1.0, vK)) * shade(vN);${OUT} }`,
    u, { uArmRoot: { value: armRoot }, uLegRoot: { value: legRoot }, uLens: { value: lens } },
    { side: THREE.DoubleSide },
  );
  m.uniforms.uLift.value = lift;
  return m;
}
function wingMat(u: Uniforms, lift: number, root = new THREE.Vector3(0, 0.1, -0.88), ws = 1) {
  const m = mat(
    `attribute float aSide; uniform vec3 uWRoot; uniform float uWs;
void main(){
  setup();
  float ft = uT * 9.0 * (0.8 + 0.4 * fract(iA.z * 7.0)) + iA.z * 40.0;
  float ang = sin(ft) * 0.85 + 0.25;
  vec3 w = uWs * vec3(position.x * 1.7, position.y * 1.5 * (0.6 + 0.4 * position.x), 0.0);
  w.y += 0.25 * position.x * position.x;
  float a = aSide * ang;
  vec3 r = vec3(aSide * w.x * cos(ang) - w.y * sin(a), aSide * w.x * sin(ang) * aSide + w.y * cos(a), -0.05 - w.x * 0.18 * sin(ang));
  r.x = aSide * w.x * cos(ang) - w.y * sin(a);
  r.y = w.x * sin(ang) + w.y * cos(a);
  vUv = vec2(position.x, position.y + 0.5);
  vN = rotY(vec3(0.0, 0.3, -1.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(place(uWRoot + r * 1.0), 1.0);
}`,
    `void main(){
  float a = vUv.x, b = vUv.y * 2.0 - 1.0;
  float fore = length(vec2((a - 0.55) / 0.5, (b - 0.42) / 0.55));
  float hind = length(vec2((a - 0.45) / 0.4, (b + 0.5) / 0.42));
  float m = min(fore, hind);
  if (m > 1.0) discard;
  vec3 base = vTint * 1.25 + 0.08;
  vec3 accent = mix(vec3(1.0, 0.93, 0.72), base, 0.25);
  float v = vVar;
  float pat;
  if (v < 0.5) pat = smoothstep(0.2, 0.0, length(fract(vec2(a, b) * 4.0) - 0.5) - 0.18);
  else if (v < 1.5) pat = step(0.5, fract(a * 6.0 + b * 1.5));
  else if (v < 2.5) pat = smoothstep(0.25, 0.2, length(vec2(a - 0.7, b - 0.55)));
  else pat = smoothstep(0.1, 0.9, a);
  vec3 col = mix(base, accent, pat * 0.85);
  col = mix(col, vec3(0.06, 0.05, 0.13), smoothstep(0.82, 0.98, m));
  col *= 0.9 + 0.1 * sin(a * 9.0);${OUT}
}`,
    u, { uWRoot: { value: root }, uWs: { value: ws } }, { side: THREE.DoubleSide },
  );
  m.uniforms.uLift.value = lift;
  return m;
}
const bayer = `float bayer(vec2 p){ vec2 q = mod(floor(p), 4.0); float i = q.x + q.y * 4.0;
  float t[16]; t[0]=0.0;t[1]=8.0;t[2]=2.0;t[3]=10.0;t[4]=12.0;t[5]=4.0;t[6]=14.0;t[7]=6.0;t[8]=3.0;t[9]=11.0;t[10]=1.0;t[11]=9.0;t[12]=15.0;t[13]=7.0;t[14]=13.0;t[15]=5.0;
  for (int k = 0; k < 16; k++) if (float(k) == i) return (t[k] + 0.5) / 16.0; return 0.5; }`;
function bellMat(u: Uniforms, lift: number, k = 1) {
  const m = mat(
    `uniform float uK;
void main(){
  setup();
  float s = sin(gT * 9.0);
  vec3 p = position * uK;
  p.xz *= 1.0 + 0.1 * s * (1.0 - position.y);
  p.y *= 0.85 - 0.12 * s;
  vN = rotY(normal); vObj = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(place(p + vec3(0.0, 0.05 * sin(gT * 4.5), 0.0)), 1.0);
}`,
    `${bayer}
void main(){
  vec3 n = normalize(vN);
  float f = pow(1.0 - clamp(n.y * 0.7 + 0.3, 0.0, 1.0), 1.5);
  float a = mix(0.35, 0.92, f);
  if (a < bayer(gl_FragCoord.xy)) discard;
  vec3 col = mix(vTint * 1.3 + 0.35, vec3(1.0), f * 0.5) * shade(vN);${OUT}
}`,
    u, { uK: { value: k } },
  );
  m.uniforms.uLift.value = lift;
  return m;
}
function tentMat(u: Uniforms, lift: number, k = 1) {
  const m = mat(
    `attribute float aK; attribute float aT; uniform float uK;
void main(){
  setup();
  float ft = gT * 9.0 + aK * 1.3;
  vec3 p = position * uK;
  p.y = -aT * (1.0 + 0.8 * fract(aK * 0.37)) * uK;
  p.xz += vec2(sin(aT * 5.0 - ft), cos(aT * 4.0 - ft * 0.8)) * 0.14 * aT * uK;
  vK = aT; vN = vec3(0.0, 1.0, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(place(p + vec3(0.0, 0.05 * sin(gT * 4.5), 0.0)), 1.0);
}`,
    `${bayer}
void main(){
  if (1.0 - vK * 0.75 < bayer(gl_FragCoord.xy)) discard;
  vec3 col = vTint * 1.2 + 0.3;${OUT}
}`,
    u, { uK: { value: k } }, { side: THREE.DoubleSide },
  );
  m.uniforms.uLift.value = lift;
  return m;
}
/** the 4.3-head body stand-in (height 2.15 in template units): hair-coloured head under the face decal, a robe, a balloon on a string */
function bodyParts(u: Uniforms, lift: number, mini = false) {
  const V = `void main(){ setup(); vN = rotY(normal); vObj = position; gl_Position = projectionMatrix * viewMatrix * vec4(place(OFFSET), 1.0); }`;
  const head = mat(V.replace('OFFSET', mini ? 'vec3(position.x * 1.7, position.y * 1.6 + 1.5, position.z * 1.7)' : 'vec3(position.x * 0.92, position.y * 0.95 + 1.9, position.z * 0.92)'),
    `void main(){
  vec3 hair = vTint * 0.45 + 0.05;
  vec3 col = mix(vec3(0.93, 0.72, 0.58), hair, smoothstep(-0.1, 0.2, vObj.y + (vObj.z < 0.0 ? 0.5 : 0.0))) * shade(vN);${OUT}
}`, u);
  const robe = mat(V.replace('OFFSET', mini ? 'position * vec3(1.15, 0.6, 1.15) + vec3(0.0, 0.3, 0.0)' : 'position + vec3(0.0, 0.5, 0.0)'),
    `void main(){
  vec3 col = mix(vec3(0.97, 0.93, 0.82), vTint * 0.8 + 0.1, 0.4) * shade(vN);
  col = mix(col, vec3(0.85, 0.65, 0.25), smoothstep(0.03, 0.0, abs(vObj.y - 0.08)) * 0.9);${OUT}
}`, u);
  const balloon = mat(`void main(){
  setup();
  float sway = sin(uT * 1.6 + iA.z * 20.0);
  vec3 p = position * vec3(1.0, 1.18, 1.0) * 0.73 + vec3(sway * 0.1, BALLY + 0.08 * sin(uT * 2.1 + iA.z * 9.0), 0.0);
  vN = rotY(normal); vObj = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(place(p), 1.0);
}`.replace('BALLY', mini ? '3.0' : '3.35'),
    `void main(){
  vec3 gold = vec3(0.95, 0.72, 0.22), cream = vec3(0.96, 0.92, 0.82);
  vec3 base = vVar < 1.5 ? gold : (vVar < 2.5 ? cream : mix(cream, vTint * 1.3 + 0.1, 0.7));
  vec3 col = base * shade(vN);${OUT}
}`, u);
  const string = mat(`void main(){
  setup();
  float sway = sin(uT * 1.6 + iA.z * 20.0);
  vec3 p = vec3(position.x + sway * 0.1 * position.y, position.y * 2.1 + SY, position.z);
  vN = vec3(0.0, 1.0, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(place(p), 1.0);
}`.replace('SY', mini ? '1.0' : '1.3'), `void main(){ vec3 col = vec3(0.4, 0.33, 0.25);${OUT} }`, u);
  for (const m of [head, robe, balloon, string]) m.uniforms.uLift.value = lift;
  return { head, robe, balloon, string };
}

// ---------------------------------------------------------------------------------------------- assemble a skin
export interface Built {
  group: THREE.Group;
  meshes: THREE.InstancedMesh[];
  tris: number;
  dispose: () => void;
}
const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
  const mesh = new THREE.InstancedMesh(g, m, n);
  mesh.frustumCulled = false; // positions come from the shader, the bounding sphere would be the template's
  return mesh;
};
const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

export function buildInstanced(skin: Skin, c: Crowd, a: Atlas, u: Uniforms, o: { ink?: boolean; trans?: boolean; acc?: Acc } = {}): Built {
  const group = new THREE.Group();
  const meshes: THREE.InstancedMesh[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  let tris = 0;
  const add = (g: THREE.BufferGeometry, m: THREE.Material, order = 0) => {
    attach(g, c);
    const mesh = inst(g, m, c.n);
    mesh.renderOrder = order;
    group.add(mesh);
    meshes.push(mesh);
    geos.push(g);
    mats.push(m);
    tris += triCount(g) * c.n;
  };
  const lift = skin === 'limbs' ? 1.75 : skin === 'jelly' ? 1.6 : skin === 'body' || skin === 'mini' ? 0 : 1;
  const trans = (m: THREE.ShaderMaterial) => {
    if (o.trans) {
      m.transparent = true;
      m.depthWrite = false;
      m.uniforms.uAlpha.value = 0.75;
    }
    return m;
  };
  if (skin === 'body' || skin === 'mini') {
    const mini = skin === 'mini';
    const acc = o.acc ?? 'balloon';
    const ride = acc === 'jelly';
    const bl = ride ? 1.55 : 0;
    const p = bodyParts(u, bl, mini);
    if (ride) {
      add(bellGeo(), trans(bellMat(u, 1.1, 0.5)));
      add(tentacleGeo(), tentMat(u, 1.1, 0.5));
    }
    add(miniHeadGeo(), p.head);
    add(miniBodyGeo(), p.robe);
    if (acc === 'balloon') {
      add(balloonGeo(), trans(p.balloon));
      add(stringGeo(), p.string);
    }
    if (acc === 'wings') add(wingGeo(), wingMat(u, bl, new THREE.Vector3(0, mini ? 1.0 : 1.35, -0.14), 0.55));
    add(earGeo(), earMat(u, bl, mini ? 1.82 : 2.02, mini ? 0.6 : 0.34));
    add(limbGeo(), limbMat(u, bl, mini ? new THREE.Vector3(0.32, 0.95, 0) : new THREE.Vector3(0.26, 1.5, 0), mini ? new THREE.Vector3(0.14, 0.38, 0) : new THREE.Vector3(0.1, 0.5, 0), mini ? new THREE.Vector2(0.4, 0.38) : new THREE.Vector2(0.5, 0.5)));
    add(faceGeo(), faceMat(u, a, bl, mini ? 0.95 : 0.62, mini ? 1.5 : 1.9, mini ? 0.55 : 0.32, true));
  } else if (skin === 'jelly') {
    add(bellGeo(), trans(bellMat(u, lift)));
    add(tentacleGeo(), tentMat(u, lift));
    add(earGeo(), earMat(u, lift, 0.8));
    add(faceGeo(), faceMat(u, a, lift, 0.8, 0.25, 0.9));
  } else {
    if (o.ink) add(ballGeo(), ballMat(u, a, lift, true), -1);
    add(ballGeo(), trans(ballMat(u, a, lift)));
    add(hoodGeo(), hoodMat(u, lift));
    add(earGeo(), earMat(u, lift, 1.35));
    add(faceGeo(), faceMat(u, a, lift, 1.15, -0.04, 1.06));
    if (skin === 'limbs') add(limbGeo(), limbMat(u, lift, new THREE.Vector3(0.95, -0.05, 0.05), new THREE.Vector3(0.4, -0.9, 0), new THREE.Vector2(0.9, 0.8)));
    if (skin === 'wings') add(wingGeo(), wingMat(u, lift));
  }
  return { group, meshes, tris, dispose: () => { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); } };
}

/** the 2D sprite crowd as one instanced billboard quad (the cheapest possible 2D): the same painting, the same recolour */
export function buildQuads(c: Crowd, a: Atlas, u: Uniforms): Built {
  const g = attach(new THREE.PlaneGeometry(1, 1), c);
  const m = mat(
    `void main(){
  setup();
  vec3 cc = place(vec3(0.0, 0.0, 0.0));
  vec4 mv = viewMatrix * vec4(cc, 1.0);
  mv.xy += position.xy * 2.2 * iA.w * vec2(1.0, 1.134);
  vUv = uv;
  gl_Position = projectionMatrix * mv;
}`,
    `uniform sampler2D uMap; uniform sampler2D uFaces;
void main(){
  vec4 c = texture2D(uMap, vUv);
  if (c.a < 0.5) discard;
  float lum = dot(c.rgb, vec3(0.3, 0.59, 0.11));
  float gold = smoothstep(0.02, 0.14, c.r - c.b);
  float hl = smoothstep(0.3, 0.7, lum);
  vec3 col = mix(vTint * (lum * 3.2 + 0.05), c.rgb, max(gold, hl));
  vec2 fu = (vUv - vec2(0.5, 0.42)) / vec2(0.28, 0.42) + 0.5;
  if (fu.x > 0.0 && fu.x < 1.0 && fu.y > 0.0 && fu.y < 1.0) {
    vec4 f = texture2D(uFaces, vec2(fu.x / 4.0, 1.0 - (vFace + 1.0) / 8.0 + fu.y / 8.0));
    col = mix(col, f.rgb, step(0.5, f.a));
  }${OUT}
}`,
    u, { uMap: { value: a.master }, uFaces: { value: a.faces } },
  );
  m.uniforms.uLift.value = 1;
  const mesh = inst(g, m, c.n);
  const group = new THREE.Group();
  group.add(mesh);
  return { group, meshes: [mesh], tris: 2 * c.n, dispose: () => { g.dispose(); m.dispose(); } };
}

// ---------------------------------------------------------------------------------------------- the things that break it
/** many separate meshes: one draw call each (and, with unique textures, one texture each) */
export function buildSeparate(c: Crowd, a: Atlas, unique: boolean, kind: 'draws' | 'uniq'): { group: THREE.Group; tris: number; update: (t: number) => void; dispose: () => void; note: string } {
  const group = new THREE.Group();
  const g = ballGeo();
  const shared = new THREE.MeshBasicMaterial({ map: a.master as THREE.Texture, alphaTest: 0.5 });
  const mats: THREE.Material[] = [shared];
  const texs: THREE.Texture[] = [];
  const t0 = performance.now();
  const meshes: THREE.Mesh[] = [];
  for (let i = 0; i < c.n; i++) {
    let m: THREE.Material = shared;
    if (unique) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const x = cv.getContext('2d')!;
      x.drawImage((a.master as THREE.Texture).image as CanvasImageSource, 0, 0, 256, 256);
      x.globalCompositeOperation = 'multiply';
      x.fillStyle = `rgb(${Math.round(c.iB[i * 4] * 255)},${Math.round(c.iB[i * 4 + 1] * 255)},${Math.round(c.iB[i * 4 + 2] * 255)})`;
      x.fillRect(0, 0, 256, 256);
      const tx = new THREE.CanvasTexture(cv);
      tx.colorSpace = THREE.SRGBColorSpace;
      texs.push(tx);
      m = new THREE.MeshBasicMaterial({ map: tx });
      mats.push(m);
    }
    const mesh = new THREE.Mesh(g, m);
    mesh.scale.setScalar(c.iA[i * 4 + 3]);
    group.add(mesh);
    meshes.push(mesh);
  }
  const note = `${kind}: built ${c.n} meshes${unique ? ` + ${c.n} unique 256px textures` : ''} in ${Math.round(performance.now() - t0)} ms`;
  const update = (t: number) => {
    for (let i = 0; i < c.n; i++) {
      const ph = t * c.iD[i * 4] + c.iA[i * 4 + 2] * 6.2831853;
      const R = c.iA[i * 4 + 3] * 0.9;
      const s = c.iA[i * 4 + 3];
      meshes[i].position.set(c.iA[i * 4] + R * Math.cos(ph), s + Math.abs(Math.sin(ph * 7)) * 0.1 * s, c.iA[i * 4 + 1] + R * Math.sin(ph));
    }
  };
  return { group, tris: (g.index ? g.index.count : 0) / 3 * c.n, update, dispose: () => { g.dispose(); mats.forEach((m) => m.dispose()); texs.forEach((x) => x.dispose()); }, note };
}

/** one SkinnedMesh per member (the usual way to animate limbs): 5 bones each, bones moved on the CPU every frame */
export function buildSkinned(c: Crowd, a: Atlas) {
  const group = new THREE.Group();
  const parts: THREE.BufferGeometry[] = [ballGeo()];
  const roots = [[-0.95, -0.05, 0], [0.95, -0.05, 0], [-0.4, -0.9, 0], [0.4, -0.9, 0]];
  for (let k = 0; k < 4; k++) {
    const arm = k < 2;
    const lenK = arm ? 0.9 : 0.8;
    parts.push(new THREE.CylinderGeometry(0.12, 0.1, lenK, 8, 3).translate(roots[k][0], roots[k][1] - lenK / 2, roots[k][2]));
  }
  const geo = mergeGeometries(parts, false)!;
  const nv = geo.attributes.position.count;
  const si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
  let o = 0;
  parts.forEach((p, k) => {
    const cnt = p.attributes.position.count;
    for (let v = 0; v < cnt; v++) { si[(o + v) * 4] = k; sw[(o + v) * 4] = 1; }
    o += cnt;
  });
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  const mt = new THREE.MeshBasicMaterial({ map: a.master as THREE.Texture, alphaTest: 0.5 });
  const items: { mesh: THREE.SkinnedMesh; bones: THREE.Bone[] }[] = [];
  for (let i = 0; i < c.n; i++) {
    const bones = [new THREE.Bone(), ...roots.map((r) => { const b = new THREE.Bone(); b.position.set(r[0], r[1], r[2]); return b; })];
    bones.slice(1).forEach((b) => bones[0].add(b));
    const mesh = new THREE.SkinnedMesh(geo, mt);
    mesh.add(bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    mesh.scale.setScalar(c.iA[i * 4 + 3]);
    mesh.frustumCulled = false;
    group.add(mesh);
    items.push({ mesh, bones });
  }
  const update = (t: number) => {
    for (let i = 0; i < c.n; i++) {
      const ph = t * c.iD[i * 4] + c.iA[i * 4 + 2] * 6.2831853;
      const R = c.iA[i * 4 + 3] * 0.9, s = c.iA[i * 4 + 3];
      const { mesh, bones } = items[i];
      mesh.position.set(c.iA[i * 4] + R * Math.cos(ph), s * 1.75, c.iA[i * 4 + 1] + R * Math.sin(ph));
      mesh.rotation.y = Math.atan2(-Math.sin(ph), Math.cos(ph));
      const w = ph * 7;
      bones[1].rotation.x = Math.sin(w) * 0.6; bones[2].rotation.x = -Math.sin(w) * 0.6;
      bones[3].rotation.x = -Math.sin(w) * 0.75; bones[4].rotation.x = Math.sin(w) * 0.75;
    }
  };
  return { group, tris: (geo.index ? geo.index.count : nv) / 3 * c.n, update, dispose: () => { geo.dispose(); mt.dispose(); items.forEach((it) => it.mesh.skeleton.dispose()); } };
}

/** static instanced lit balls: baseline vs the same with a shadow map */
export function buildLit(c: Crowd, shadow: boolean) {
  const group = new THREE.Group();
  const g = ballGeo();
  const m = new THREE.MeshLambertMaterial({ color: '#c9d4ff' });
  const mesh = new THREE.InstancedMesh(g, m, c.n);
  const d = new THREE.Object3D();
  for (let i = 0; i < c.n; i++) {
    const s = c.iA[i * 4 + 3];
    d.position.set(c.iA[i * 4], s, c.iA[i * 4 + 1]);
    d.scale.setScalar(s);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
  }
  mesh.castShadow = shadow;
  group.add(mesh);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(c.hw * 2.6, c.hd * 2.6).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#efe6d4' }));
  ground.receiveShadow = shadow;
  group.add(ground);
  const sun = new THREE.DirectionalLight('#ffffff', 2.2);
  sun.position.set(4, 9, 5);
  sun.castShadow = shadow;
  if (shadow) {
    sun.shadow.mapSize.set(1024, 1024);
    const e = Math.max(c.hw, c.hd) * 1.3;
    Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 40 });
  }
  group.add(sun, new THREE.AmbientLight('#ffffff', 0.9));
  return { group, tris: triCount(g) * c.n + 2, dispose: () => { g.dispose(); m.dispose(); sun.shadow.map?.dispose(); } };
}

// ---------------------------------------------------------------------------------------------- the real (generated) bodies
export type RealKind = 'uranus' | 'jupiter' | 'body43';
/** per body: height in template units, where the head is (fraction of height, and its depth), the head picture's size, wing flap */
export const REAL: Record<RealKind, { url: string; h: number; headY: number; headZ: number; face: number; flap: number; recolour: 'robe' | 'none'; ears: number; earY: number }> = {
  uranus: { url: '/lab/mini3d/uranus-mini.glb', h: 2.6, headY: 0.4, headZ: 0.5, face: 1.05, flap: 0, recolour: 'none', ears: 0.5, earY: 0.46 },
  jupiter: { url: '/lab/mini3d/jupiter-mini.glb', h: 2.2, headY: 0.55, headZ: 0.5, face: 1.0, flap: 1, recolour: 'none', ears: 0.5, earY: 0.66 },
  body43: { url: '/lab/mini3d/body43.glb', h: 2.15, headY: 0.69, headZ: 0.38, face: 0.8, flap: 0, recolour: 'robe', ears: 0.34, earY: 0.82 },
};
export interface RealBody { geo: THREE.BufferGeometry; map: THREE.Texture; tris: number }
const realCache = new Map<string, Promise<RealBody>>();
/** one mesh from the GLB (node transforms baked), feet on y = 0, centred in x/z, scaled to the template height */
export function loadReal(kind: RealKind): Promise<RealBody> {
  const cfg = REAL[kind];
  if (!realCache.has(kind)) {
    realCache.set(kind, new Promise((res, rej) => {
      const l = new GLTFLoader();
      l.setMeshoptDecoder(MeshoptDecoder as never);
      l.load(cfg.url, (g) => {
        g.scene.updateMatrixWorld(true);
        let geo: THREE.BufferGeometry | null = null;
        let map: THREE.Texture | null = null;
        g.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || geo) return;
          // quantised (normalised int) attributes: widen to float before baking the node transform
          const src = m.geometry;
          const fg = new THREE.BufferGeometry();
          for (const k of ['position', 'normal', 'uv']) {
            const at = src.getAttribute(k) as THREE.BufferAttribute;
            const n = at.itemSize;
            const arr = new Float32Array(at.count * n);
            for (let i = 0; i < at.count; i++) for (let j = 0; j < n; j++) arr[i * n + j] = [at.getX(i), at.getY(i), at.getZ?.(i), at.getW?.(i)][j] as number;
            fg.setAttribute(k, new THREE.BufferAttribute(arr, n));
          }
          fg.setIndex(src.index);
          geo = fg;
          geo.applyMatrix4(m.matrixWorld);
          map = (m.material as THREE.MeshStandardMaterial).map;
        });
        if (!geo || !map) return rej(new Error('no mesh'));
        const g2 = geo as THREE.BufferGeometry;
        g2.computeBoundingBox();
        const b = g2.boundingBox!;
        const sc = cfg.h / (b.max.y - b.min.y);
        g2.translate(-(b.max.x + b.min.x) / 2, -b.min.y, -(b.max.z + b.min.z) / 2);
        g2.scale(sc, sc, sc);
        for (const k of Object.keys(g2.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g2.deleteAttribute(k);
        const t = map as THREE.Texture;
        t.colorSpace = THREE.SRGBColorSpace;
        res({ geo: g2, map: t, tris: (g2.index ? g2.index.count : g2.attributes.position.count) / 3 });
      }, undefined, rej);
    }));
  }
  return realCache.get(kind)!;
}

/** the generated body as ONE instanced mesh: tint recolours the red robe (B) or tints a little, wings flap in the shader (Jupiter), face and ears as for the others */
export function buildReal(kind: RealKind, body: RealBody, c: Crowd, a: Atlas, u: Uniforms): Built {
  const cfg = REAL[kind];
  const group = new THREE.Group();
  const meshes: THREE.InstancedMesh[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  let tris = 0;
  const add = (g: THREE.BufferGeometry, m: THREE.Material, count: number) => {
    attach(g, c);
    const mesh = inst(g, m, c.n);
    group.add(mesh); meshes.push(mesh); geos.push(g); mats.push(m);
    tris += count * c.n;
  };
  const geo = body.geo.clone();
  const bodyMat = mat(
    `uniform float uFlap; uniform float uHalf; uniform float uPy;
void main(){
  setup();
  vec3 p = position;
  if (uFlap > 0.5) {
    float w = smoothstep(uHalf * 0.5, uHalf, abs(p.x)) * step(p.z, 0.15);
    float ft = uT * 9.0 * (0.8 + 0.4 * fract(iA.z * 7.0)) + iA.z * 40.0;
    float ang = (sin(ft) * 0.55 + 0.15) * w * sign(p.x);
    vec2 q = vec2(p.x, p.y - uPy);
    p.x = q.x * cos(ang) - q.y * sin(ang);
    p.y = q.x * sin(ang) + q.y * cos(ang) + uPy;
    p.z -= abs(sin(ft)) * 0.1 * w;
  }
  vUv = uv; vN = rotY(normal); vObj = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(place(p), 1.0);
}`,
    `uniform sampler2D uMap; uniform float uRobe;
void main(){
  vec4 c = texture2D(uMap, vUv);
  vec3 col = c.rgb;
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  if (uRobe > 0.5) {
    float red = smoothstep(1.3, 1.8, col.r / (max(col.g, col.b) + 0.015)) * smoothstep(0.08, 0.16, lum);
    col = mix(col, vTint * (lum * 2.2 + 0.03), red * 0.9);
  } else {
    col = mix(col, col * (vTint * 0.8 + 0.4), 0.35);
  }
  col *= 0.8 + 0.2 * dot(normalize(vN), normalize(vec3(0.35, 0.8, 0.5)));${OUT}
}`,
    u, { uMap: { value: body.map }, uFlap: { value: cfg.flap }, uHalf: { value: cfg.h * 0.3 }, uPy: { value: cfg.h * 0.6 }, uRobe: { value: cfg.recolour === 'robe' ? 1 : 0 } },
  );
  bodyMat.uniforms.uLift.value = 0;
  add(geo, bodyMat, body.tris);
  add(earGeo(), earMat(u, 0, cfg.earY * cfg.h, cfg.ears), 100);
  add(faceGeo(), faceMat(u, a, 0, cfg.face, cfg.headY * cfg.h, cfg.headZ, true, 0.62), 2);
  return { group, meshes, tris, dispose: () => { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); } };
}

/** (C1) the 2D 4.3-head figure as ONE instanced camera-facing quad per member: the picture is chosen by view angle, nothing else moves */
export function buildBillboards(c: Crowd, a: Atlas, u: Uniforms): Built {
  const g = attach(new THREE.PlaneGeometry(0.8, 1), c);
  const m = mat(
    `void main(){
  setup();
  vec3 cc = place(vec3(0.0, 1.05, 0.0));
  vec4 mv = viewMatrix * vec4(cc, 1.0);
  mv.xy += position.xy * 2.15 * iA.w;
  vUv = uv;
  vec3 fw = rotY(vec3(0.0, 0.0, 1.0));
  vec2 cd = normalize(cameraPosition.xz - cc.xz);
  float cs = dot(fw.xz, cd);
  float vw = cs > 0.8 ? 0.0 : (cs > 0.3 ? 1.0 : (cs > -0.4 ? 2.0 : 3.0));
  vView = vw;
  vMir = (fw.x * cd.y - fw.z * cd.x) < 0.0 ? -1.0 : 1.0;
  gl_Position = projectionMatrix * mv;
}`,
    `uniform sampler2D uBodies;
void main(){
  float ux = (vView > 0.5 && vView < 2.5 && vMir < 0.0) ? 1.0 - vUv.x : vUv.x;
  vec4 c = texture2D(uBodies, vec2((vView + ux) / 4.0, 1.0 - (vFace + 1.0) / 8.0 + vUv.y / 8.0));
  if (c.a < 0.5) discard;
  vec3 col = c.rgb;${OUT}
}`,
    u, { uBodies: { value: a.bodies } },
  );
  m.uniforms.uLift.value = 0;
  const mesh = inst(g, m, c.n);
  const group = new THREE.Group();
  group.add(mesh);
  return { group, meshes: [mesh], tris: 2 * c.n, dispose: () => { g.dispose(); m.dispose(); } };
}

/**
 * (C2) cost model of the real 2D rig (lib/rig/gl.ts): per member ~6 parts, each a small mesh (7 x 7 vertices here, about
 * 300 per figure like the real one), skinned on the CPU every frame and uploaded, one draw call per part.
 */
export function buildRigLike(c: Crowd, a: Atlas) {
  const group = new THREE.Group();
  const PARTS = 6;
  const mt = new THREE.MeshBasicMaterial({ map: a.bodies, alphaTest: 0.5, side: THREE.DoubleSide });
  const items: { m: THREE.Mesh; base: Float32Array; ph: number }[] = [];
  let tris = 0;
  for (let i = 0; i < c.n; i++) {
    const row = Math.floor(c.iB[i * 4 + 3]);
    for (let k = 0; k < PARTS; k++) {
      const g = new THREE.PlaneGeometry(0.8, 1 / PARTS, 6, 6);
      // each part is a horizontal band of the member's front picture
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let v = 0; v < uv.count; v++) {
        const x = uv.getX(v), y = uv.getY(v);
        uv.setXY(v, x / 4, 1 - (row + 1) / 8 + ((k + y) / PARTS) / 8);
      }
      g.translate(0, (k + 0.5) / PARTS, 0);
      const mesh = new THREE.Mesh(g, mt);
      mesh.frustumCulled = false;
      const pos = g.attributes.position as THREE.BufferAttribute;
      pos.setUsage(THREE.DynamicDrawUsage);
      group.add(mesh);
      items.push({ m: mesh, base: (pos.array as Float32Array).slice(), ph: k });
      tris += triCount(g);
    }
  }
  const update = (t: number, cam: THREE.Camera) => {
    const q = new THREE.Quaternion();
    cam.getWorldQuaternion(q);
    for (let i = 0; i < c.n; i++) {
      const ph = t * c.iD[i * 4] + c.iA[i * 4 + 2] * 6.2831853;
      const R = c.iA[i * 4 + 3] * 0.9, s = c.iA[i * 4 + 3];
      const x = c.iA[i * 4] + R * Math.cos(ph), z = c.iA[i * 4 + 1] + R * Math.sin(ph);
      const hop = Math.abs(Math.sin(ph * 7)) * 0.1;
      for (let k = 0; k < PARTS; k++) {
        const { m, base } = items[i * PARTS + k];
        m.position.set(x, hop * s, z);
        m.quaternion.copy(q);
        m.scale.setScalar(2.15 * s);
        const pos = m.geometry.attributes.position as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        const sw = Math.sin(ph * 7 + k) * 0.03 * (k + 1);
        for (let v = 0; v < arr.length; v += 3) {
          arr[v] = base[v] + sw * (base[v + 1] + 0.2);
          arr[v + 1] = base[v + 1];
          arr[v + 2] = 0;
        }
        pos.needsUpdate = true;
      }
    }
  };
  return { group, tris, update, dispose: () => { items.forEach((it) => it.m.geometry.dispose()); mt.dispose(); } };
}

// ---------------------------------------------------------------------------------------------- textures
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const NAMES = ['p1-fox', 'p2-bear', 'p3-rabbit', 'p4-bear', 'p5-cat', 'p6-hamster', 'p7-fox', 'p8-cat'];
const VIEWS = ['front', 'q3', 'side', 'back'];

/** the painted master, the members' hood-down heads (8 members x 4 views, 96 x 144 cells) and the hooded whole bodies (128 x 160 cells; only p1, p2, p8 have one painted so far, so the 8 rows reuse those 3) */
export async function loadAtlas(): Promise<Atlas> {
  const master = await loadImg('/kororin/hood/master.webp');
  const mk = (w: number, h: number) => { const cv = document.createElement('canvas'); cv.width = w * 4; cv.height = h * 8; return cv; };
  const fc = mk(96, 144), bc = mk(128, 160);
  const fx = fc.getContext('2d')!, bx = bc.getContext('2d')!;
  const jobs: Promise<void>[] = [];
  NAMES.forEach((n, r) => {
    const [pid, ear] = n.split('-');
    VIEWS.forEach((v, k) => {
      jobs.push(loadImg(`/rig/member-43d/faces/${pid}-head-${ear}-${v}.webp`).then((im) => {
        const cw = 96, ch = 144, s = Math.min(cw / im.width, ch / im.height);
        fx.drawImage(im, k * cw + (cw - im.width * s) / 2, r * ch + ch - im.height * s, im.width * s, im.height * s);
      }));
      jobs.push(loadImg(`/rig/member-43d/faces/${['p1', 'p2', 'p8'][r % 3]}-${v}-hood.webp`).then((im) => {
        const cw = 128, ch = 160, s = Math.min(cw / im.width, ch / im.height);
        bx.drawImage(im, k * cw + (cw - im.width * s) / 2, r * ch + ch - im.height * s, im.width * s, im.height * s);
      }));
    });
  });
  await Promise.all(jobs);
  const mt = new THREE.Texture(master);
  mt.colorSpace = THREE.SRGBColorSpace;
  mt.needsUpdate = true;
  const tex = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { master: mt, faces: tex(fc), bodies: tex(bc) };
}
