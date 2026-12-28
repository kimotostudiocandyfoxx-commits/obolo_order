// Human 3D spike: the recolour of the ONE human base model (PROFILE-HUMAN-3D.md section 3). ShaderMaterial, one draw.
// Robe / trim / boot cuff = the animals' gradient map (regionTarget of lib/animal3d/animalMaterial.ts, same maths as lib/profile/recolourAnimal.ts) around the region's own mean on the 3D albedo.
// Skin, skin line, blush and mouth ink = a GLSL port of the 2D human skin mapper (scripts/profile/hparts-skin.mjs makeSkinMapper().apply, SK_TUNE), so the 12 tones are the same maths as the 2D parts maker.
// Textures: albedo 1024 + maskA (robe, trim, boot) + maskB (skin, line, blush) + maskC (mouth), opaque RGB (scripts/profileart/h3d-masks.mjs). Raw sRGB bytes, NoColorSpace, no colour-space chunk (byte-comparable with the CPU maths).
import * as THREE from 'three';
import { HS_EDGE_GLSL, onHs, hsVec, outlinePx } from './styleMatch';
import { SK, blushOf, lineInkOf, mouthOf, type Lch } from './palette';

export const HUMAN_REGIONS = ['robe', 'trim', 'boot', 'skin', 'line', 'blush', 'mouth'] as const;
const TUNE = { outlineLo: 0.42, outlineHi: 0.28, chromaMax: 1.8, hueFollow: 0.3, hueClamp: 60, rollTop: 0.985 } as const;
export const NECK_Y = 0.714; // model height below which skin is "neck / hands" (the 2D mapper's y > 535 of the 1024x1536 art)

const f = (n: number) => n.toFixed(4);
const FRAG = /* glsl */ `
precision highp float;
${HS_EDGE_GLSL}
uniform vec4 uHS;
uniform sampler2D uMap, uMaskA, uMaskB, uMaskC;
uniform vec3 uSrc[3];   // robe, trim, boot: region means on the albedo
uniform vec3 uTint[3];
uniform vec3 uSkin;     // tone L, C, h
uniform vec3 uSkinRef;  // the albedo's own skin mean (refL, refC, refH)
uniform vec3 uInk, uMouth;
uniform vec3 uBlush;    // blush hue, chroma, lightness drop
uniform float uBlushK;  // 1 = the base blush is on (none / soft look), 0 = off (normal / bold look: swirl cheeks instead)
uniform float uShade;
uniform vec3 uLightDir;
varying vec2 vUv;
varying vec3 vN;
varying float vY;
varying vec3 vP;
varying vec3 vNv;
varying vec3 vV;
uniform vec4 uFelt; // x felt amount, y rim, z soft shading, w cheek puff blush
uniform vec3 uRimCol;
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
  float d = L - ref.x; float R = max(0.05, ${f(TUNE.rollTop)} - t.x);
  float Ln = d >= 0.0 ? t.x + R * (1.0 - exp(-d / R)) : t.x + d;
  float ratio = ref.y > 1e-6 ? C / ref.y : 1.0;
  float Cn = t.y * min(${f(TUNE.chromaMax)}, ratio);
  float dh = hDeg - ref.z; dh = mod(dh + 540.0, 360.0) - 180.0; dh = clamp(dh, -${f(TUNE.hueClamp)}, ${f(TUNE.hueClamp)});
  float hn = t.z + ${f(TUNE.hueFollow)} * dh;
  float Lc = clamp(Ln, 0.0, 1.0);
  vec2 ab = gamutAB(Lc, Cn, hn);
  return vec3(Lc, ab);
}
float sm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
// the 2D skin mapper for one texel; kind 0 skin, 1 skin line (same maths as skin), 2 blush, 3 mouth ink
vec3 skinTarget(float kind, vec3 lab) {
  float l = lab.x, C = length(lab.yz); float hs = mod(degrees(atan(lab.z, lab.y)) + 360.0, 360.0);
  float dh = clamp(mod(hs - uSkinRef.z + 540.0, 360.0) - 180.0, -${f(SK.hueClamp)}, ${f(SK.hueClamp)});
  float neck = 0.0; // round 7: the neck / jaw use the SAME mapping as the face (no colour step at the seam)
  float R = max(0.05, 0.985 - uSkin.x);
  float d = l - uSkinRef.x;
  // round 7: ONE uniform skin colour: baked soft shading / chin shadow of the albedo (small lum + chroma deviations from the reference skin) is flattened; drawn lines (eyes, brows, mouth) are far darker and stay
  float fk = 1.0 - 0.85 * (1.0 - sm(0.07, 0.15, -d)) * (kind > 2.5 ? 0.0 : 1.0); if (d > 0.0 && kind < 2.5) fk = 0.15;
  d *= fk;
  float Ls = d >= 0.0 ? uSkin.x + R * (1.0 - exp(-d / R)) : uSkin.x + d * (neck > 0.5 ? ${f(SK.shade * 0.6)} : ${f(SK.shade)});
  float Cs = uSkin.y * mix(1.0, clamp(C / uSkinRef.y, ${f(SK.chromaLo)}, ${f(SK.chromaHi)}), fk);
  float hn = uSkin.z + ${f(SK.hueK)} * dh, Lb = Ls;
  if (kind > 1.5 && kind < 2.5) {
    float wb = sm(-4.0, -${f(SK.hueClamp)}, dh) * sm(0.034, 0.05, C) * uBlushK;
    Cs += (uBlush.y * clamp(C / 0.06, 0.75, 1.2) - Cs) * wb; hn += (uBlush.x - hn) * wb; Lb -= uBlush.z * wb;
  }
  float Lo, Co, ho;
  if (kind > 2.5) {
    float al = sm(${f(SK.mouthHi)}, ${f(SK.mouthLo)}, l);
    Lo = uSkin.x + (uMouth.x - uSkin.x) * al; Co = uSkin.y + (uMouth.y - uSkin.y) * al; ho = uSkin.z + (uMouth.z - uSkin.z) * al;
  } else {
    float al = sm(neck > 0.5 ? ${f(SK.aHi - 0.12)} : ${f(SK.aHi)}, ${f(SK.aLo)}, l);
    Lo = Lb + (uInk.x - Lb) * al; Co = Cs + (uInk.y - Cs) * al; ho = hn + (mod(uInk.z - hn + 540.0, 360.0) - 180.0) * al;
  }
  Lo = clamp(Lo, 0.0, 1.0);
  vec2 ab = gamutAB(Lo, Co, ho);
  return vec3(Lo, ab);
}
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  vec3 A = texture2D(uMaskA, vUv).rgb, B = texture2D(uMaskB, vUv).rgb, Cm = texture2D(uMaskC, vUv).rgb;
  float tot = A.r + A.g + A.b + B.r + B.g + B.b + Cm.r;
  if (tot >= 0.004) {
    vec3 lab = rgb2lab(c); float L = lab.x;
    vec3 dl = vec3(0.0); float wsum = 0.0;
    float wc[3]; wc[0] = A.r; wc[1] = A.g; wc[2] = A.b;
    for (int k = 0; k < 3; k++) {
      float wk0 = wc[k]; if (wk0 < 0.004) continue;
      vec3 ref = uSrc[k];
      float wk = wk0 * smoothstep(ref.x - ${f(TUNE.outlineLo)}, ref.x - ${f(TUNE.outlineHi)}, L);
      if (wk <= 0.0) continue;
      dl += wk * (regionTarget(L, lab.y, lab.z, ref, uTint[k]) - lab); wsum += wk;
    }
    float ws[4]; ws[0] = B.r; ws[1] = B.g; ws[2] = B.b; ws[3] = Cm.r;
    for (int k = 0; k < 4; k++) {
      float wk = ws[k]; if (wk < 0.004) continue;
      dl += wk * (skinTarget(float(k), lab) - lab); wsum += wk;
    }
    if (wsum > 0.0) { float norm = wsum > 1.0 ? 1.0 / wsum : 1.0; vec3 o = lab + dl * norm; c = toSrgb(lab2lin(o.x, o.y, o.z)); }
  }
  // ---- cute pass (round 6): felt / peach-fuzz micro texture, rosy soft shading, cheek puff blush and a warm fuzz rim on the skin; the robe gets a lighter version of the rim + felt
  float skinZ = clamp(B.r + B.b, 0.0, 1.0), robeZ = clamp(A.r + A.g + A.b, 0.0, 1.0), zone = max(skinZ, robeZ * 0.8);
  if (zone > 0.01) {
    vec3 nW = normalize(vN), nV = normalize(vNv); float ndv = clamp(dot(nV, normalize(-vV)), 0.0, 1.0);
    float px = max(fwidth(vP.x) + fwidth(vP.y) + fwidth(vP.z), 1e-5), fineFade = 1.0 - smoothstep(0.35, 0.9, px * 230.0), midFade = 1.0 - smoothstep(0.35, 0.9, px * 80.0);
    float n1 = vnoise(vP * 70.0), n2 = vnoise(vP * 210.0 + 7.3), n3 = vnoise(vP * vec3(30.0, 160.0, 30.0) + 3.1);
    float felt = (n1 - 0.5) * 0.026 * midFade + (n2 - 0.5) * 0.050 * fineFade + (n3 - 0.5) * 0.026 * fineFade + 0.008;
    c *= 1.0 + felt * uFelt.x * zone * (skinZ > 0.3 ? 1.0 : 0.6);
    float lit = 0.5 + 0.5 * dot(nW, uLightDir), under = smoothstep(0.05, -0.8, nW.y);
    vec3 shadowTint = vec3(0.91, 0.80, 0.84);
    // round 7: skin = ONE colour: no shadow tint, no darker band under the chin, no two-tone face / forehead; only the robe keeps the soft wrapped shading
    float shK = uFelt.z * (1.0 - skinZ);
    c = mix(c * mix(vec3(1.0), shadowTint, shK), c * (1.0 + 0.04 * shK), smoothstep(0.25, 0.85, lit)) * (1.0 - 0.14 * under * shK);
    vec3 cp = vec3(abs(vP.x), vP.y, vP.z) - vec3(0.118, 0.774, 0.125); cp /= vec3(0.075, 0.055, 0.10);
    float pf = exp(-dot(cp, cp) * 1.6) * uFelt.w * skinZ; c = mix(c, c * vec3(1.03, 0.9, 0.94) + vec3(0.015, 0.0, 0.005), pf);
    float rim = pow(1.0 - ndv, 2.3);
    c = mix(c, mix(c, uRimCol, 0.5) * 1.04, clamp(rim * uFelt.y * zone * (1.0 - 0.8 * skinZ), 0.0, 0.75));
  }
  if (uHS.y > 0.5) { float ndv2 = clamp(dot(normalize(vNv), normalize(-vV)), 0.0, 1.0); c = mix(c, hsLine(c), hsEdge(ndv2) * 0.8); } // round 9 T2: the shared thin warm-brown edge line
  float sh = mix(1.0, 0.66 + 0.34 * (0.5 * dot(normalize(vN), uLightDir) + 0.5), uShade);
  gl_FragColor = vec4(c * sh, 1.0);
}`;
const VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying float vY; varying vec3 vP; varying vec3 vNv; varying vec3 vV;
void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vNv = normalize(normalMatrix * normal); vY = position.y; vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = mv.xyz; gl_Position = projectionMatrix * mv; }`;

export type HumanStats = Record<string, Lch>;
export type HumanMaterial = THREE.ShaderMaterial & { setSkin(s: Lch, look?: 'soft' | 'normal' | 'bold' | null): void; setRobe(t: { robe: Lch; trim: Lch; boot: Lch }): void };
export function createHumanMaterial(o: { map: THREE.Texture; maskA: THREE.Texture; maskB: THREE.Texture; maskC: THREE.Texture; stats: HumanStats; shade?: number }): HumanMaterial {
  for (const t of [o.map, o.maskA, o.maskB, o.maskC]) { t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }
  const v3 = () => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const src = v3(), tint = v3();
  ['robe', 'trim', 'boot'].forEach((n, i) => { const s = o.stats[n]; if (s) src[i].set(s.L, s.C, s.h); });
  const sk = o.stats.skin;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.FrontSide,
    uniforms: { uHS: { value: new THREE.Vector4() }, uOutPx: { value: 2 }, uMap: { value: o.map }, uMaskA: { value: o.maskA }, uMaskB: { value: o.maskB }, uMaskC: { value: o.maskC }, uSrc: { value: src }, uTint: { value: tint }, uSkin: { value: new THREE.Vector3(0.8, 0.06, 60) }, uSkinRef: { value: new THREE.Vector3(sk?.L ?? 0.92, sk?.C ?? 0.046, sk?.h ?? 66) }, uInk: { value: new THREE.Vector3() }, uMouth: { value: new THREE.Vector3() }, uBlush: { value: new THREE.Vector3() }, uBlushK: { value: 1 }, uShade: { value: o.shade ?? 0 }, uFelt: { value: new THREE.Vector4(1.0, 0.55, 0.6, 0.45) }, uRimCol: { value: new THREE.Vector3(1.0, 0.92, 0.84) }, uLightDir: { value: new THREE.Vector3(0.3, 0.6, 0.75).normalize() } },
  }) as HumanMaterial;
  const off = onHs(() => { mat.uniforms.uHS.value.set(...hsVec()); mat.uniforms.uOutPx.value = outlinePx(); }); const disp = mat.dispose.bind(mat); mat.dispose = () => { off(); disp(); };
  mat.setSkin = (s, look = null) => { const u = mat.uniforms, ink = lineInkOf(s), m = mouthOf(s), b = blushOf(s, look === 'soft' ? 0.04 : 0); u.uBlushK.value = look === 'normal' || look === 'bold' ? 0 : 1; u.uSkin.value.set(s.L, s.C, s.h); u.uInk.value.set(ink.L, ink.C, ink.h); u.uMouth.value.set(m.L, m.C, m.h); u.uBlush.value.set(b.h, b.C, b.dL); };
  mat.setRobe = (t) => { [t.robe, t.trim, t.boot].forEach((x, i) => tint[i].set(x.L, x.C, x.h)); };
  mat.setSkin({ L: 0.8, C: 0.065, h: 58 });
  return mat;
}
