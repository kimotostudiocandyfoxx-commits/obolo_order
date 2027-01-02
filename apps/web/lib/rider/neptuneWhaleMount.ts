// The Neptune WHALE Bati as a rider MOUNT (form 'whale'; owner 2027-01-02 chose the round whale Bati of the sheet neptV1, top-left): a pink glossy JELLY whale with a curled tuft, a cream belly patch, two small round side fins, two round tail flukes, an optional tiny blowhole and the Bati face
// (big dark eyes, rosy cheeks, tiny cat mouth). The Bati SUNGLASSES are mounted by the engine (GLASSES_TUNE.whale), so the model has none. Same Mount shape as venusCloudMount.ts / trikeMount.ts, the rider code runs on it unchanged.
//   1) the Tripo model public/neptune/whale.glb (neptT3, body alone) when it exists: turned by FACE_YAW so the face looks along +z, scaled to LENGTH, base on y = 0, centred;
//   2) otherwise a PROCEDURAL stand-in (spheres in the same colours) so the scene, the seat and the glasses fit can be checked before the model lands.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Mount } from './rider';

export const WHALE = {
  url: '/neptune/whale.glb',
  /** the model's face direction -> +z (first guess, measure on the stills; `?glbyaw=whale:1.57` overrides) */
  faceYaw: -Math.PI / 2,
  /** the body's longest horizontal side in mount units (one figure is about 0.95) */
  length: 1.15,
  /** how far the seat sinks below the body's top, as a fraction of the body length */
  sink: 0.03,
  /** the seat sits a little BEHIND the body's middle so the curled tuft stays in front of the rider (the tuft is at the front-top of the head) */
  seatZ: -0.05,
} as const;
const yawOverride = (): number | null => { if (typeof window === 'undefined') return null; for (const p of (new URLSearchParams(window.location.search).get('glbyaw') ?? '').split(',')) { const [k, v] = p.split(':'); if (k === 'whale' && Number.isFinite(Number(v))) return Number(v); } return null; };

const mat = (hex: string, rough = 0.35): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0 });
/** the procedural whale Bati, length 1 along z (face toward +z), base on y = 0 */
export function buildWhaleStandIn(): THREE.Group {
  const g = new THREE.Group(); g.name = 'whaleStandIn';
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0): THREE.Mesh => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  const S = new THREE.SphereGeometry(0.5, 14, 10), pink = mat('#f6b3c6', 0.3), deep = mat('#ee8fae', 0.4), cream = mat('#fdf0de', 0.5), dark = mat('#231820', 0.25), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  add(S, pink, 0, 0.4, 0.02, 0.8, 0.74, 1.0); // round chubby body, length 1 along z
  add(S, cream, 0, 0.27, 0.16, 0.56, 0.42, 0.66); // belly patch
  add(S, pink, 0.02, 0.8, 0.22, 0.2, 0.18, 0.18); add(S, pink, 0.09, 0.92, 0.25, 0.12, 0.16, 0.12, 0, -0.5); // the curled tuft (front-top of the head)
  const tail = new THREE.Group(); tail.name = 'whaleTail'; tail.position.set(0, 0.38, -0.46); g.add(tail);
  for (const sd of [1, -1]) {
    add(S, deep, sd * 0.4, 0.3, 0.06, 0.16, 0.08, 0.3, 0, sd * 0.4); // round side fin
    add(S, dark, sd * 0.2, 0.46, 0.45, 0.1, 0.13, 0.05); add(S, white, sd * 0.2 - sd * 0.018, 0.5, 0.47, 0.025, 0.03, 0.02); // eye + highlight
    add(S, mat('#f49bb7', 0.6), sd * 0.33, 0.34, 0.4, 0.13, 0.09, 0.05); // cheek
    const fl = new THREE.Mesh(S, deep); fl.position.set(sd * 0.17, 0.08, -0.08); fl.scale.set(0.3, 0.07, 0.22); fl.rotation.set(0, sd * 0.4, sd * 0.25); tail.add(fl); // tail fluke
  }
  add(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), dark, -0.04, 0.36, 0.49, 1, 1, 1, Math.PI, 0); add(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), dark, 0.04, 0.36, 0.49, 1, 1, 1, Math.PI, 0); // tiny cat mouth
  add(S, mat('#ee8fae', 0.5), 0, 0.76, 0.02, 0.06, 0.03, 0.06); // blowhole
  tail.userData.flap = true; return g;
}

/** the yaw that turns a direction (x, z) in the model frame to the mount frame (pure, tested: the face must end on +z) */
export const mountFaceDir = (faceModelDir: readonly [number, number], yaw: number = WHALE.faceYaw): [number, number] => {
  const c = Math.cos(yaw), s = Math.sin(yaw); return [faceModelDir[0] * c + faceModelDir[1] * s, -faceModelDir[0] * s + faceModelDir[1] * c];
};

export async function createWhaleMount(): Promise<Mount & { kind: 'glb' | 'standin' }> {
  const root = new THREE.Group(); root.name = 'whaleBati'; const carrier = new THREE.Group(); carrier.name = 'whaleBatiBody'; root.add(carrier);
  let model: THREE.Object3D; let kind: 'glb' | 'standin' = 'glb';
  try { const gltf = await new GLTFLoader().loadAsync(WHALE.url); model = gltf.scene; model.rotation.y = yawOverride() ?? WHALE.faceYaw; }
  catch { model = buildWhaleStandIn(); kind = 'standin'; }
  carrier.add(model); model.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(model); const s = WHALE.length / Math.max(b.max.x - b.min.x, b.max.z - b.min.z); model.scale.setScalar(s); model.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(model); const c = b.getCenter(new THREE.Vector3()); model.position.set(-c.x, -b.min.y, -c.z); root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = []; model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) meshes.push(m); });
  const box = new THREE.Box3().setFromObject(model); const size = box.getSize(new THREE.Vector3());
  const ray = new THREE.Raycaster(new THREE.Vector3(0, box.max.y + 1, WHALE.seatZ), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObjects(meshes, false)[0];
  const seatNode = new THREE.Object3D(); seatNode.name = 'riderSeat'; seatNode.position.set(0, (hit ? hit.point.y : box.max.y * 0.8) - WHALE.sink * WHALE.length, WHALE.seatZ); carrier.add(seatNode);
  const tailN = kind === 'standin' ? model.getObjectByName('whaleTail') ?? null : null; let t = 0; const bati = { root, real: kind === 'glb', error: null, tick: (dt: number) => { t += dt; if (tailN) tailN.rotation.x = Math.sin(t * 2.4) * 0.22; carrier.position.y = Math.sin(t * 1.6) * 0.012; carrier.scale.set(1 + Math.sin(t * 1.3) * 0.008, 1 - Math.sin(t * 1.6) * 0.01, 1 + Math.sin(t * 1.3) * 0.008); }, dispose: () => { for (const m of meshes) { m.geometry.dispose(); const mt = m.material; if (Array.isArray(mt)) mt.forEach((x) => x.dispose()); else mt.dispose(); } } };
  return { bati, form: 'whale', root, seatNode, box, width: size.x, length: size.z, bodyMeshes: meshes, unit: 1, kind };
}
