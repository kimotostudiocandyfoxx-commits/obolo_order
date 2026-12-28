// Chat 3D spike: a chat avatar = a profile model (animal3d dog / cat, or the human3d base) + mouth decal + code motion.
// Species assets are loaded ONCE (prototype: geometry + textures) and every avatar of that species is an instance with its own material (own colour / mouth weights) that SHARES the textures,
// so 4 dogs in a room cost one set of textures. Read-only reuse of lib/animal3d/animalMaterial (createAnimalMaterial) and lib/human3d/loadHuman; nothing in those files is changed.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createAnimalMaterial, REGION_NAMES, type Tint } from '@/lib/animal3d/animalMaterial';
import { tintsOf } from '@/lib/profile/recolourAnimal';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { loadHuman3d, type Human3d, type HumanSpec } from '@/lib/human3d/loadHuman';
import { SKIN, mouthOf, lchToSrgb } from '@/lib/human3d/palette';
import { installMouth, MouthDriver, type MouthCalibJson, type MouthState } from './mouth';
import { Lipsync } from './lipsync';
import { add3, emote3, idle3, talk3, type Emote, type Pose3 } from './motion3d';

export type AvatarKind = ProfileAnimalId | 'human';
export type AvatarSpec = { kind: AvatarKind; color: MemberColorId; skin?: number; hair?: HumanSpec['hair']; ears?: HumanSpec['ears'] };
export type MouthTable = Partial<Record<string, MouthCalibJson>>;
export const CHAT3D_ASSETS = { animal: '/animal3d', human: '/human3d', mouth: '/chat3d/mouth.json' };
const NECK_Y = 0.6;

type Proto = { kind: ProfileAnimalId; mesh: THREE.Mesh; map: THREE.Texture; maskA: THREE.Texture; maskB: THREE.Texture; maskC: THREE.Texture; stats: (Tint | null)[]; outline?: { lo: number; hi: number }; triangles: number };
const protos = new Map<string, Promise<Proto>>();
const texLoader = new THREE.TextureLoader(); const loadTex = (u: string) => new Promise<THREE.Texture>((res, rej) => texLoader.load(u, res, undefined, rej));
function animalProto(kind: ProfileAnimalId, base: string): Promise<Proto> {
  const k = `${base}|${kind}`; let p = protos.get(k);
  if (!p) protos.set(k, p = (async () => {
    const [stats, gltf, maskA, maskB, maskC] = await Promise.all([fetch(`${base}/${kind}.stats.json`).then((r) => r.json()) as Promise<{ stats: Record<string, Tint>; outline?: { lo: number; hi: number } }>, new GLTFLoader().loadAsync(`${base}/${kind}.glb`), loadTex(`${base}/${kind}.maskA.png`), loadTex(`${base}/${kind}.maskB.png`), loadTex(`${base}/${kind}.maskC.png`)]);
    let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh; });
    const m = mesh as unknown as THREE.Mesh; const orig = m.material as THREE.MeshStandardMaterial; const idx = m.geometry.index;
    return { kind, mesh: m, map: orig.map!, maskA, maskB, maskC, stats: REGION_NAMES.map((n) => (n === 'fixed' ? null : stats.stats[n] ?? null)), outline: stats.outline, triangles: idx ? idx.count / 3 : 0 };
  })());
  return p;
}

export type Avatar = {
  spec: AvatarSpec; key: string;
  /** add this to a scene; feet at y = 0, 1.0 tall, facing +z */
  root: THREE.Group;
  mouth: MouthDriver | null; lipsync: Lipsync;
  /** the mouth calibration of this model (null = no calibrated mouth: the baked ω stays, no states) */
  cal: MouthCalibJson | null;
  /** model-space point -> world (after the current pose) */
  toWorld(p: THREE.Vector3): THREE.Vector3;
  /** sets the flat colour that erases the baked ω (measured from a render by SharedRenderer.measureFill) */
  setFill(c: [number, number, number]): void;
  /** the pose the last update() applied (for tests / the lab read-out) */
  pose: Pose3;
  /** time-driven update: idle + talk sway (level from the lipsync) + the running emote; call once per live frame (t seconds, dt seconds) */
  update(t: number, dt: number): void;
  /** static render for a snapshot: no time dependence, optional forced mouth state and pose */
  freeze(state: MouthState, pose?: Pose3): void;
  trigger(e: Emote, t: number): void;
  setColour(c: MemberColorId): void;
  triangles: number; textures: number;
  dispose(): void;
};

let mouthTable: Promise<MouthTable> | null = null;
export const loadMouthTable = (url = CHAT3D_ASSETS.mouth) => (mouthTable ??= fetch(url).then((r) => (r.ok ? (r.json() as Promise<MouthTable>) : ({} as MouthTable))).catch(() => ({}) as MouthTable));

export async function loadAvatar(spec: AvatarSpec, o: { animalBase?: string; humanBase?: string; mouthUrl?: string; mouth?: boolean; phase?: number } = {}): Promise<Avatar> {
  const table = await loadMouthTable(o.mouthUrl); const useMouth = o.mouth !== false;
  const model = new THREE.Group(); let tri = 0; let ntex = 0; let setCol: (c: MemberColorId) => void = () => {}; let mat: THREE.ShaderMaterial; let human: Human3d | null = null; let dispose = () => {};
  if (spec.kind === 'human') {
    human = await loadHuman3d(o.humanBase ?? CHAT3D_ASSETS.human);
    const hs = (c: MemberColorId): HumanSpec => ({ skin: spec.skin ?? 3, hair: spec.hair === undefined ? { id: 'short', c: 2 } : spec.hair, beard: null, cover: null, ears: spec.ears === undefined ? 'dog' : spec.ears, contour: 'round', color: c, look: null });
    await human.setSpec(hs(spec.color)); model.add(human.root); mat = human.material; tri = human.stats().triangles; ntex = 9;
    setCol = (c) => void human!.setSpec(hs(c)); dispose = () => human!.dispose();
  } else {
    const p = await animalProto(spec.kind, o.animalBase ?? CHAT3D_ASSETS.animal);
    const geom = p.mesh.geometry; const material = createAnimalMaterial({ map: p.map, maskA: p.maskA, maskB: p.maskB, maskC: p.maskC, stats: p.stats, outline: p.outline });
    const mesh = new THREE.Mesh(geom, material); model.add(mesh); mat = material; tri = p.triangles; ntex = 4;
    setCol = (c) => material.setTints(tintsOf(spec.kind as ProfileAnimalId, c)); setCol(spec.color); dispose = () => material.dispose();
  }
  const cal = table[spec.kind]; let driver: MouthDriver | null = null; let decalRef: ReturnType<typeof installMouth> | null = null;
  if (useMouth && cal) { const decal = installMouth(mat, cal); decalRef = decal; driver = new MouthDriver(decal);
    // the human's mouth ink follows the skin tone like the baked one does (dark tones get a LIGHTER mouth colour, palette.mouthOf), the animals keep the baked ink colour measured at calibration
    if (spec.kind === 'human') { const m = lchToSrgb(mouthOf(SKIN[spec.skin ?? 3])); decal.setColours({ ink: [m[0], m[1], m[2]] }); } }
  model.position.y = -NECK_Y; const pivot = new THREE.Group(); pivot.position.y = NECK_Y; pivot.add(model); const root = new THREE.Group(); root.add(pivot);
  const lipsync = new Lipsync(); let emote: { kind: Emote; t0: number } | null = null; 
  const avatar: Avatar = {
    spec, key: JSON.stringify(spec), root, mouth: driver, lipsync, cal: cal ?? null, toWorld: (p) => { root.updateMatrixWorld(true); return model.localToWorld(p.clone()); }, setFill: (c) => decalRef?.setColours({ flat: c }), pose: add3(idle3(0), talk3(0, 0)), triangles: tri, textures: ntex,
    update(t, dt) {
      const em = emote ? emote3(emote.kind, t - emote.t0) : null; if (em && t - emote!.t0 > em.dur) emote = null;
      let pose = add3(idle3(t, o.phase ?? 0), talk3(t, lipsync.level)); if (em) pose = add3(pose, em.pose);
      avatar.pose = pose; applyPose(root, pivot, pose);
      driver?.set(em?.mouth ?? lipsync.state); driver?.update(dt);
    },
    freeze(state, pose) { const p = pose ?? add3(idle3(0), { x: 0, y: 0, rot: 0, sx: 1, sy: 1, pitch: 0, yaw: 0 }); avatar.pose = p; applyPose(root, pivot, p); if (driver) { driver.w = [state === 'closed' ? 1 : 0, state === 'small' ? 1 : 0, state === 'wide' ? 1 : 0, state === 'smile' ? 1 : 0]; driver.set(state); driver.update(0); } },
    trigger(e, t) { emote = { kind: e, t0: t }; },
    setColour(c) { avatar.spec = { ...avatar.spec, color: c }; setCol(c); },
    dispose() { dispose(); },
  };
  return avatar;
}
function applyPose(root: THREE.Group, pivot: THREE.Group, p: Pose3) {
  // x / y / squash act on the whole figure from its feet (as in 2D); roll (rot > 0 = clockwise on screen) is a HEAD tilt about the neck: the 2D chat rolls the whole picture about the feet, which in a head / bust crop would swing the face sideways
  root.position.set(p.x, p.y, 0); root.scale.set(p.sx, p.sy, p.sx);
  pivot.rotation.set(p.pitch, p.yaw, -p.rot, 'YXZ');
}
