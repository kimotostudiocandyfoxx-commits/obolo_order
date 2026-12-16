import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BEND } from '@/lib/trip3d/bend';

/**
 * The kororins of the Saturn trip (client 2026-12-16): ONE shared hooded night-sky ball (the painted master of
 * /kororin/hood, hood, ears, and the member's small painted face under the hood), drawn for every member at once with
 * InstancedMesh. What differs per member is per-instance data: colour, ear kind, face. What moves is also per-instance
 * and written from the CPU each frame (position, heading, lean, squash) because the trip's physics decides where they are.
 * The shapes are the lab's (components/lab/mini3d/miniParts.ts, `ball` skin) with the shared planet bend added, and no glow:
 * flat painted shading and a dark ink outline (an inverted hull).
 *
 * per instance  iA = (x, y, z, scale)   iB = (tint rgb linear, face row)   iC = ear (length, width, spread, roundness)
 *               iD = (yaw, lean, bank, squash)  — squash > 0 flattens and widens, < 0 stretches tall (slime)
 */
export const TINTS = ['#3f6fd0', '#d05f8a', '#3fb089', '#e0a13a', '#8a5fd0', '#d0603f', '#2fa6c8', '#9bb83a', '#c05fb8', '#5f6fa0', '#e07a5f', '#4fa070'];
/** ear kinds (length, width, spread, roundness) by member 1..8, like the sample members' own ears */
const EAR_KINDS: [number, number, number, number][] = [
  [0.62, 0.3, 0.42, 0], // fox
  [0.22, 0.26, 0.52, 1], // bear
  [1.1, 0.2, 0.3, 1], // rabbit
  [0.22, 0.26, 0.52, 1], // bear
  [0.42, 0.28, 0.46, 0], // cat
  [0.1, 0.13, 0.5, 1], // hamster
  [0.62, 0.3, 0.42, 0], // fox
  [0.42, 0.28, 0.46, 0], // cat
];
const FACE_FILES = ['p1-head-fox', 'p2-head-bear', 'p3-head-rabbit', 'p4-head-bear', 'p5-head-cat', 'p6-head-hamster', 'p7-head-fox', 'p8-head-cat'];

export type KororinAssets = { master: THREE.Texture; faces: THREE.Texture };

const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

/** the painted master and the 8 sample members' hood-down faces (front views, 96 x 144 cells, one column) */
export async function loadKororinAssets(): Promise<KororinAssets> {
  const master = await loadImg('/kororin/hood/master.webp');
  const cw = 96, ch = 144;
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch * 8;
  const g = cv.getContext('2d')!;
  await Promise.all(FACE_FILES.map((n, r) => loadImg(`/rig/member-43d/faces/${n}-front.webp`).then((im) => {
    const s = Math.min(cw / im.width, ch / im.height);
    g.drawImage(im, (cw - im.width * s) / 2, r * ch + ch - im.height * s, im.width * s, im.height * s);
  }).catch(() => undefined)));
  const mt = new THREE.Texture(master);
  mt.colorSpace = THREE.SRGBColorSpace;
  mt.needsUpdate = true;
  const ft = new THREE.CanvasTexture(cv);
  ft.colorSpace = THREE.SRGBColorSpace;
  return { master: mt, faces: ft };
}

const hoodGeo = () => new THREE.LatheGeometry([[0.66, 0.78], [0.64, 0.95], [0.52, 1.18], [0.36, 1.4], [0.18, 1.56], [0.0, 1.62]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
const earGeo = () => {
  const out: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const g = new THREE.ConeGeometry(0.5, 1, 8, 3).translate(0, 0.5, 0).toNonIndexed();
    g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(side), 1));
    out.push(g);
  }
  return mergeGeometries(out)!;
};

const HEAD = /* glsl */ `
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD;
uniform vec3 uBendC; uniform float uBendR;
varying vec3 vTint; varying vec3 vN; varying vec3 vObj; varying vec2 vUv; varying float vFace; varying float vDist;
vec4 bendWorld(vec4 wp) {
  vec2 rel = wp.xz - uBendC.xz;
  float d = length(rel);
  if (d > 1e-5) { float a = d / uBendR; float rr = uBendR + wp.y; wp.xz = uBendC.xz + rel * (rr * sin(a) / d); wp.y = rr * cos(a) - uBendR; }
  return wp;
}
vec3 rotYXZ(vec3 p) {
  float cp = cos(iD.y), sp = sin(iD.y);
  p = vec3(p.x, p.y * cp - p.z * sp, p.y * sp + p.z * cp);
  float cb = cos(iD.z), sb = sin(iD.z);
  p = vec3(p.x * cb - p.y * sb, p.x * sb + p.y * cb, p.z);
  float cy = cos(iD.x), sy = sin(iD.x);
  return vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
}
vec3 place(vec3 p) {
  float sq = iD.w;
  p.xz *= 1.0 + sq * 0.55;
  p.y = (p.y + 1.0) * (1.0 - sq * 0.7) - 1.0;
  return rotYXZ(p) * iA.w + iA.xyz;
}
vec4 toClip(vec3 wp) {
  vec4 mv = viewMatrix * bendWorld(vec4(wp, 1.0));
  vDist = -mv.z;
  return projectionMatrix * mv;
}
`;
const FS_HEAD = /* glsl */ `
uniform vec3 uFogC; uniform float uFogN; uniform float uFogF;
varying vec3 vTint; varying vec3 vN; varying vec3 vObj; varying vec2 vUv; varying float vFace; varying float vDist;
float shade(vec3 n) { float d = dot(normalize(n), normalize(vec3(0.35, 0.8, 0.5))); return 0.74 + 0.26 * (d > 0.15 ? 1.0 : 0.45 + d * 2.0); }
vec3 fogged(vec3 c) { return mix(c, uFogC, smoothstep(uFogN, uFogF, vDist)); }
`;
const OUT = /* glsl */ `
  gl_FragColor = vec4(fogged(col), 1.0);
  #include <colorspace_fragment>
`;

export type KororinInst = { x: number; y: number; z: number; scale: number; yaw: number; lean: number; bank: number; squash: number; tint: number; ear: number; face: number };

export type KororinCrowd = {
  group: THREE.Group;
  /** write one instance (render coordinates, y = the ball's centre height) */
  set: (i: number, d: KororinInst) => void;
  hide: (i: number) => void;
  commit: () => void;
  setFog: (color: THREE.Color, near: number, far: number) => void;
  dispose: () => void;
  n: number;
};

export function makeKororins(n: number, a: KororinAssets, hex = TINTS): KororinCrowd {
  const iA = new Float32Array(n * 4), iB = new Float32Array(n * 4), iC = new Float32Array(n * 4), iD = new Float32Array(n * 4);
  const attrs = [iA, iB, iC, iD].map((arr) => { const at = new THREE.InstancedBufferAttribute(arr, 4); at.setUsage(THREE.DynamicDrawUsage); return at; });
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.ShaderMaterial[] = [];
  const fog = { uFogC: { value: new THREE.Color('#e7cfe6') }, uFogN: { value: 90 }, uFogF: { value: 160 } };
  const common = { uBendC: BEND.center, uBendR: BEND.radius, ...fog };
  const add = (g: THREE.BufferGeometry, vs: string, fs: string, extra: Record<string, unknown> = {}, opts: THREE.ShaderMaterialParameters = {}, order = 0) => {
    attrs.forEach((at, k) => g.setAttribute(['iA', 'iB', 'iC', 'iD'][k], at));
    const m = new THREE.ShaderMaterial({ vertexShader: HEAD + vs, fragmentShader: FS_HEAD + fs, uniforms: { ...common, ...extra } as never, ...opts });
    const mesh = new THREE.InstancedMesh(g, m, n);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.count = n;
    group.add(mesh);
    geos.push(g);
    mats.push(m);
  };
  const ball = () => new THREE.SphereGeometry(1, 32, 22);
  // dark ink outline (inverted hull)
  add(ball(), `void main(){ gl_Position = toClip(place(position * 1.045)); }`, `void main(){ vec3 col = vec3(0.07, 0.06, 0.16);${OUT} }`, {}, { side: THREE.BackSide }, -1);
  add(
    ball(),
    `void main(){ vN = rotYXZ(normal); vObj = position; vTint = iB.rgb; gl_Position = toClip(place(position)); }`,
    `uniform sampler2D uMap;
void main(){
  vec2 uv = vec2(0.5 + vObj.x * 0.5, 1.0 - (286.5 - vObj.y * 225.5) / 512.0);
  vec4 c = texture2D(uMap, uv);
  float lum = dot(c.rgb, vec3(0.3, 0.59, 0.11));
  float gold = smoothstep(0.02, 0.14, c.r - c.b);
  float hl = smoothstep(0.3, 0.7, lum);
  vec3 sky = vTint * (lum * 3.2 + 0.05);
  vec3 col = mix(sky, c.rgb, max(gold, hl)) * shade(vN);${OUT}
}`,
    { uMap: { value: a.master } },
  );
  add(
    hoodGeo(),
    `void main(){ vN = rotYXZ(normal); vObj = position; vTint = iB.rgb; gl_Position = toClip(place(position)); }`,
    `void main(){ vec3 col = (vTint * 0.32 + vec3(0.03, 0.04, 0.09)) * shade(vN) * (0.8 + 0.4 * smoothstep(0.8, 1.6, vObj.y));${OUT} }`,
  );
  add(
    earGeo(),
    `attribute float aSide;
void main(){
  vec3 p = position;
  float r = mix(1.0 - p.y, sqrt(max(0.0, 1.0 - p.y * p.y)), iC.w);
  p.xz *= r * iC.y * 3.0; p.y *= iC.x * 1.3;
  float tilt = aSide * 0.28;
  p = vec3(p.x * cos(tilt) - p.y * sin(tilt), p.x * sin(tilt) + p.y * cos(tilt), p.z);
  p += vec3(aSide * iC.z * 0.62, 1.35, 0.0);
  vN = rotYXZ(normalize(vec3(position.x, 0.4, position.z))); vObj = position; vTint = iB.rgb;
  gl_Position = toClip(place(p));
}`,
    `void main(){ vec3 col = (vTint * 0.4 + vec3(0.06, 0.07, 0.12)) * shade(vN) + vec3(0.18, 0.1, 0.1) * smoothstep(0.1, 0.9, vObj.y) * 0.4;${OUT} }`,
  );
  // the face: a small painted decal that always faces the camera, under the hood
  add(
    new THREE.PlaneGeometry(0.62, 0.93),
    `void main(){
  vec3 c = place(vec3(0.0, -0.04, 0.0));
  vec4 mv = viewMatrix * bendWorld(vec4(c, 1.0));
  vec2 qp = position.xy; qp.y = (qp.y + 0.465) * 0.62 - 0.2;
  mv.xy += qp * 1.15 * iA.w;
  mv.z += 1.06 * iA.w;
  vUv = uv; vFace = iB.w; vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    `uniform sampler2D uFaces;
void main(){
  vec2 uv = vec2(vUv.x, 1.0 - (vFace + 1.0) / 8.0 + vUv.y * 0.62 / 8.0);
  vec4 c = texture2D(uFaces, uv);
  if (c.a < 0.5) discard;
  vec3 col = c.rgb;${OUT}
}`,
    { uFaces: { value: a.faces } },
    {},
    1,
  );
  const tint = hex.map((h) => new THREE.Color(h));
  const dirty = { v: false };
  const set: KororinCrowd['set'] = (i, d) => {
    const t = tint[d.tint % tint.length];
    const e = EAR_KINDS[d.ear % EAR_KINDS.length];
    iA.set([d.x, d.y, d.z, d.scale], i * 4);
    iB.set([t.r, t.g, t.b, d.face % 8], i * 4);
    iC.set(e, i * 4);
    iD.set([d.yaw, d.lean, d.bank, d.squash], i * 4);
    dirty.v = true;
  };
  return {
    group,
    n,
    set,
    hide: (i) => { iA[i * 4 + 3] = 0; dirty.v = true; },
    commit: () => { if (dirty.v) attrs.forEach((at) => (at.needsUpdate = true)); dirty.v = false; },
    setFog: (c, near, far) => { fog.uFogC.value.copy(c); fog.uFogN.value = near; fog.uFogF.value = far; },
    dispose: () => { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); a.master.dispose(); a.faces.dispose(); },
  };
}
