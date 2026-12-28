// Binds the procedural locomotion to the bones of a loaded skinned animal (THREE.Skeleton from the GLB) and drives them each frame.
import * as THREE from 'three';
import { Locomotion, type ClipName, type EmoteName, type PlayOpts } from './locomotion';
import { BONE_NAMES, dimsFromRest, type BoneName, type GaitTune, type RigDims, type V3 } from './skeleton';

export type RigPlayer = {
  skeleton: THREE.Skeleton; bones: Record<BoneName, THREE.Bone>; dims: RigDims; loco: Locomotion;
  /** play an explicit clip (crossfade `blend` s); setMoveSpeed() returns to the speed-driven auto mode */
  play(clip: ClipName, o?: PlayOpts): void;
  setMoveSpeed(v: number): void; setTurnRate(w: number): void;
  update(dt: number): void;
  /** look at a point given as angles relative to the body (null = ahead) */
  lookAt(yaw: number | null, pitch?: number): void; emote(name: EmoteName): void;
  /** put `obj` (authored in MODEL space, e.g. the kazari hair / caps) under a bone so it follows it; its model-space placement is kept at the rest pose */
  attach(obj: THREE.Object3D, bone: BoneName): void;
  /** back to the bind pose */
  reset(): void;
};

export function createRigPlayer(sm: THREE.SkinnedMesh, tune?: Partial<GaitTune>): RigPlayer | null {
  const sk = sm.skeleton; if (!sk || sk.bones.length !== BONE_NAMES.length) return null;
  const bones = {} as Record<BoneName, THREE.Bone>; for (const b of sk.bones) bones[b.name as BoneName] = b;
  if (!BONE_NAMES.every((n) => bones[n])) return null;
  sm.frustumCulled = false;
  // rest world positions from the bind inverse matrices (model space)
  const rest: Record<string, V3> = {}; const v = new THREE.Vector3(); sk.bones.forEach((b, i) => { v.setFromMatrixPosition(sk.boneInverses[i].clone().invert()); rest[b.name] = [v.x, v.y, v.z]; });
  const tip = bones.footL.userData?.tip as V3 | undefined; if (tip) rest.footLtip = tip;
  const dims = dimsFromRest(rest, tune); const loco = new Locomotion(dims);
  const restQ = new THREE.Quaternion(); const hipsRest = bones.hips.position.clone();
  const player: RigPlayer = {
    skeleton: sk, bones, dims, loco,
    play: (c, o) => loco.play(c, o), setMoveSpeed: (s) => loco.setMoveSpeed(s), setTurnRate: (w) => loco.setTurnRate(w), lookAt: (y, p) => loco.lookAtAngles(y, p), emote: (n) => loco.triggerEmote(n),
    update(dt) { const p = loco.update(dt); for (let i = 0; i < BONE_NAMES.length; i++) bones[BONE_NAMES[i]].quaternion.fromArray(p.q, i * 4); bones.hips.position.set(hipsRest.x + p.hips[0], hipsRest.y + p.hips[1], hipsRest.z + p.hips[2]); },
    attach(obj, bone) { const r = rest[bone]; bones[bone].add(obj); obj.position.set(-r[0], -r[1], -r[2]); obj.quaternion.copy(restQ.identity()); },
    reset() { for (const n of BONE_NAMES) bones[n].quaternion.identity(); bones.hips.position.copy(hipsRest); },
  };
  return player;
}
