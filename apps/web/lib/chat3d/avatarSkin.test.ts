import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { headQuat } from './avatar';
import { SNAP_POSE, snapKey } from './snapshotCache';
import { idle3 } from './motion3d';

/** a 3-bone SkinnedMesh like the loader's scene: mesh node + a bone chain beside it */
function sample() {
  const root = new THREE.Group(); const b0 = new THREE.Bone(); b0.name = 'hips'; const b1 = new THREE.Bone(); b1.name = 'head'; b1.position.y = 0.5; b0.add(b1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 1, 0, 0], 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const sm = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); root.add(sm, b0); root.updateMatrixWorld(true); sm.bind(new THREE.Skeleton([b0, b1]));
  return root;
}
describe('chat3d skinned avatar parts', () => {
  it('a cloned scene has its OWN skeleton, bones and bone texture but shares geometry and skin weights', () => {
    const src = sample(); const a = cloneSkinned(src), b = cloneSkinned(src); const sa = a.children.find((c) => (c as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh, sb = b.children.find((c) => (c as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh;
    expect(sa.geometry).toBe(sb.geometry); expect(sa.skeleton).not.toBe(sb.skeleton); expect(sa.skeleton.bones[1]).not.toBe(sb.skeleton.bones[1]);
    sa.skeleton.bones[1].rotation.x = 0.5; a.updateMatrixWorld(true); b.updateMatrixWorld(true); expect(sb.skeleton.bones[1].rotation.x).toBeCloseTo(0);
    sa.skeleton.update(); sb.skeleton.update(); expect(sa.skeleton.boneMatrices).not.toBe(sb.skeleton.boneMatrices); expect(Array.from(sa.skeleton.boneMatrices)).not.toEqual(Array.from(sb.skeleton.boneMatrices));
  });
  it('headQuat: zero is identity; a positive pitch tips the head top forward (+z), roll > 0 is clockwise on screen (the top goes to +x = screen right for a figure facing the camera)', () => {
    expect(headQuat({ pitch: 0, yaw: 0, rot: 0 }).angleTo(new THREE.Quaternion())).toBeCloseTo(0);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(headQuat({ pitch: 0.2, yaw: 0, rot: 0 })); expect(up.z).toBeGreaterThan(0.19); expect(up.y).toBeGreaterThan(0.97);
    const r = new THREE.Vector3(0, 1, 0).applyQuaternion(headQuat({ pitch: 0, yaw: 0, rot: 0.2 })); expect(r.x).toBeGreaterThan(0.19);
  });
  it('the skeleton does the breathing: idle3 without the manual bounce never moves the figure up / down, the 2D squash breath and head drift stay', () => {
    let maxY = 0, sy = 0, yaw = 0; for (let t = 0; t < 20; t += 0.05) { const p = idle3(t, 0.4, false); maxY = Math.max(maxY, Math.abs(p.y)); sy = Math.max(sy, Math.abs(p.sy - 1)); yaw = Math.max(yaw, Math.abs(p.yaw)); }
    expect(maxY).toBe(0); expect(sy).toBeGreaterThan(0.004); expect(yaw).toBeGreaterThan(0.01);
    let bounce = 0; for (let t = 0; t < 20; t += 0.05) bounce = Math.max(bounce, Math.abs(idle3(t, 0.4).y)); expect(bounce).toBeGreaterThan(0.002);
  });
  it('snapshot keys carry the pose and the version: the idle-pose bitmaps never answer for the old bind-pose ones', () => {
    const k = { kind: 'dog', color: 'sakura', expr: 'closed', preset: 'bust', px: 120 };
    expect(snapKey(k)).toContain(`|${SNAP_POSE}|`); expect(snapKey(k)).not.toBe(snapKey(k, 'bind')); expect(snapKey(k)).not.toMatch(/\|v1$/);
    expect(snapKey(k)).not.toBe(snapKey({ ...k, expr: 'wide' })); expect(snapKey(k)).not.toBe(snapKey({ ...k, px: 240 }));
  });
});
