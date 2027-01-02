// THE ONE 3D ANIMAL LOADER (CONSISTENCY-PLAN §3.1 item 4, W1-a). Merge of the old `animal3d/loadAnimal.ts` (fitting room, labs) and `chat3d/avatar.ts animalProto` (chat stage).
// One prototype per animal (geometry, skin weights, 4 textures, stats, look overlays: fetched ONCE, shared); every avatar is an INSTANCE with its OWN skeleton clone and its OWN material
// (own colour / look / mouth weights) that shares the textures. Callers: fitting room, chat stage, thumbnails (avatarThumb), and Moon / Jupiter / Mercury (later lanes).
// Model convention (scripts/profileart/a3d-process.mjs): feet on y = 0, 1.0 unit tall, centred on x/z, facing +z.
// Kazari (hair / caps): RESERVED, not loaded yet (owner D2). `attach(obj, 'head')` is the hook a later kazari lane uses.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { hem3dOf, tints3dOf } from '@/lib/profile/recolourAnimal';
import { DEFAULT_ROBE, isRobeId, type RobeId } from '@/lib/profile/robePattern';
import { LOOK_IDS, recolourTintsFor, resolveTint, type LookId } from '@/lib/profile/looksOverlay';
import { createAnimalMaterial, REGION_NAMES, type Tint } from '@/lib/animal3d/animalMaterial';
import { createRigPlayer, type RigPlayer } from '@/lib/animal3d-rig/rigPlayer';
import type { ClipName, EmoteName, PlayOpts } from '@/lib/animal3d-rig/locomotion';
import type { BoneName, GaitTune } from '@/lib/animal3d-rig/skeleton';

export const ANIMAL3D_BASE = '/animal3d';
type StatsFile = { stats: Record<string, Tint>; outline?: { lo: number; hi: number }; grade?: { L: number; C: number; h?: number }; v3?: number };
type LooksFile = { blushFur?: Tint | null; looks: Record<string, { tint: string | null }> };
type LookTex = { ovA: THREE.Texture | null; ovB: THREE.Texture | null };

/** the shared, read-only part of one animal (never mutate; instances clone the scene) */
export type AnimalProto = {
  animal: ProfileAnimalId; base: string;
  mesh: THREE.Mesh; /** the loaded scene (mesh + bones): cloned per instance */ scene: THREE.Object3D; skinned: boolean; gait?: Partial<GaitTune>;
  map: THREE.Texture; maskA: THREE.Texture; maskB: THREE.Texture; maskC: THREE.Texture;
  stats: (Tint | null)[]; outline?: { lo: number; hi: number }; grade?: { L: number; C: number; h?: number }; /** REBUILD v3 body (bare face, neutral robe): glasses and face marks are parts on the head bone (lib/animal3d/v3), no baked look layers */ v3: boolean; looksMeta: LooksFile | null; triangles: number;
  /** look overlay textures, fetched on first use of a look and shared by every instance */
  lookTex: Partial<Record<LookId, Promise<LookTex>>>;
};

const json = async <T,>(url: string): Promise<T | null> => { try { const r = await fetch(url); return r.ok ? ((await r.json()) as T) : null; } catch { return null; } };
const texLoader = new THREE.TextureLoader();
const loadTex = (url: string) => new Promise<THREE.Texture>((res, rej) => texLoader.load(url, res, undefined, rej));
const protos = new Map<string, Promise<AnimalProto>>();

/** A-pose source bodies (TPOSE-EXPERIMENT.md): public/animal3d-next/<animal>.* (the rig is built from the A-pose mesh, real sleeves / cuffs). `?animalnext=1` forces them, `?animalnext=0` forces the old standing bodies in public/animal3d (fallback);
 *  without the parameter ANIMAL3D_NEXT_DEFAULT decides. No location (unit tests, SSR) = always the old files. The owner releases by hand: flipping the default is one constant. */
export const ANIMAL3D_NEXT = new Set<string>(['wolf', 'dog', 'cat', 'rabbit', 'hamster', 'koala', 'deer', 'fox']);
export const ANIMAL3D_NEXT_DEFAULT = true;
export const animalNextOn = (): boolean => { if (typeof location === 'undefined') return false; if (/[?&]animalnext=1(&|$)/.test(location.search)) return true; if (/[?&]animalnext=0(&|$)/.test(location.search)) return false; return ANIMAL3D_NEXT_DEFAULT; };
/** REBUILD v3 (ANIMAL-RIG.md): public/animal3d-v3/<animal>.* behind `?animalv3=1`, all nine animals; off until the owner approves, the files above stay untouched */
export const animalV3On = (): boolean => typeof location !== 'undefined' && /[?&]animalv3=1(&|$)/.test(location.search);
export const ANIMAL3D_V3 = new Set<string>(['wolf', 'dog', 'cat', 'rabbit', 'hamster', 'koala', 'deer', 'sheep', 'fox']);
const nextBase = (animal: string, base: string) => animalV3On() && ANIMAL3D_V3.has(animal) && base.endsWith('/animal3d') ? `${base}-v3` : (animalNextOn() && ANIMAL3D_NEXT.has(animal) && base.endsWith('/animal3d') ? `${base}-next` : base);

/** the shared prototype of one animal (cached per base url + animal) */
export function loadAnimalProto(animal: ProfileAnimalId, baseIn: string = ANIMAL3D_BASE): Promise<AnimalProto> {
  const base = nextBase(animal, baseIn); const k = `${base}|${animal}`; let p = protos.get(k);
  if (!p) {
    p = (async () => {
      const [stats, looksMeta, gltf, maskA, maskB, maskC] = await Promise.all([
        json<StatsFile>(`${base}/${animal}.stats.json`), base.endsWith('-v3') ? Promise.resolve(null) : json<LooksFile>(`${base}/${animal}.looks.json`),
        new GLTFLoader().loadAsync(`${base}/${animal}.glb`), loadTex(`${base}/${animal}.maskA.png`), loadTex(`${base}/${animal}.maskB.png`), loadTex(`${base}/${animal}.maskC.png`),
      ]);
      if (!stats) throw new Error(`animal3d: no stats for ${animal}`);
      let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh; });
      if (!mesh) throw new Error('animal3d: no mesh');
      const m = mesh as THREE.Mesh; const orig = m.material as THREE.MeshStandardMaterial; const idx = m.geometry.index;
      const gait = (gltf.parser.json as { skins?: { extras?: { gait?: Partial<GaitTune> } }[] }).skins?.[0]?.extras?.gait;
      return { animal, base, mesh: m, scene: gltf.scene, skinned: !!(m as THREE.SkinnedMesh).isSkinnedMesh, gait, map: orig.map!, maskA, maskB, maskC, stats: REGION_NAMES.map((n) => (n === 'fixed' ? null : stats.stats[n] ?? null)), outline: stats.outline, grade: stats.grade, v3: !!stats.v3, looksMeta, triangles: idx ? idx.count / 3 : m.geometry.attributes.position.count / 3, lookTex: {} } satisfies AnimalProto;
    })();
    p.catch(() => protos.delete(k)); // a failed fetch must not poison the cache
    protos.set(k, p);
  }
  return p;
}
/** drops every cached prototype (tests / memory pressure); live instances keep working until disposed */
export function disposeAnimalProtos() { for (const p of protos.values()) void p.then((x) => { x.mesh.geometry.dispose(); x.map.dispose(); x.maskA.dispose(); x.maskB.dispose(); x.maskC.dispose(); }).catch(() => {}); protos.clear(); }

export type AvatarStyle = { colour: MemberColorId; look: LookId | null; robe: RobeId };
export type AvatarModel = {
  animal: ProfileAnimalId;
  /** the figure: add to a scene; 1.0 unit tall, feet on y = 0 (a clone of the prototype scene: own skeleton) */
  root: THREE.Group;
  /** the skinned / plain mesh of this instance */
  mesh: THREE.Mesh;
  material: ReturnType<typeof createAnimalMaterial>;
  /** switch the member colour, the look and the robe pattern (classic | whitish | ombre | deep | midnight; absent / unknown = classic) without rebuilding (the look textures are fetched on first use); resolves when the look is ready. */
  setStyle(colour: MemberColorId, look?: LookId | null, robe?: string | null): Promise<void>;
  /** the last style handed to setStyle */
  style: AvatarStyle;
  triangles: number; skinned: boolean;
  /** the skeleton player (null for an unskinned model): bones by name, kazari attach point, the gait */
  rig: RigPlayer | null;
  play(clip: ClipName, o?: PlayOpts): void; setMoveSpeed(v: number): void; update(dt: number): void; emote(name: EmoteName): void;
  /** re-parents a hair / cap (kazari, reserved) under a bone */
  attach(obj: THREE.Object3D, bone: BoneName): void;
  dispose(): void;
};


/** a new avatar of a loaded prototype: own skeleton + own material, shared geometry and textures */
export function instantiateAvatar(p: AnimalProto): AvatarModel {
  const sc = cloneSkinned(p.scene) as THREE.Group; let m: THREE.Mesh | null = null; sc.traverse((ob) => { if ((ob as THREE.Mesh).isMesh && !m) m = ob as THREE.Mesh; });
  const mesh = m as unknown as THREE.Mesh;
  const material = createAnimalMaterial({ map: p.map, maskA: p.maskA, maskB: p.maskB, maskC: p.maskC, stats: p.stats, outline: p.outline, grade: p.grade });
  mesh.material = material;
  const rig = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? createRigPlayer(mesh as THREE.SkinnedMesh, p.gait) : null;
  const getLook = (l: LookId) => (p.lookTex[l] ??= Promise.all([loadTex(`${p.base}/${p.animal}.look-${l}.A.png`).catch(() => null), p.looksMeta?.looks[l]?.tint ? loadTex(`${p.base}/${p.animal}.look-${l}.B.png`).catch(() => null) : Promise.resolve(null)]).then(([ovA, ovB]) => ({ ovA, ovB })));
  let stamp = 0;
  const model: AvatarModel = {
    animal: p.animal, root: sc, mesh, material, triangles: p.triangles, skinned: !!rig, rig, style: { colour: 'sakura', look: null, robe: DEFAULT_ROBE },
    async setStyle(colour, look = null, robeIn = null) {
      // robe pattern (lib/profile/robePattern, the robe lane): the tints of the pattern + the ombre hem uniform; unknown id = classic
      const robe: RobeId = isRobeId(robeIn) ? robeIn : DEFAULT_ROBE;
      const my = ++stamp; const tints = tints3dOf(p.animal, colour, robe); model.style = { colour, look: look && LOOK_IDS.includes(look) ? look : null, robe }; material.setRobeHem(hem3dOf(p.animal, colour, robe));
      if (p.v3 || !look || !LOOK_IDS.includes(look)) { material.setTints(tints); material.setLook(null); return; }
      const tx = await getLook(look); if (my !== stamp) return;
      const rt = recolourTintsFor(p.animal, look, tints);
      // blush-off looks: the blush region takes the fur colour measured on THIS model (the 2D constant is the painting's fur, Tripo's re-bake is lighter / different)
      const bf = p.looksMeta?.blushFur;
      if (bf && rt[7] && tints[7] && (rt[7].L !== tints[7].L || rt[7].C !== tints[7].C || rt[7].h !== tints[7].h)) rt[7] = bf;
      material.setTints(rt);
      const byName: Record<string, Tint> = {}; REGION_NAMES.forEach((n, i) => { const t = tints[i]; if (t) byName[n] = t; });
      const tn = p.looksMeta?.looks[look]?.tint; material.setLook({ ovA: tx.ovA, ovB: tx.ovB, tint: tn ? resolveTint(tn, byName) : null });
    },
    play: (c, op) => rig?.play(c, op), setMoveSpeed: (v) => rig?.setMoveSpeed(v), update: (dt) => rig?.update(dt), emote: (n) => rig?.emote(n),
    attach: (obj, bone) => rig?.attach(obj, bone),
    dispose() { material.dispose(); rig?.skeleton.dispose(); },
  };
  return model;
}

/** instantiateAvatar + the parts of a v3 body (glasses, face marks: flag ?animalv3=1), for the callers that hold the prototype themselves (chat) */
export async function newAvatar(p: AnimalProto): Promise<AvatarModel> { const m = instantiateAvatar(p); if (p.v3) await (await import('@/lib/animal3d/v3/installV3')).installV3(m); return m; }

/** load (or reuse) the prototype and make one avatar; optionally apply a style at once. THE entry point for every screen. */
export async function loadAvatarModel(animal: ProfileAnimalId, o: { base?: string; style?: { colour: MemberColorId; look?: LookId | null; robe?: string | null } } = {}): Promise<AvatarModel> {
  const model = await newAvatar(await loadAnimalProto(animal, o.base));
  if (o.style) await model.setStyle(o.style.colour, o.style.look ?? null, o.style.robe ?? null);
  return model;
}
