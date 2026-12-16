/**
 * Painted 3D scenery props (client 2026-12-16, design/spec/3d-modeling-pipeline.md).
 * Models come from the pipeline (scripts/model3d) as small GLBs (meshopt, WebP colour map) listed in
 * public/models3d/<planet>/manifest.json. At runtime a prop is drawn with:
 *  - the baked painted colours, lit by 3 flat steps (MeshToonMaterial + a 3-pixel gradient), shadows tinted, never black
 *  - per-instance colour variation (instanceColor multiplies the painting a little: hue/value drift per copy)
 *  - an inked hull (back faces pushed out along the normal) as a second draw sharing the same geometry
 *  - a slow wobble (wind sway, strongest at the top of the prop) in both passes so the ink follows
 *  - fog in the scene's haze colour (built in), no glow, no bloom
 * Everything is loaded when a trip starts and disposed when it ends (disposeProp).
 */
import * as THREE from 'three';

export type PropEntry = {
  /** where the files are (set by the loader; default /models3d/<planet>) */
  dir?: string;
  name: string;
  /** missing = a cards-only prop (painted crossed cards, no mesh) */
  file?: string;
  tris: number;
  bytes?: number;
  /** model-space bounds after normalisation (height 1, centred on x/z, base at y=0): [w, h, d] */
  size: [number, number, number];
  /** suggested use */
  instancing?: { max: number; colorVariation: number; sway: number; far?: 'impostor' | 'none'; lod?: string };
  kind: string;
  /** far LOD: two crossed painted cards (WebP with alpha) used beyond switchDistance */
  impostor?: { cards: [string, string]; aspect: number; trisFor2Cards: number; switchDistance: number; hang?: boolean };
};
export type Manifest = { planet: string; models: PropEntry[] };

export const PROP_UNIFORMS = { uTime: { value: 0 } };

let ramp: THREE.DataTexture | null = null;
/** 3 value steps (shadow / mid / light) as a nearest-filtered gradient */
export function gradient3(): THREE.DataTexture {
  if (ramp) return ramp;
  // gentle steps: the colours are already painted with their own light, the 3 steps only add a little roundness
  const d = new Uint8Array([188, 188, 188, 255, 225, 225, 225, 255, 255, 255, 255, 255]);
  ramp = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

/** sway: world-space-ish bend that grows with height (y in model units, 0 at the base) */
function swayChunk(amount: number, hang = false) {
  return /* glsl */ `
    float swH = ${hang ? 'max(-position.y, 0.0)' : 'max(position.y, 0.0)'};
    #ifdef USE_INSTANCING
      float swPh = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
    #else
      float swPh = 0.0;
    #endif
    transformed.x += sin(uTime * 1.1 + swPh) * swH * swH * ${amount.toFixed(3)};
    transformed.z += cos(uTime * 0.9 + swPh * 1.3) * swH * swH * ${(amount * 0.6).toFixed(3)};
  `;
}

export function paintMaterial(map: THREE.Texture | null, opts: { sway?: number; shade?: string; ink?: boolean; thickness?: number; inkColor?: string; fog?: boolean } = {}) {
  const sway = opts.sway ?? 0;
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshToonMaterial({ map, gradientMap: gradient3(), side: THREE.FrontSide, fog: opts.fog ?? true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = PROP_UNIFORMS.uTime;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (sway ? swayChunk(sway) : ''));
  };
  m.customProgramCacheKey = () => `prop-${sway}`;
  if (opts.shade) m.emissive = new THREE.Color(opts.shade).multiplyScalar(0.0);
  return m;
}

/** a painted card (WebP with alpha): cut-out, fogged, and it sways like the 3D props (hang: pinned at the top, like a vine) */
export function cardMaterial(map: THREE.Texture, opts: { sway?: number; hang?: boolean } = {}) {
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide });
  const sway = opts.sway ?? 0;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = PROP_UNIFORMS.uTime;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (sway ? swayChunk(sway, opts.hang) : ''));
  };
  m.customProgramCacheKey = () => `card-${sway}-${opts.hang ? 1 : 0}`;
  return m;
}

export function inkMaterial(opts: { sway?: number; thickness?: number; color?: string; fog?: boolean } = {}) {
  const sway = opts.sway ?? 0;
  const t = opts.thickness ?? 0.012;
  const m = new THREE.MeshBasicMaterial({ color: opts.color ?? '#3b2230', side: THREE.BackSide, fog: opts.fog ?? true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = PROP_UNIFORMS.uTime;
    s.vertexShader =
      'uniform float uTime;\nattribute vec3 sn;\n' +
      s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(sn) * ${t.toFixed(4)};\n` + (sway ? swayChunk(sway) : ''));
  };
  m.customProgramCacheKey = () => `ink-${sway}-${t}`;
  return m;
}

/** smooth normals for the ink hull: average over vertices that share a position (a split normal would tear the hull open) */
export function addSmoothNormals(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const key = (i: number) => `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
  const acc = new Map<string, THREE.Vector3>();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const v = acc.get(k) ?? new THREE.Vector3();
    v.x += nor.getX(i); v.y += nor.getY(i); v.z += nor.getZ(i);
    acc.set(k, v);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = acc.get(key(i))!.clone().normalize();
    out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z;
  }
  geo.setAttribute('sn', new THREE.BufferAttribute(out, 3));
}

/** first mesh of a loaded scene, geometry + map */
export function firstMesh(root: THREE.Object3D): THREE.Mesh | null {
  let found: THREE.Mesh | null = null;
  root.traverse((o) => {
    if (!found && (o as THREE.Mesh).isMesh) found = o as THREE.Mesh;
  });
  return found;
}

export function disposeProp(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const x of mats) {
      (x as THREE.MeshStandardMaterial).map?.dispose();
      x.dispose();
    }
  });
}

/** deterministic per-instance colour drift around white: value (+-v) and a warm/cool tilt */
export function instanceTint(i: number, variation: number): THREE.Color {
  const r = (n: number) => {
    const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const v = 1 - variation * 0.5 + (r(1) - 0.5) * variation;
  const tilt = (r(2) - 0.5) * variation * 0.8;
  return new THREE.Color(v * (1 + tilt), v, v * (1 - tilt));
}
