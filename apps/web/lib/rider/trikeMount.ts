// The Saturn trike as a rider MOUNT (RIDER.md "trike" form): wraps the assembled trike (lib/saturn/trike.ts) into the `Mount` the rider code expects. The seat node sits on the cushion anchor of trike-body.anchors.json, inside the body group (so a
// later body bob moves it); the rider group, pose, feet IK and the height field then work unchanged. The trike is 1.0 long, the rider is 1.0 tall (MOUNT_TUNE.trike.height).
import * as THREE from 'three';
import type { Trike } from '@/lib/saturn/trike';
import type { BatiCompanion } from '@/components/moon3d/avatar';
import type { Mount } from './rider';

export function createTrikeMount(trike: Trike): Mount {
  const A = trike.anchors, root = trike.root; root.updateMatrixWorld(true);
  const seatNode = new THREE.Object3D(); seatNode.name = 'riderSeat'; seatNode.position.set(...A.seat.pos); trike.bodyGroup.add(seatNode); // anchors are in the body GLB frame = the body group's frame
  // the seat y: the cushion surface under the anchor (ray down through the body)
  const ray = new THREE.Raycaster(new THREE.Vector3(A.seat.pos[0], 2, A.seat.pos[2]).applyMatrix4(trike.bodyGroup.matrixWorld), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObject(trike.body, false)[0];
  if (hit) seatNode.position.y = trike.bodyGroup.worldToLocal(hit.point.clone()).y;
  const bati = { root, real: true, error: null, tick: (dt: number) => trike.update(dt), dispose: () => trike.dispose() } satisfies BatiCompanion;
  const box = new THREE.Box3().setFromObject(trike.body); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(); box.applyMatrix4(inv);
  return { bati, form: 'trike', root, seatNode, box, width: A.size[0], length: A.size[2], bodyMeshes: [trike.body], unit: 1 };
}
