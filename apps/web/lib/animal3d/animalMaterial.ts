// Phase C: member-colour recolour of the 3D default-profile animals, evaluated per texel in the fragment shader.
// Same maths as lib/profile/recolourAnimal.ts (regionTarget / recolourAnimalPixels), but the region id map is a UV-aligned mask atlas
// (three RGB-only textures of soft weights, no alpha channel, so iOS Safari's premultiplied PNG decode cannot zero them: A = robe, trim, boot; B = ear, forehead, cheek; C = blush, tail) baked by scripts/profileart/a3d-masks.mjs,
// the region source means (stats) are measured on the 3D albedo itself, and the tints are the palette (palettes.json + overrides) of the chosen colour.
// All colour maths runs on raw sRGB bytes (textures are sampled with NoColorSpace and the result is written without the colour-space chunk),
// so the shader can be checked against the CPU recolour byte for byte. Pure three.js: no React, no app state.
import * as THREE from 'three';
import { HEM } from '@/lib/profile/robePattern';

export type Tint = { L: number; C: number; h: number };
/** index = region id (0 = fixed, 1 robe, 2 trim, 3 boot, 4 ear, 5 forehead, 6 cheek, 7 blush, 8 tail) */
export const REGION_NAMES = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'] as const;
export const TUNE = { outlineLo: 0.42, outlineHi: 0.28, chromaMax: 1.8, hueFollow: 0.3, hueClamp: 60, rollTop: 0.985 } as const;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uMap, uMaskA, uMaskB, uMaskC;
uniform vec3 uSrc[9];
uniform vec3 uTint[9];
uniform float uOn[9];
uniform sampler2D uOvA, uOvB;
uniform float uOvAOn, uOvBOn;
uniform vec3 uOvTint;
uniform float uShade;
uniform vec3 uGrade;
uniform vec2 uOutline;
uniform vec3 uLightDir;
uniform vec3 uHem; uniform vec3 uHemY;
varying vec2 vUv;
varying vec3 vN;
varying float vY;
const float PI = 3.14159265358979;
vec3 toLin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
vec3 toSrgb(vec3 v) { v = clamp(v, 0.0, 1.0); return mix(v * 12.92, 1.055 * pow(v, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), v)); }
float cbrt(float x) { return x < 0.0 ? -pow(-x, 1.0 / 3.0) : pow(x, 1.0 / 3.0); }
vec3 rgb2lab(vec3 c) {
  vec3 q = toLin(c);
  float l = cbrt(0.4122214708 * q.r + 0.5363325363 * q.g + 0.0514459929 * q.b);
  float m = cbrt(0.2119034982 * q.r + 0.6806995451 * q.g + 0.1073969566 * q.b);
  float s = cbrt(0.0883024619 * q.r + 0.2817188376 * q.g + 0.6299787005 * q.b);
  return vec3(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
}
vec3 lab2lin(float L, float a, float b) {
  float l = L + 0.3963377774 * a + 0.2158037573 * b, m = L - 0.1055613458 * a - 0.0638541728 * b, s = L - 0.0894841775 * a - 1.291485548 * b;
  l = l * l * l; m = m * m * m; s = s * s * s;
  return vec3(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
}
bool inGamut(vec3 v) { return all(greaterThanEqual(v, vec3(-0.0005))) && all(lessThanEqual(v, vec3(1.0005))); }
vec2 gamutAB(float L, float C, float hDeg) {
  float cs = cos(hDeg * PI / 180.0), sn = sin(hDeg * PI / 180.0);
  if (inGamut(lab2lin(L, C * cs, C * sn))) return vec2(C * cs, C * sn);
  float lo = 0.0, hi = C;
  for (int i = 0; i < 9; i++) { float mid = (lo + hi) * 0.5; if (inGamut(lab2lin(L, mid * cs, mid * sn))) lo = mid; else hi = mid; }
  return vec2(lo * cs, lo * sn);
}
vec3 regionTarget(float L, float a, float b, vec3 ref, vec3 t) {
  float C = length(vec2(a, b)); float hDeg = mod(degrees(atan(b, a)) + 360.0, 360.0);
  float d = L - ref.x; float R = max(0.05, ${TUNE.rollTop.toFixed(3)} - t.x);
  float Ln = d >= 0.0 ? t.x + R * (1.0 - exp(-d / R)) : t.x + d;
  bool flatCloth = ref.y <= 1e-6; // source chroma 0 in the stats = neutral grey cloth (v3 bodies): the tint's own chroma / hue, no amplified noise of the grey
  float ratio = flatCloth ? 1.0 : C / ref.y;
  float Cn = t.y * min(${TUNE.chromaMax.toFixed(2)}, ratio);
  float dh = flatCloth ? 0.0 : hDeg - ref.z; dh = mod(dh + 540.0, 360.0) - 180.0; dh = clamp(dh, -${TUNE.hueClamp.toFixed(1)}, ${TUNE.hueClamp.toFixed(1)});
  float hn = t.z + ${TUNE.hueFollow.toFixed(2)} * dh;
  float Lc = clamp(Ln, 0.0, 1.0);
  vec2 ab = gamutAB(Lc, Cn, hn);
  return vec3(Lc, ab);
}
vec3 tintColour(vec3 t, float g) {
  float L = clamp(t.x + (g - 0.9) * 0.6, 0.3, 0.99);
  vec2 ab = gamutAB(L, t.y, t.z);
  return toSrgb(lab2lin(L, ab.x, ab.y));
}
void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  if (uGrade.x != 1.0 || uGrade.y != 1.0 || uGrade.z != 0.0) { vec3 g = rgb2lab(c); float gk = smoothstep(0.03, 0.08, length(g.yz)), gh = radians(uGrade.z) * gk; g.x *= mix(1.0, uGrade.x, gk); g.yz = mat2(cos(gh), sin(gh), -sin(gh), cos(gh)) * g.yz * mix(1.0, uGrade.y, gk); c = toSrgb(lab2lin(g.x, g.y, g.z)); } // v3: one lightness / chroma factor + hue turn (degrees) per animal (fur measured against the original); near-white and grey keep their lightness
  vec3 A = texture2D(uMaskA, vUv).rgb, B = texture2D(uMaskB, vUv).rgb, Cm = texture2D(uMaskC, vUv).rgb;
  float w[9]; w[0] = 0.0; w[1] = A.r; w[2] = A.g; w[3] = A.b; w[4] = B.r; w[5] = B.g; w[6] = B.b; w[7] = Cm.r; w[8] = Cm.g;
  float tot = 0.0; for (int k = 1; k < 9; k++) tot += w[k] * uOn[k];
  if (tot >= 0.004) {
    vec3 lab = rgb2lab(c); float L = lab.x;
    vec3 dl = vec3(0.0); float wsum = 0.0;
    for (int k = 1; k < 9; k++) {
      float wk0 = w[k] * uOn[k]; if (wk0 < 0.004) continue;
      vec3 ref = uSrc[k];
      float wk = wk0 * smoothstep(ref.x - uOutline.x, ref.x - uOutline.y, L);
      if (wk <= 0.0) continue;
      vec3 tk = uTint[k];
      if (k == 1 && uHemY.z > 0.5) tk = mix(uHem, tk, smoothstep(uHemY.x, uHemY.y, vY));
      vec3 n = regionTarget(L, lab.y, lab.z, ref, tk);
      dl += wk * (n - lab); wsum += wk;
    }
    if (wsum > 0.0) {
      float norm = wsum > 1.0 ? 1.0 / wsum : 1.0;
      vec3 o = lab + dl * norm;
      c = toSrgb(lab2lin(o.x, o.y, o.z));
    }
  }
  // overlays are opaque RGB PNGs too: A = colour on top of its own alpha (grey, R channel) in a texture twice as tall; B = shading in R, alpha in G
  float ovy = clamp(vUv.y, 0.0, 1.0) * 0.5; ovy = clamp(ovy, 0.0006, 0.4994);
  if (uOvAOn > 0.5) { vec3 oc = texture2D(uOvA, vec2(vUv.x, ovy)).rgb; float oa = texture2D(uOvA, vec2(vUv.x, 0.5 + ovy)).r; c = mix(c, oc, oa); }
  if (uOvBOn > 0.5) { vec2 ob = texture2D(uOvB, vUv).rg; c = mix(c, tintColour(uOvTint, ob.r), ob.g); }
  float sh = mix(1.0, 0.66 + 0.34 * (0.5 * dot(normalize(vN), uLightDir) + 0.5), uShade);
  gl_FragColor = vec4(c * sh, 1.0);
}`;
// Vertex stage. GPU skinning (three's bone texture) when the mesh is a SkinnedMesh (USE_SKINNING is defined by the renderer for those); a plain Mesh draws the bind pose exactly as before.
// Patch points other modules rely on (do not reword): the literal `vec4(position, 1.0)` (waza style morph: it runs on the REST position, before skinning) and `gl_Position =` (mouth decal: reads the rest position / normal).
const VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying float vY;
#include <skinning_pars_vertex>
void main() {
  vUv = uv; vY = position.y;
  vec3 objectNormal = normal;
  vec3 transformed = (vec4(position, 1.0)).xyz;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vN = normalize(mat3(modelMatrix) * objectNormal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
}`;

export type AnimalMaterialOpts = { map: THREE.Texture; maskA: THREE.Texture; maskB: THREE.Texture; maskC: THREE.Texture; stats: (Tint | null)[]; shade?: number; /** outline protection window (lightness below the region mean where the effect fades out; 2D default 0.42 / 0.28, darker 3D bakes use less) */ outline?: { lo: number; hi: number }; /** v3 bodies: lightness / chroma factor of the albedo (stats.json grade) */ grade?: { L: number; C: number; h?: number } };
/** ShaderMaterial: one draw; setTints(...) switches colour without a rebuild. stats = per-region source mean measured on THIS model's albedo (index = region id) */
export function createAnimalMaterial(o: AnimalMaterialOpts): THREE.ShaderMaterial & { setTints(t: (Tint | null)[]): void; setLook(l: LookTextures | null): void; setRobeHem(h: Tint | null): void } {
  for (const t of [o.map, o.maskA, o.maskB, o.maskC]) { t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }
  const v3 = (): THREE.Vector3[] => Array.from({ length: 9 }, () => new THREE.Vector3());
  const src = v3(), tint = v3(), on = new Array(9).fill(0);
  for (let k = 1; k < 9; k++) { const s = o.stats[k]; if (s) src[k].set(s.L, s.C, s.h); }
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uMap: { value: o.map }, uMaskA: { value: o.maskA }, uMaskB: { value: o.maskB }, uMaskC: { value: o.maskC }, uSrc: { value: src }, uTint: { value: tint }, uOn: { value: on }, uShade: { value: o.shade ?? 0 }, uGrade: { value: new THREE.Vector3(o.grade?.L ?? 1, o.grade?.C ?? 1, o.grade?.h ?? 0) }, uOutline: { value: new THREE.Vector2(o.outline?.lo ?? TUNE.outlineLo, o.outline?.hi ?? TUNE.outlineHi) }, uOvA: { value: o.maskA }, uOvB: { value: o.maskA }, uOvAOn: { value: 0 }, uOvBOn: { value: 0 }, uOvTint: { value: new THREE.Vector3() }, uLightDir: { value: new THREE.Vector3(0.35, 0.6, 0.72).normalize() }, uHem: { value: new THREE.Vector3() }, uHemY: { value: new THREE.Vector3(HEM.y0, HEM.y1, 0) } },
    side: THREE.FrontSide,
  }) as THREE.ShaderMaterial & { setTints(t: (Tint | null)[]): void; setLook(l: LookTextures | null): void; setRobeHem(h: Tint | null): void };
  mat.setTints = (t) => { for (let k = 1; k < 9; k++) { const x = t[k], s = o.stats[k]; if (x && s) { tint[k].set(x.L, x.C, x.h); on[k] = 1; } else on[k] = 0; } };
  mat.setRobeHem = (h) => { const u = mat.uniforms; u.uHemY.value.z = h ? 1 : 0; if (h) u.uHem.value.set(h.L, h.C, h.h); };
  mat.setLook = (l) => {
    const u = mat.uniforms;
    for (const t of [l?.ovA, l?.ovB]) if (t) { t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.premultiplyAlpha = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; }
    u.uOvAOn.value = l?.ovA ? 1 : 0; if (l?.ovA) u.uOvA.value = l.ovA;
    u.uOvBOn.value = l?.ovB && l.tint ? 1 : 0; if (l?.ovB) u.uOvB.value = l.ovB; if (l?.tint) u.uOvTint.value.set(l.tint.L, l.tint.C, l.tint.h);
  };
  return mat;
}
/** one look of one animal: the baked fixed-colour layer (A: fixes patch + lashes / brow / pink swirl / soft blush; opaque PNG, colour on top of alpha) and the member-tinted layer (B: R grey shading, G alpha, opaque PNG; tint = the palette tint resolved by the caller with looksOverlay.resolveTint) */
export type LookTextures = { ovA?: THREE.Texture | null; ovB?: THREE.Texture | null; tint?: Tint | null };
