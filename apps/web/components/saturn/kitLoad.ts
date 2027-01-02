// Loader of the packed kit pieces (public/saturn/xk/kit-<name>.glb, made by scripts/saturnplay/kit-pack.mjs): one mesh, base on y = 0, centred in x/z, one 512px base-colour map. The node transform is baked into the geometry so the piece can be instanced as it is.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type KitPiece = { geo: THREE.BufferGeometry; map: THREE.Texture | null; size: THREE.Vector3 };
const cache = new Map<string, Promise<KitPiece | null>>();
/** resolves null when the file is missing or fails: callers keep their procedural piece */
export function loadKit(name: string, base = '/saturn/xk'): Promise<KitPiece | null> {
  let p = cache.get(name); if (p) return p;
  p = new GLTFLoader().loadAsync(`${base}/kit-${name}.glb`).then((gltf) => {
    let mesh: THREE.Mesh | null = null; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((x) => { if (!mesh && (x as THREE.Mesh).isMesh) mesh = x as THREE.Mesh; });
    if (!mesh) return null; const m = mesh as THREE.Mesh; const geo = m.geometry.clone().applyMatrix4(m.matrixWorld); geo.computeBoundingBox(); const size = new THREE.Vector3(); geo.boundingBox!.getSize(size);
    const mat = m.material as THREE.MeshStandardMaterial; const map = mat.map ?? null; if (map) map.colorSpace = THREE.SRGBColorSpace;
    return { geo, map, size };
  }).catch(() => null);
  cache.set(name, p); return p;
}
