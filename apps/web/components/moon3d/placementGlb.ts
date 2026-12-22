import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * The loader seam for generated / user catalog items (design/spec/moon-core/PLACEMENT.md, "Models"): a catalog item whose `shape` is a GLB path (not a code key) is fetched once, its single mesh's geometry and
 * single baked texture are kept, and the placement world draws it as one instanced mesh like the procedural ones. The GLB follows scripts/moonassets/validate-item.mjs (one mesh, one material, one <= 512 texture,
 * no emissive, origin at the centre of the base on y = 0), so nothing here walks a scene graph or handles skins or animation.
 */
export type LoadedItem = { geo: THREE.BufferGeometry; map: THREE.Texture | null };
const done = new Map<string, LoadedItem>();
const pending = new Map<string, Promise<LoadedItem>>();

/** the model if it has loaded, else null (and nothing is requested) */
export const loadedItem = (path: string): LoadedItem | null => done.get(path) ?? null;

export function loadItemGlb(path: string): Promise<LoadedItem> {
  let p = pending.get(path);
  if (!p) {
    p = new GLTFLoader().loadAsync(path).then((gltf) => {
      let mesh: THREE.Mesh | null = null;
      gltf.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
      if (!mesh) throw new Error(`no mesh in ${path}`);
      const m = mesh as THREE.Mesh;
      m.updateWorldMatrix(true, false);
      const geo = m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      geo.computeBoundingBox(); geo.computeBoundingSphere();
      const map = ((m.material as THREE.MeshStandardMaterial).map ?? null) as THREE.Texture | null;
      if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 1; }
      const it = { geo, map };
      done.set(path, it);
      return it;
    });
    p.catch(() => pending.delete(path)); // a failed load may be asked for again
    pending.set(path, p);
  }
  return p;
}
