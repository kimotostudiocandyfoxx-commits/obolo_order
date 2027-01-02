// Chat 3D spike: a chat avatar = a profile model (an animal3d model) + mouth decal + code motion.
// Species assets are loaded ONCE (prototype: geometry + textures) and every avatar of that species is an instance with its own material (own colour / mouth weights) that SHARES the textures,
// so 4 dogs in a room cost one set of textures. Read-only reuse of lib/animal3d/animalMaterial (createAnimalMaterial); nothing in that file is changed. (The human 3D model was scrapped: PROFILE-HUMAN-3D.md.)
import * as THREE from 'three';
import { loadAnimalProto, newAvatar, animalNextOn } from '@/lib/avatar/load';
import type { LookId } from '@/lib/profile/looksOverlay';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { installMouth, MouthDriver, type MouthCalibJson, type MouthDecal, type MouthState } from './mouth';
import type { V3Avatar } from '@/lib/animal3d/v3/installV3';
import { Lipsync } from './lipsync';
import { SNAP_POSE } from './snapshotCache';
import { add3, emote3, idle3, talk3, type Emote, type Pose3 } from './motion3d';
import type { RigPlayer } from '@/lib/animal3d-rig/rigPlayer';
import { Locomotion, type EmoteName } from '@/lib/animal3d-rig/locomotion';
import type { BoneName, GaitTune, V3 } from '@/lib/animal3d-rig/skeleton';
import { BONE_NAMES } from '@/lib/animal3d-rig/skeleton';

export type AvatarKind = ProfileAnimalId;
/** the chat stage's spec: animal + member colour (+ look + robe pattern since W1-a; both optional = the default look). The cross-screen spec is `AvatarSpec` in @obolo/core-types / lib/avatar/spec.ts. */
export type AvatarSpec = { kind: AvatarKind; color: MemberColorId; look?: LookId | null; robe?: string | null };
export type MouthTable = Partial<Record<string, MouthCalibJson>>;
export const CHAT3D_ASSETS = { animal: '/animal3d', mouth: '/chat3d/mouth.json' };
const NECK_Y = 0.6;

export type Avatar = {
  spec: AvatarSpec; key: string;
  /** add this to a scene; feet at y = 0, 1.0 tall, facing +z */
  root: THREE.Group;
  /** the group the whole-body head / neck pose of the 2D-style channels turns about the neck (unskinned avatars; for skinned ones the avatar's OWN pose goes to the head bone and only an `extra` (waza / dance / reaction) turns this group) */
  pivot: THREE.Group;
  mouth: MouthDriver | null; lipsync: Lipsync;
  /** the mouth calibration of this model (null = no calibrated mouth: the baked ω stays, no states) */
  cal: MouthCalibJson | null;
  /** model-space point -> world (after the current pose; for a skinned avatar the point is taken as rigid with the HEAD bone, which is what the mouth / face points are) */
  toWorld(p: THREE.Vector3): THREE.Vector3;
  /** sets the flat colour that erases the baked ω (measured from a render by SharedRenderer.measureFill) */
  setFill(c: [number, number, number]): void;
  /** the pose the last update() applied (for tests / the lab read-out) */
  pose: Pose3;
  /** time-driven update: idle + talk sway (level from the lipsync) + the running emote; call once per live frame (t seconds, dt seconds) */
  update(t: number, dt: number): void;
  /** static render for a snapshot: no time dependence, optional forced mouth state and pose. A skinned avatar is put into the IDLE pose at t = 0 (SNAP_POSE), never the bind pose */
  freeze(state: MouthState, pose?: Pose3): void;
  trigger(e: Emote, t: number): void;
  setColour(c: MemberColorId): void;
  triangles: number; textures: number;
  /** true when the model has a skeleton: the figure is a SkinnedMesh with its own bones and bone texture */
  skinned: boolean;
  /** the skeleton player (bones, gait, emotes, attach); null for an unskinned model */
  rig: RigPlayer | null;
  /** one-shot skeletal emote clip (nod / shake / wave / bounce); no-op without a skeleton */
  rigEmote(name: EmoteName): void;
  /** the world speed in figure heights / s the legs follow (0 = idle); the stage uses it for a walk-in */
  setMoveSpeed(v: number): void;
  /** HOOK for the waza scripts / dances: additive euler (x, y, z rad; the rig's world axes: +y up, +z forward, +x the figure's left) per bone, applied after the clip every update(); null clears it. Cleared bones return to the clip */
  setBoneAdd(bone: BoneName, e: V3 | null): void; clearBoneAdd(): void;
  /** re-parents a hair / cap (authored in model space) under a bone (kazari: 'head') */
  attach(obj: THREE.Object3D, bone: BoneName): void;
  /** bone texture memory of this avatar in bytes (0 unskinned) */
  boneBytes(): number;
  dispose(): void;
};
export { SNAP_POSE };

let mouthTable: Promise<MouthTable> | null = null;
const fetchTable = (url: string) => fetch(url).then((r) => (r.ok ? (r.json() as Promise<MouthTable>) : ({} as MouthTable))).catch(() => ({}) as MouthTable);
/** the mouth calibrations; with the A-pose bodies (avatar/load.ts animalNextOn) the entries of /chat3d/mouth-next.json (measured on the new atlases) replace those of the old bodies */
export const loadMouthTable = (url = CHAT3D_ASSETS.mouth) => (mouthTable ??= Promise.all([fetchTable(url), animalNextOn() && url === CHAT3D_ASSETS.mouth ? fetchTable('/chat3d/mouth-next.json') : Promise.resolve({} as MouthTable)]).then(([a, b]) => ({ ...a, ...b })));

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const ID = new THREE.Quaternion();
/** a rotation from the 2D-style head channels: pitch (nod, + = down), yaw, roll (rot > 0 = clockwise on screen); the same Euler order the pivot used */
export function headQuat(p: Pick<Pose3, 'pitch' | 'yaw' | 'rot'>, out = new THREE.Quaternion()) { return out.setFromEuler(_e.set(p.pitch, p.yaw, -p.rot, 'YXZ')); }

export async function loadAvatar(spec: AvatarSpec, o: { animalBase?: string; mouthUrl?: string; mouth?: boolean; phase?: number } = {}): Promise<Avatar> {
  const table = await loadMouthTable(o.mouthUrl); const useMouth = o.mouth !== false;
  const model = new THREE.Group();
  // the ONE loader: shared prototype, own skeleton + own material (lib/avatar/load.ts)
  const proto = await loadAnimalProto(spec.kind, o.animalBase ?? CHAT3D_ASSETS.animal); const inst = await newAvatar(proto);
  await inst.setStyle(spec.color, spec.look ?? null, spec.robe ?? null);
  const rig: RigPlayer | null = inst.rig; const sm: THREE.SkinnedMesh | null = rig ? (inst.mesh as THREE.SkinnedMesh) : null; const mat = inst.material; const tri = inst.triangles; const ntex = 4;
  model.add(inst.root);
  const setCol = (c: MemberColorId) => { void inst.setStyle(c, avatarLook, avatarRobe); }; let avatarLook = spec.look ?? null; let avatarRobe = spec.robe ?? null;
  const dispose = () => { inst.dispose(); };
  // v3 bodies: the mouth belongs to the face picture (lib/animal3d/v3/faceV3): same glyphs, same driver, its own place; the others: the calibrated decal in the body shader
  const v3 = (inst as V3Avatar).v3; const cal = v3 ? v3.mouthCal : table[spec.kind]; let driver: MouthDriver | null = null; let decalRef: MouthDecal | null = null;
  if (useMouth && cal) { const decal = v3 ? v3.mouth : installMouth(mat, cal); decalRef = decal; driver = new MouthDriver(decal); }
  model.position.y = -NECK_Y; const pivot = new THREE.Group(); pivot.position.y = NECK_Y; pivot.add(model); const root = new THREE.Group(); root.add(pivot);
  const lipsync = new Lipsync(); let emote: { kind: Emote; t0: number } | null = null;
  const skinned = !!rig; const boneAdd = new Map<BoneName, V3>(); const hipsRest = rig ? rig.bones.hips.position.clone() : null;
  const headIdx = rig ? rig.skeleton.bones.indexOf(rig.bones.head) : -1;
  /** the additive layer after the clip: the 2D-style head channels -> head (+ a quarter on the neck) and the hook's per-bone eulers */
  const layer = (pose: Pose3) => {
    if (!rig) return; const { head, neck } = rig.bones;
    if (pose.pitch !== 0 || pose.yaw !== 0 || pose.rot !== 0) { headQuat(pose, _q); head.quaternion.premultiply(_q); neck.quaternion.premultiply(_q2.copy(ID).slerp(_q, 0.25)); }
    for (const [b, e] of boneAdd) rig.bones[b].quaternion.premultiply(_q.setFromEuler(_e.set(e[0], e[1], e[2], 'XYZ')));
  };
  // freeze: a fresh Locomotion at t = 0 (idle), so a snapshot never shows the bind pose and never depends on the time the avatar has been alive
  const snapLoco = rig ? new Locomotion(rig.dims) : null;
  const applyFrozen = () => { if (!rig || !snapLoco || !hipsRest) return; const po = snapLoco.update(0); for (let i = 0; i < BONE_NAMES.length; i++) rig.bones[BONE_NAMES[i]].quaternion.fromArray(po.q, i * 4); rig.bones.hips.position.set(hipsRest.x + po.hips[0], hipsRest.y + po.hips[1], hipsRest.z + po.hips[2]); };
  const avatar: Avatar = {
    spec, key: [spec.kind, spec.color, spec.look ?? '-', spec.robe ?? '-'].join('|'), root, pivot, mouth: driver, lipsync, cal: cal ?? null, pose: add3(idle3(0, 0, !skinned), talk3(0, 0)), triangles: tri, textures: ntex, skinned, rig,
    toWorld: (pt) => {
      root.updateMatrixWorld(true);
      if (rig && headIdx >= 0 && sm) { rig.skeleton.bones[headIdx].updateWorldMatrix(true, false); _m.multiplyMatrices(rig.skeleton.bones[headIdx].matrixWorld, rig.skeleton.boneInverses[headIdx]).multiply((sm as THREE.SkinnedMesh).bindMatrix); return pt.clone().applyMatrix4(_m); }
      return model.localToWorld(pt.clone());
    },
    setFill: (c) => decalRef?.setColours({ flat: c }),
    update(t, dt) {
      const em = emote ? emote3(emote.kind, t - emote.t0) : null; if (em && t - emote!.t0 > em.dur) emote = null;
      // skinned: the skeleton idle breathes (chest / hips / arms / tail), so the manual 1.7 s bounce is dropped; the head channels go to the head bone
      let pose = add3(idle3(t, o.phase ?? 0, !skinned), talk3(t, lipsync.level)); if (em) pose = add3(pose, em.pose);
      avatar.pose = pose;
      if (rig) { rig.update(dt); layer(pose); applyPose(root, pivot, { ...pose, pitch: 0, yaw: 0, rot: 0 }); } else applyPose(root, pivot, pose);
      driver?.set(em?.mouth ?? lipsync.state); driver?.update(dt);
    },
    freeze(state, pose) {
      const p = pose ?? add3(idle3(0, 0, !skinned), { x: 0, y: 0, rot: 0, sx: 1, sy: 1, pitch: 0, yaw: 0 }); avatar.pose = p;
      if (rig) { applyFrozen(); layer(p); applyPose(root, pivot, { ...p, pitch: 0, yaw: 0, rot: 0 }); } else applyPose(root, pivot, p);
      if (driver) { driver.w = [state === 'closed' ? 1 : 0, state === 'small' ? 1 : 0, state === 'wide' ? 1 : 0, state === 'smile' ? 1 : 0]; driver.set(state); driver.update(0); }
    },
    trigger(e, t) { emote = { kind: e, t0: t }; if (e === 'happy' || e === 'surprised') rig?.emote('bounce'); },
    setColour(c) { avatar.spec = { ...avatar.spec, color: c }; setCol(c); },
    rigEmote: (n) => rig?.emote(n), setMoveSpeed: (v) => rig?.setMoveSpeed(v),
    setBoneAdd: (b, e) => { if (e) boneAdd.set(b, e); else boneAdd.delete(b); }, clearBoneAdd: () => boneAdd.clear(),
    attach: (obj, bone) => rig?.attach(obj, bone),
    boneBytes: () => { const t = rig?.skeleton.boneTexture; return t ? (t.image as { width: number; height: number }).width * (t.image as { width: number; height: number }).height * 16 : rig ? Math.ceil(Math.ceil(Math.sqrt(rig.skeleton.bones.length * 4) / 4) * 4) ** 2 * 16 : 0; },
    dispose() { dispose(); },
  };
  return avatar;
}
function applyPose(root: THREE.Group, pivot: THREE.Group, p: Pose3) {
  // x / y / squash act on the whole figure from its feet (as in 2D); roll (rot > 0 = clockwise on screen) is a HEAD tilt about the neck: the 2D chat rolls the whole picture about the feet, which in a head / bust crop would swing the face sideways
  root.position.set(p.x, p.y, 0); root.scale.set(p.sx, p.sy, p.sx);
  pivot.rotation.set(p.pitch, p.yaw, -p.rot, 'YXZ');
}
