import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Generated gate-front models (Tripo, 3-view, GATE-ASSETS-PLAN.md): `public/temple/gate/<name>.glb`, ONE mesh + ONE <=1024 jpeg texture re-graded offline (scripts/profileart/gate-process.mjs), front on +z, base on y = 0,
 * plus a second low-poly mesh named `hull` (positions + smooth normals only) for the brown brush outline. Only used behind `?gate=gen`; bytes are fetched once and as early as possible, each world parses its own copy.
 */
export type GateGlb = { geo: THREE.BufferGeometry; map: THREE.Texture; hull: THREE.BufferGeometry | null };
const bytes = new Map<string, Promise<ArrayBuffer>>();
export const gateGlbUrl = (name: string, dir = 'gate') => `/temple/${dir}/${name}.glb`;
export function preloadGateGlb(name: string, dir = 'gate'): Promise<ArrayBuffer> {
  const url = gateGlbUrl(name, dir);
  let p = bytes.get(url);
  if (!p) { p = fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }); p.catch(() => bytes.delete(url)); bytes.set(url, p); }
  return p;
}
export async function loadGateGlb(name: string, dir = 'gate'): Promise<GateGlb> {
  const buf = await preloadGateGlb(name, dir);
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await new Promise<{ scene: THREE.Group }>((res, rej) => loader.parse(buf.slice(0), '', res as (g: unknown) => void, rej));
  let geo: THREE.BufferGeometry | null = null, map: THREE.Texture | null = null, hull: THREE.BufferGeometry | null = null;
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    if (o.name === 'hull' || (o.parent && o.parent.name === 'hull')) hull = m.geometry;
    else { geo = m.geometry; map = (m.material as THREE.MeshStandardMaterial).map ?? null; }
  });
  if (!geo || !map) throw new Error(`gate glb ${name}: no mesh/texture`);
  (map as THREE.Texture).anisotropy = 4;
  return { geo, map, hull };
}
/** start fetching at module evaluation unless `?gate=proc` is in the address (the gate front is the first scene) */
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('gate') !== 'proc') for (const n of ['arch', 'temple', 'tower', 'spire', 'cypress', 'tree', 'urn', 'house']) void preloadGateGlb(n).catch(() => undefined);
