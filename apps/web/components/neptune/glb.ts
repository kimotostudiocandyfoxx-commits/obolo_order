import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { NeptuneGenreId } from '@/lib/neptune/config';

/**
 * The Tripo models of the chosen Neptune buildings (public/neptune/*.glb, made from neptZ1 / neptZ2a..h by neptT1 / neptT2a..h): each is ONE textured SOLID mesh (about 3k triangles) drawn WITHOUT the bubble glass (Tripo cannot do
 * see-through glass): base, door, stairs, rails, lamps, flag and the furnishings inside. The pearly bubble skins are translucent spheres added in code (world.ts, `SHELLS`). `loadNeptuneGlb` returns the geometry + texture normalised for the
 * world: origin at the ground centre of the footprint, +z = the front (the door), size in world units. Materials are unlit (the painted look, like the painted ground). Also resolves null when the file is missing (the procedural stand-in stays).
 */
export type GlbKind = 'bubble' | `oshi-${'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h'}`;
/** the 8 oshi buildings in genre order: which sheet building stands for which game genre (owner 2027-01-02, design section 5b) */
export const OSHI_BUILDING: Record<NeptuneGenreId, { kind: GlbKind; name: string }> = {
  action: { kind: 'oshi-a', name: 'jellyfish house' }, puzzle: { kind: 'oshi-b', name: 'scallop shell' }, race: { kind: 'oshi-c', name: 'pearl clam' }, rhythm: { kind: 'oshi-d', name: 'carousel' },
  shooting: { kind: 'oshi-e', name: 'submarine' }, quiz: { kind: 'oshi-f', name: 'lighthouse' }, story: { kind: 'oshi-g', name: 'kelp treehouse' }, sim: { kind: 'oshi-h', name: 'snow-globe aquarium' },
};
/** target heights (world units) and the yaw that turns the model's front to +z; first guesses, measure on the stills (`?glbyaw=bubble:1.57,oshi-a:3.14` overrides for QA) */
const H = 5.2, Y = -Math.PI / 2;
export const GLB_SPEC: Record<GlbKind, { url: string; height: number; yaw: number }> = {
  bubble: { url: '/neptune/bubble.glb', height: 11, yaw: Y },
  'oshi-a': { url: '/neptune/oshi-a.glb', height: H, yaw: Y }, 'oshi-b': { url: '/neptune/oshi-b.glb', height: H, yaw: Y }, 'oshi-c': { url: '/neptune/oshi-c.glb', height: H, yaw: Y }, 'oshi-d': { url: '/neptune/oshi-d.glb', height: H, yaw: Y },
  'oshi-e': { url: '/neptune/oshi-e.glb', height: H, yaw: Y }, 'oshi-f': { url: '/neptune/oshi-f.glb', height: 6.5, yaw: Y }, 'oshi-g': { url: '/neptune/oshi-g.glb', height: 6.5, yaw: Y }, 'oshi-h': { url: '/neptune/oshi-h.glb', height: H, yaw: Y },
};
/** My Bubble shows the GLB (the whole tower: three bubble rooms, the spiral stair) from this growth stage up; below it the procedural bubble-by-bubble kit grows */
export const GLB_FROM = { bubble: 6 } as const;
export const glbOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('glb') !== '0';
export type NeptuneGlb = { geometry: THREE.BufferGeometry; map: THREE.Texture; size: THREE.Vector3; tris: number };
const cache = new Map<GlbKind, Promise<NeptuneGlb | null>>();
export function loadNeptuneGlb(kind: GlbKind): Promise<NeptuneGlb | null> {
  const hit = cache.get(kind); if (hit) return hit;
  const spec = { ...GLB_SPEC[kind] };
  if (typeof window !== 'undefined') { for (const part of (new URLSearchParams(window.location.search).get('glbyaw') ?? '').split(',')) { const [k, v] = part.split(':'); if (k === kind && Number.isFinite(Number(v))) spec.yaw = Number(v); } }
  const p = new Promise<NeptuneGlb | null>((resolve) => {
    new GLTFLoader().load(spec.url, (gltf) => {
      let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !mesh) mesh = m; });
      if (!mesh) { resolve(null); return; }
      const m = mesh as THREE.Mesh; const g = m.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(spec.yaw));
      g.computeBoundingBox(); const b = g.boundingBox!; const s = spec.height / (b.max.y - b.min.y);
      g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(s, s, s); g.computeBoundingBox();
      const mat = m.material as THREE.MeshStandardMaterial; const map = mat.map ?? new THREE.Texture(); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
      const size = new THREE.Vector3(); g.boundingBox!.getSize(size);
      resolve({ geometry: g, map, size, tris: (g.index ? g.index.count : g.attributes.position.count) / 3 });
    }, undefined, () => resolve(null));
  });
  cache.set(kind, p); return p;
}
export const glbMaterial = (map: THREE.Texture): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ map });
