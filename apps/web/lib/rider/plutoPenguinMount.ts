// The Pluto penguin Bati as a rider MOUNT (form 'penguin'; owner 2027-01-01 chose the penguin Bati of the sheet plutoV6): a pink glossy JELLY body with a curled tuft, a cream belly patch, two small flipper fins, little feet and the Bati face
// (big dark eyes, rosy cheeks, tiny cat mouth). The Bati SUNGLASSES are mounted by the engine (GLASSES_TUNE.penguin), so the model has none. Same Mount shape as venusCloudMount.ts / trikeMount.ts, the rider code runs on it unchanged.
//   1) the Tripo model public/pluto/penguin.glb (plutoT6, body alone) when it exists: turned by FACE_YAW so the face looks along +z, scaled to LENGTH, base on y = 0, centred;
//   2) otherwise a PROCEDURAL stand-in (spheres in the same colours) so the scene, the seat and the glasses fit can be checked before the model lands.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Mount } from './rider';

export const PENGUIN = {
  url: '/pluto/penguin.glb',
  /** the model's face direction -> +z (first guess, measure on the stills; `?glbyaw=penguin:1.57` overrides) */
  faceYaw: -Math.PI / 2,
  /** the body's longest horizontal side in mount units (one figure is about 0.95) */
  length: 1.15,
  /** how far the seat sinks below the body's top, as a fraction of the body length */
  sink: -0.1,
  /** the seat sits a little BEHIND the body's middle so the curled tuft stays in front of the rider (the tuft is at the front-top of the head) */
  seatZ: -0.14,
} as const;
const yawOverride = (): number | null => { if (typeof window === 'undefined') return null; for (const p of (new URLSearchParams(window.location.search).get('glbyaw') ?? '').split(',')) { const [k, v] = p.split(':'); if (k === 'penguin' && Number.isFinite(Number(v))) return Number(v); } return null; };

const mat = (hex: string, rough = 0.35): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0 });
/** the procedural penguin Bati, length 1 along z (face toward +z), base on y = 0 */
export function buildPenguinStandIn(): THREE.Group {
  const g = new THREE.Group(); g.name = 'penguinStandIn';
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0): THREE.Mesh => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  const S = new THREE.SphereGeometry(0.5, 14, 10), pink = mat('#f6b3c6', 0.3), deep = mat('#ee8fae', 0.4), cream = mat('#fdf0de', 0.5), dark = mat('#231820', 0.25), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  add(S, pink, 0, 0.42, 0, 0.92, 0.84, 1.0); // body
  add(S, cream, 0, 0.36, 0.13, 0.62, 0.6, 0.78); // belly patch (slightly forward, inside the body silhouette)
  add(S, pink, 0.03, 0.86, -0.05, 0.22, 0.2, 0.2); add(S, pink, 0.1, 0.99, -0.02, 0.13, 0.17, 0.13, 0, -0.5); // the curled tuft
  for (const sd of [1, -1]) {
    add(S, deep, sd * 0.47, 0.42, -0.02, 0.16, 0.36, 0.3, 0, sd * 0.35); // flipper fin
    add(S, pink, sd * 0.2, 0.06, 0.3, 0.2, 0.12, 0.26); // foot
    add(S, dark, sd * 0.2, 0.5, 0.455, 0.1, 0.13, 0.05); add(S, white, sd * 0.2 - sd * 0.018, 0.54, 0.475, 0.025, 0.03, 0.02); // eye + highlight
    add(S, mat('#f49bb7', 0.6), sd * 0.34, 0.37, 0.4, 0.13, 0.09, 0.05); // cheek
  }
  add(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), dark, -0.04, 0.4, 0.49, 1, 1, 1, Math.PI, 0); add(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), dark, 0.04, 0.4, 0.49, 1, 1, 1, Math.PI, 0); // tiny cat mouth
  return g;
}

/** the yaw that turns a direction (x, z) in the model frame to the mount frame (pure, tested: the face must end on +z) */
export const mountFaceDir = (faceModelDir: readonly [number, number], yaw: number = PENGUIN.faceYaw): [number, number] => {
  const c = Math.cos(yaw), s = Math.sin(yaw); return [faceModelDir[0] * c + faceModelDir[1] * s, -faceModelDir[0] * s + faceModelDir[1] * c];
};

export async function createPenguinMount(): Promise<Mount & { kind: 'glb' | 'standin' }> {
  const root = new THREE.Group(); root.name = 'penguinBati'; const carrier = new THREE.Group(); carrier.name = 'penguinBatiBody'; root.add(carrier);
  let model: THREE.Object3D; let kind: 'glb' | 'standin' = 'glb';
  try { const gltf = await new GLTFLoader().loadAsync(PENGUIN.url); model = gltf.scene; model.rotation.y = yawOverride() ?? PENGUIN.faceYaw; }
  catch { model = buildPenguinStandIn(); kind = 'standin'; }
  carrier.add(model); model.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(model); const s = PENGUIN.length / Math.max(b.max.x - b.min.x, b.max.z - b.min.z); model.scale.setScalar(s); model.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(model); const c = b.getCenter(new THREE.Vector3()); model.position.set(-c.x, -b.min.y, -c.z); root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = []; model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) meshes.push(m); });
  const box = new THREE.Box3().setFromObject(model); const size = box.getSize(new THREE.Vector3());
  const ray = new THREE.Raycaster(new THREE.Vector3(0, box.max.y + 1, PENGUIN.seatZ), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObjects(meshes, false)[0];
  const seatNode = new THREE.Object3D(); seatNode.name = 'riderSeat'; seatNode.position.set(0, (hit ? hit.point.y : box.max.y * 0.8) - PENGUIN.sink * PENGUIN.length, PENGUIN.seatZ); carrier.add(seatNode);
  let t = 0; const bati = { root, real: kind === 'glb', error: null, tick: (dt: number) => { t += dt; carrier.position.y = Math.sin(t * 1.6) * 0.012; carrier.scale.set(1 + Math.sin(t * 1.3) * 0.008, 1 - Math.sin(t * 1.6) * 0.01, 1 + Math.sin(t * 1.3) * 0.008); }, dispose: () => { for (const m of meshes) { m.geometry.dispose(); const mt = m.material; if (Array.isArray(mt)) mt.forEach((x) => x.dispose()); else mt.dispose(); } } };
  return { bati, form: 'penguin', root, seatNode, box, width: size.x, length: size.z, bodyMeshes: meshes, unit: 1, kind };
}
