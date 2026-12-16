import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * 3D goods (client 2026-12-16): what the viewer and the snapshot share — the soft, painted-look light (no glow, no tone
 * mapping, so the art's colours stay as painted), framing an item, and loading a free-form model made on Runware
 * (normalised: centred, height 1, base at y = -0.5, facing +z).
 */

/** warm key from the upper left, cool sky fill: the same light as our paintings */
export function addGoodsLights(scene: THREE.Scene) {
  const hemi = new THREE.HemisphereLight('#fff7ea', '#a3acc8', 1.5);
  const key = new THREE.DirectionalLight('#fff1dc', 1.55);
  key.position.set(-2.2, 3, 2.6);
  const rim = new THREE.DirectionalLight('#c9d8ff', 0.45);
  rim.position.set(2.5, 1.2, -2);
  // a soft fill from the viewer's side, so a white shirt reads white and not grey
  const fill = new THREE.DirectionalLight('#fff9f0', 0.55);
  fill.position.set(0.6, 0.3, 3);
  scene.add(hemi, key, rim, fill);
  return [hemi, key, rim, fill];
}

/** a camera distance that fits the item in the view while it turns, with a little air round it */
export function frameDistance(obj: THREE.Object3D, fovDeg: number, aspect: number, air = 1.18, turning = true) {
  // fit the box, not its bounding sphere (the sphere leaves tall items tiny on a phone);
  // while it turns the width is the floor diagonal, so the item still fits side-on (a still uses its own box)
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const half = Math.tan(((fovDeg * Math.PI) / 180) / 2);
  const halfW = (turning ? Math.hypot(size.x, size.z) : size.x) / 2;
  const halfD = (turning ? Math.hypot(size.x, size.z) : size.z) / 2;
  const fitH = size.y / 2 / half;
  const fitW = halfW / (half * aspect);
  return { distance: (Math.max(fitH, fitW) + halfD) * air, center };
}

let loader: GLTFLoader | null = null;
/** a free-form goods model (glb, meshopt-compressed or not), normalised to the templates' frame */
export async function loadFreeform(url: string): Promise<THREE.Group> {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  const gltf = await loader.loadAsync(url);
  const model = gltf.scene;
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      const s = mat as THREE.MeshStandardMaterial;
      // generated models come in shiny or metallic: our goods are matte, painted things
      if ('roughness' in s) s.roughness = Math.max(s.roughness ?? 0.8, 0.72);
      if ('metalness' in s) s.metalness = Math.min(s.metalness ?? 0, 0.05);
      if (s.map) s.map.colorSpace = THREE.SRGBColorSpace;
    }
  });
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const k = 1 / Math.max(size.y, size.x * 0.8, size.z * 0.8, 1e-6);
  const root = new THREE.Group();
  model.position.sub(box.getCenter(new THREE.Vector3()));
  model.position.y += size.y / 2; // base on y = 0
  const inner = new THREE.Group();
  inner.add(model);
  inner.scale.setScalar(k);
  inner.position.y = -0.5;
  root.add(inner);
  root.userData.template = 'free';
  return root;
}
