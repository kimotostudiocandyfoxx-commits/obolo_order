// Felt-like hair material (procedural shells), matched to the animal fur: soft 3-stop palette (shadow darker + warmer, never black), the body's fine felt grain, one thin soft warm outline (constant device px), soft wrapped light,
// a warm contact shadow where the hair meets the head (aEdge), faint clump grooves, a small accent tie colour. Output = raw sRGB bytes like animalMaterial.ts (renderer.outputColorSpace = Linear).
import * as THREE from 'three';
import type { AnimalFit } from './fit';
import type { HairTriple } from './palette';

const FELT_GLSL = /* glsl */ `
float hH3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hVn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hH3(i), hH3(i + vec3(1,0,0)), f.x), mix(hH3(i + vec3(0,1,0)), hH3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hH3(i + vec3(0,0,1)), hH3(i + vec3(1,0,1)), f.x), mix(hH3(i + vec3(0,1,1)), hH3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float hFelt(vec3 vP) { float px = max(fwidth(vP.x) + fwidth(vP.y) + fwidth(vP.z), 1e-5), fineFade = 1.0 - smoothstep(0.35, 0.9, px * 230.0), midFade = 1.0 - smoothstep(0.35, 0.9, px * 80.0);
  return (hVn(vP * 70.0) - 0.5) * 0.026 * midFade + (hVn(vP * 210.0 + 7.3) - 0.5) * 0.050 * fineFade + (hVn(vP * vec3(30.0, 160.0, 30.0) + 3.1) - 0.5) * 0.026 * fineFade + 0.008; }
`;
const VERT = /* glsl */ `
attribute float aEdge; attribute float aTie; varying vec2 vUv; varying float vEdge; varying float vTie; varying vec3 vP; varying vec3 vNv; varying vec3 vVP;
void main() { vUv = uv; vEdge = aEdge; vTie = aTie; vP = position; vNv = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vVP = mv.xyz; gl_Position = projectionMatrix * mv; }`;
const FRAG = /* glsl */ `
precision highp float;
${FELT_GLSL}
uniform vec3 uShade, uBase, uLight, uTie; uniform float uOutPx, uGroove, uGrain; uniform vec3 uHeadC, uHeadR; uniform vec4 uHole[2]; uniform float uClumps, uRing;
varying vec2 vUv; varying float vEdge; varying float vTie; varying vec3 vP; varying vec3 vNv; varying vec3 vVP;
float hsEdge(float ndv) { float d = 0.5 * ndv / max(fwidth(ndv), 1e-3); return 1.0 - smoothstep(uOutPx * 0.55, uOutPx * 1.25 + 0.6, d); }
vec3 hsLine(vec3 c) { return c * vec3(0.60, 0.47, 0.43) + vec3(0.045, 0.028, 0.022); }
void main() {
  // ear holes: the ears of the animal come out in FRONT of the hair (a clean round cut in head-normalised space; the rim of the shell thins to the skin there)
  vec3 q = (vP - uHeadC) / uHeadR; vec3 qd = normalize(q);
  for (int i = 0; i < 2; i++) { if (uHole[i].w > 1.0 && distance(qd, uHole[i].xyz) < uHole[i].w) discard; }
  vec3 n = normalize(vNv); bool front = gl_FrontFacing; if (!front) n = -n;
  vec3 L = normalize(vec3(-0.35, 0.65, 0.7)); float wrap = 0.5 + 0.5 * dot(n, L);
  vec3 c = mix(uShade, uBase, smoothstep(0.22, 0.72, wrap)); c = mix(c, uLight, smoothstep(0.72, 0.97, wrap) * 0.85);
  // soft crown ring highlight (felt / yarn volume cue): a lighter band round the dome, fading to the front and back centre line
  float elv = asin(clamp(qd.y, -1.0, 1.0)); float ringv = exp(-pow((elv - 0.95) / 0.30, 2.0)) * uRing * (0.45 + 0.55 * smoothstep(0.0, 1.0, wrap));
  c = mix(c, uLight, ringv * 1.0);
  c = mix(c, uTie, vTie);
  // soft lock banding (big yarn-like locks): gentle shade bands along the length of the part + a few thin darker lines
  float ph = vUv.x * uClumps + 0.5 * sin(vUv.y * 5.0 + vUv.x * 2.0); float band = 0.5 + 0.5 * sin(6.2832 * ph);
  c = mix(c, uShade, (1.0 - band) * uGroove * 0.55 * (1.0 - vTie) * smoothstep(0.05, 0.6, vEdge));
  float cl = abs(sin(3.14159 * ph)); c = mix(c, uShade, smoothstep(0.93, 1.0, cl) * uGroove * (1.0 - vTie) * smoothstep(0.1, 0.6, vEdge));
  // contact shadow / rim darkening where the hair meets the head
  float ao = smoothstep(0.0, 0.55, vEdge); c *= mix(vec3(0.80, 0.74, 0.72), vec3(1.0), ao);
  c *= 1.0 + hFelt(vP) * uGrain;
  if (!front) c *= vec3(0.82, 0.76, 0.74);
  float ndv = clamp(dot(n, normalize(-vVP)), 0.0, 1.0); c = mix(c, hsLine(c), hsEdge(ndv) * 0.85);
  float y = dot(c, vec3(0.299, 0.587, 0.114)); c += max(0.22 - y, 0.0) * vec3(1.0, 0.78, 0.62);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
export type HairMaterial = THREE.ShaderMaterial & { setColour(t: HairTriple): void };
export function createHairMaterial(fit: AnimalFit, o: { dpr?: number; clumps?: number; holes?: boolean; ring?: number } = {}): HairMaterial {
  const hole = (e?: { az: number; el: number; rad: number }) => { if (!e || o.holes === false) return new THREE.Vector4(0, 0, 0, 0); const a = (e.az * Math.PI) / 180, l = (e.el * Math.PI) / 180; return new THREE.Vector4(Math.cos(l) * Math.sin(a), Math.sin(l), Math.cos(l) * Math.cos(a), e.rad); };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    uniforms: { uShade: { value: new THREE.Vector3() }, uBase: { value: new THREE.Vector3() }, uLight: { value: new THREE.Vector3() }, uTie: { value: new THREE.Vector3() }, uOutPx: { value: 1.3 * (o.dpr ?? 2) }, uGroove: { value: 0.20 }, uGrain: { value: 1 }, uClumps: { value: o.clumps ?? 9 }, uRing: { value: o.ring ?? 0.85 },
      uHeadC: { value: new THREE.Vector3(...fit.c) }, uHeadR: { value: new THREE.Vector3(...fit.r) }, uHole: { value: [hole(fit.ears[0]), hole(fit.ears[1])] } },
  }) as HairMaterial;
  mat.extensions = { derivatives: true } as never;
  mat.setColour = (t) => { mat.uniforms.uShade.value.set(...t.shade); mat.uniforms.uBase.value.set(...t.base); mat.uniforms.uLight.value.set(...t.light); mat.uniforms.uTie.value.set(...t.tie); };
  return mat;
}
