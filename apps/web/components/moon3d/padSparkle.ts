import * as THREE from 'three';
import { rng } from './paint';

/**
 * The summon pad's idle sparkle (owner 12/21): 14-24 tiny irregular brush-dab specks (white, pale silver, a few pale gold), 2-5 px, that rise slowly and drift around / above the bowl and over its
 * rim, each twinkling (its size pulses, staggered). ONE instanced draw; everything moves in the vertex shader (no CPU per frame); hard-edged (discard, no blending, no glow).
 * Light mode: fewer. Reduced effects: static specks. The whole set shrinks away (not a fade) while the picker / the summon sequence plays and grows back after.
 */
export const SPARKLE_COUNT = 20, SPARKLE_COUNT_LIGHT = 6;
export const sparkleCount = (light: boolean) => (light ? SPARKLE_COUNT_LIGHT : SPARKLE_COUNT);
export type Spark = { a: number; r: number; ph: number; period: number; h: number; px: number; tw: number; tph: number; col: 0 | 1 | 2 };
/** the seeded layout (pure: the same seed gives the same sparkle) */
export function sparkLayout(n: number, rad: number, seed = 5): Spark[] {
  const q = rng(seed * 7919 + 13), out: Spark[] = [];
  for (let i = 0; i < n; i++) {
    const c = q();
    out.push({ a: q() * 6.2832, r: rad * (0.15 + 1.15 * Math.sqrt(q())), ph: (i + q() * 0.8) / n, period: 3.5 + q() * 3.5, h: 0.5 + q() * 0.9, px: 2 + q() * 3, tw: 1.6 + q() * 2.2, tph: q() * 6.28, col: c < 0.62 ? 0 : c < 0.88 ? 1 : 2 });
  }
  return out;
}
/** the sparkle's visibility target: only while the pad rests (the picker, the lid sequence and the chat hide it) */
export const sparkleWanted = (phase: string) => phase === 'closed';
export const sparkleStep = (k: number, want: boolean, dt: number) => (want ? Math.min(1, k + dt * 0.9) : Math.max(0, k - dt * 3.5));
export const COL: [number, number, number][] = [[1, 1, 1], [0.84, 0.88, 0.95], [1, 0.9, 0.7]];

const VERT = /* glsl */ `
attribute vec4 aS; // angle, radius, phase, period
attribute vec4 aT; // height, px, twinkle speed, twinkle phase
attribute vec4 aC; // colour, seed
uniform float uTime, uK, uWpp, uStatic, uBase;
varying vec3 vC; varying vec2 vUv; varying float vSeed;
void main() {
  float f = uStatic > 0.5 ? aS.z : fract(uTime / aS.w + aS.z);
  vec3 p = vec3(cos(aS.x) * aS.y, uBase + aT.x * f, sin(aS.x) * aS.y);
  if (uStatic < 0.5) p += vec3(sin(uTime * 0.4 + aS.z * 6.0) * 0.06, 0.0, cos(uTime * 0.35 + aS.z * 5.0) * 0.06);
  float tw = uStatic > 0.5 ? 0.8 : 0.5 + 0.5 * sin(uTime * aT.z + aT.w);
  float env = sqrt(max(0.0, sin(3.14159 * f)));
  float s = aT.y * 1.9 * uWpp * (0.45 + 0.55 * tw) * env * uK; // the dab fills ~0.6 of its quad, so x1.9 gives 2-5 CSS px specks
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  mv.xy += position.xy * s;
  gl_Position = projectionMatrix * mv;
  vC = aC.rgb; vUv = position.xy; vSeed = aC.a;
}`;
const FRAG = /* glsl */ `
varying vec3 vC; varying vec2 vUv; varying float vSeed;
void main() {
  float r = length(vUv), a = atan(vUv.y, vUv.x);
  float lim = 0.32 + 0.1 * sin(a * 3.0 + vSeed * 6.0) + 0.07 * sin(a * 5.0 + vSeed * 11.0); // an irregular dab, hard-edged
  if (r > lim) discard;
  gl_FragColor = vec4(vC, 1.0);
}`;

export function createPadSparkle(o: { group: THREE.Group; n: number; rad: number; base: number; reduced: boolean; seed?: number }) {
  const list = sparkLayout(o.n, o.rad, o.seed);
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index; g.setAttribute('position', quad.attributes.position);
  const S = new Float32Array(o.n * 4), T = new Float32Array(o.n * 4), C = new Float32Array(o.n * 4);
  list.forEach((s, i) => { S.set([s.a, s.r, s.ph, s.period], i * 4); T.set([s.h, s.px, s.tw, s.tph], i * 4); C.set([...COL[s.col], i / o.n], i * 4); });
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 4));
  g.setAttribute('aT', new THREE.InstancedBufferAttribute(T, 4));
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4));
  g.instanceCount = o.n;
  const u = { uTime: { value: 0 }, uK: { value: 0 }, uWpp: { value: 0.004 }, uStatic: { value: o.reduced ? 1 : 0 }, uBase: { value: o.base } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false;
  o.group.add(mesh);
  let k = 0, t = 0;
  return {
    /** wpp: world units per CSS pixel at the pad */
    update(dt: number, want: boolean, wpp: number) {
      k = sparkleStep(k, want, dt); t += dt;
      u.uTime.value = t; u.uK.value = k; u.uWpp.value = wpp;
      mesh.visible = k > 0.01;
    },
    k: () => k,
    mesh,
    dispose() { mesh.removeFromParent(); g.dispose(); mat.dispose(); quad.dispose(); },
  };
}
