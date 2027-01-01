// The Venus cloud Bati as a rider MOUNT (form 'venuscloud'; owner 2027-01-01: "use this Bati, the old cloud-bodied one with the face"). public/lab/planet-mini/venus-cloud.glb is one meshopt mesh (5k tris) whose sculpted face looks toward the model's +x:
// the body is turned by FACE_YAW so the face looks along the mount's +z (the direction the rider faces and the board travels), scaled to LENGTH, its base on y = 0 and centred; the seat is the cloud's top at the centre, sunk SINK into the puffs.
// The rider code (createRider, seatedSkin, pose, glasses) works on it unchanged: same Mount shape as trikeMount.ts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Mount } from './rider';

export const VENUS_CLOUD = {
  url: '/lab/planet-mini/venus-cloud.glb',
  /** the model's face looks toward +x; turning by -90 deg about y puts it on +z (three's rotation.y = a maps +x to (cos a, 0, -sin a)) */
  faceYaw: -Math.PI / 2,
  /** the body's longest horizontal side in mount units (one figure is about 0.95) */
  length: 1.3,
  /** how far the seat sinks below the cloud's top, as a fraction of the body length */
  sink: 0.22,
} as const;

/** the yaw that turns a direction (x, z) in the model frame to the mount frame (pure, tested: the face must end on +z) */
export const mountFaceDir = (faceModelDir: readonly [number, number], yaw: number = VENUS_CLOUD.faceYaw): [number, number] => {
  const c = Math.cos(yaw), s = Math.sin(yaw); return [faceModelDir[0] * c + faceModelDir[1] * s, -faceModelDir[0] * s + faceModelDir[1] * c];
};

export async function createVenusCloudMount(): Promise<Mount> {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); const gltf = await loader.loadAsync(VENUS_CLOUD.url);
  const root = new THREE.Group(); root.name = 'venusCloud'; const carrier = new THREE.Group(); carrier.name = 'venusCloudBody'; root.add(carrier);
  const model = gltf.scene; model.rotation.y = VENUS_CLOUD.faceYaw; carrier.add(model); model.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(model); const s = VENUS_CLOUD.length / Math.max(b.max.x - b.min.x, b.max.z - b.min.z); model.scale.setScalar(s); model.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(model); const c = b.getCenter(new THREE.Vector3()); model.position.set(-c.x, -b.min.y, -c.z); root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = []; model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) meshes.push(m); });
  const box = new THREE.Box3().setFromObject(model); const size = box.getSize(new THREE.Vector3());
  const ray = new THREE.Raycaster(new THREE.Vector3(0, box.max.y + 1, 0), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObjects(meshes, false)[0];
  const seatNode = new THREE.Object3D(); seatNode.name = 'riderSeat'; seatNode.position.set(0, (hit ? hit.point.y : box.max.y * 0.85) - VENUS_CLOUD.sink * VENUS_CLOUD.length, 0); carrier.add(seatNode);
  let t = 0; const bati = { root, real: true, error: null, tick: (dt: number) => { t += dt; carrier.position.y = Math.sin(t * 1.6) * 0.012; carrier.scale.set(1 + Math.sin(t * 1.3) * 0.008, 1 - Math.sin(t * 1.6) * 0.01, 1 + Math.sin(t * 1.3) * 0.008); }, dispose: () => { for (const m of meshes) { m.geometry.dispose(); const mt = m.material; (Array.isArray(mt) ? mt : [mt]).forEach((q) => q.dispose()); } } };
  return { bati, form: 'venuscloud', root, seatNode, box, width: size.x, length: size.z, bodyMeshes: meshes, unit: 1 };
}
