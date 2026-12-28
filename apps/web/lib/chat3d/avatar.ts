// Chat 3D spike: a chat avatar = a profile model (an animal3d model) + mouth decal + code motion.
// Species assets are loaded ONCE (prototype: geometry + textures) and every avatar of that species is an instance with its own material (own colour / mouth weights) that SHARES the textures,
// so 4 dogs in a room cost one set of textures. Read-only reuse of lib/animal3d/animalMaterial (createAnimalMaterial); nothing in that file is changed. (The human 3D model was scrapped: PROFILE-HUMAN-3D.md.)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createAnimalMaterial, REGION_NAMES, type Tint } from '@/lib/animal3d/animalMaterial';
import { tintsOf } from '@/lib/profile/recolourAnimal';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { installMouth, MouthDriver, type MouthCalibJson, type MouthState } from './mouth';
import { Lipsync } from './lipsync';
import { SNAP_POSE } from './snapshotCache';
import { add3, emote3, idle3, talk3, type Emote, type Pose3 } from './motion3d';
import { createRigPlayer, type RigPlayer } from '@/lib/animal3d-rig/rigPlayer';
import { Locomotion, type EmoteName } from '@/lib/animal3d-rig/locomotion';
import type { BoneName, GaitTune, V3 } from '@/lib/animal3d-rig/skeleton';
import { BONE_NAMES } from '@/lib/animal3d-rig/skeleton';

export type AvatarKind = ProfileAnimalId;
export type AvatarSpec = { kind: AvatarKind; color: MemberColorId };
export type MouthTable = Partial<Record<string, MouthCalibJson>>;
export const CHAT3D_ASSETS = { animal: '/animal3d', mouth: '/chat3d/mouth.json' };
const NECK_Y = 0.6;

type Proto = { kind: ProfileAnimalId; mesh: THREE.Mesh; /** the loaded scene (mesh + bones): cloned per avatar so every avatar has its OWN skeleton (and bone texture) but shares the geometry, the textures and the skin weights */ scene: THREE.Object3D; skinned: boolean; gait?: Partial<GaitTune>; map: THREE.Texture; maskA: THREE.Texture; maskB: THREE.Texture; maskC: THREE.Texture; stats: (Tint | null)[]; outline?: { lo: number; hi: number }; triangles: number };
const protos = new Map<string, Promise<Proto>>();
const texLoader = new THREE.TextureLoader(); const loadTex = (u: string) => new Promise<THREE.Texture>((res, rej) => texLoader.load(u, res, undefined, rej));
function animalProto(kind: ProfileAnimalId, base: string): Promise<Proto> {
  const k = `${base}|${kind}`; let p = protos.get(k);
  if (!p) protos.set(k, p = (async () => {
    const [stats, gltf, maskA, maskB, maskC] = await Promise.all([fetch(`${base}/${kind}.stats.json`).then((r) => r.json()) as Promise<{ stats: Record<string, Tint>; outline?: { lo: number; hi: number } }>, new GLTFLoader().loadAsync(`${base}/${kind}.glb`), loadTex(`${base}/${kind}.maskA.png`), loadTex(`${base}/${kind}.maskB.png`), loadTex(`${base}/${kind}.maskC.png`)]);
    let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh; });
    const m = mesh as unknown as THREE.Mesh; const orig = m.material as THREE.MeshStandardMaterial; const idx = m.geometry.index;
    const gait = (gltf.parser.json as { skins?: { extras?: { gait?: Partial<GaitTune> } }[] }).skins?.[0]?.extras?.gait;
    return { kind, mesh: m, scene: gltf.scene, skinned: !!(m as THREE.SkinnedMesh).isSkinnedMesh, gait, map: orig.map!, maskA, maskB, maskC, stats: REGION_NAMES.map((n) => (n === 'fixed' ? null : stats.stats[n] ?? null)), outline: stats.outline, triangles: idx ? idx.count / 3 : 0 };
  })());
  return p;
}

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
export const loadMouthTable = (url = CHAT3D_ASSETS.mouth) => (mouthTable ??= fetch(url).then((r) => (r.ok ? (r.json() as Promise<MouthTable>) : ({} as MouthTable))).catch(() => ({}) as MouthTable));

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const ID = new THREE.Quaternion();
/** a rotation from the 2D-style head channels: pitch (nod, + = down), yaw, roll (rot > 0 = clockwise on screen); the same Euler order the pivot used */
export function headQuat(p: Pick<Pose3, 'pitch' | 'yaw' | 'rot'>, out = new THREE.Quaternion()) { return out.setFromEuler(_e.set(p.pitch, p.yaw, -p.rot, 'YXZ')); }

export async function loadAvatar(spec: AvatarSpec, o: { animalBase?: string; mouthUrl?: string; mouth?: boolean; phase?: number } = {}): Promise<Avatar> {
  const table = await loadMouthTable(o.mouthUrl); const useMouth = o.mouth !== false;
  const model = new THREE.Group(); let tri = 0; let ntex = 0; let setCol: (c: MemberColorId) => void = () => {}; let mat: THREE.ShaderMaterial; let dispose = () => {};
  const p = await animalProto(spec.kind, o.animalBase ?? CHAT3D_ASSETS.animal);
  const geom = p.mesh.geometry; const material = createAnimalMaterial({ map: p.map, maskA: p.maskA, maskB: p.maskB, maskC: p.maskC, stats: p.stats, outline: p.outline });
  // skinned: clone the scene (mesh + bones) so this avatar has its own skeleton; the clone shares the geometry (and its skin attributes). Unskinned (old model): the plain mesh, as before.
  let rig: RigPlayer | null = null; let sm: THREE.SkinnedMesh | null = null;
  if (p.skinned) {
    const sc = cloneSkinned(p.scene); sc.traverse((ob) => { if ((ob as THREE.SkinnedMesh).isSkinnedMesh && !sm) sm = ob as THREE.SkinnedMesh; });
    if (sm) { (sm as THREE.SkinnedMesh).material = material; rig = createRigPlayer(sm, p.gait); }
    if (rig) model.add(sc); else { sm = null; }
  }
  if (!rig) model.add(new THREE.Mesh(geom, material));
  mat = material; tri = p.triangles; ntex = 4;
  setCol = (c) => material.setTints(tintsOf(spec.kind as ProfileAnimalId, c)); setCol(spec.color); dispose = () => { material.dispose(); rig?.skeleton.dispose(); };
  const cal = table[spec.kind]; let driver: MouthDriver | null = null; let decalRef: ReturnType<typeof installMouth> | null = null;
  if (useMouth && cal) { const decal = installMouth(mat, cal); decalRef = decal; driver = new MouthDriver(decal); }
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
    spec, key: JSON.stringify(spec), root, pivot, mouth: driver, lipsync, cal: cal ?? null, pose: add3(idle3(0, 0, !skinned), talk3(0, 0)), triangles: tri, textures: ntex, skinned, rig,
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
