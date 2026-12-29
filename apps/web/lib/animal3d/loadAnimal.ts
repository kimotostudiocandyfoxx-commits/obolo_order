// Phase C: load one default-profile animal (public/animal3d/<animal>.glb + masks + look overlays) and switch member colour / look without rebuilding.
// Model convention (scripts/profileart/a3d-process.mjs): ONE mesh, feet on y = 0, 1.0 unit tall (the hero-length unit: scale the group to the plaza's figure height), centred on x/z, facing +z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { tintsOf } from '@/lib/profile/recolourAnimal';
import { DEFAULT_ROBE, robeHem, type RobeId } from '@/lib/profile/robePattern';
import { LOOK_IDS, recolourTintsFor, resolveTint, type LookId } from '@/lib/profile/looksOverlay';
import { createAnimalMaterial, REGION_NAMES, type Tint } from './animalMaterial';
import { createRigPlayer, type RigPlayer } from '@/lib/animal3d-rig/rigPlayer';
import type { ClipName, EmoteName, PlayOpts } from '@/lib/animal3d-rig/locomotion';

export const ANIMAL3D_BASE = '/animal3d';
type StatsFile = { stats: Record<string, Tint>; outline?: { lo: number; hi: number } };
type LooksFile = { blushFur?: Tint | null; looks: Record<string, { tint: string | null }> };
export type Animal3d = {
  animal: ProfileAnimalId;
  /** the figure: add to a scene; 1.0 unit tall, feet on y = 0 */
  root: THREE.Group;
  material: ReturnType<typeof createAnimalMaterial>;
  /** switch the member colour, the look and the robe pattern (robe: classic | whitish | ombre, default classic) (the look textures are fetched on first use); resolves when the look is ready */
  setStyle(colour: MemberColorId, look?: LookId | null, robe?: RobeId): Promise<void>;
  triangles: number;
  /** the skeleton player (null for an unskinned model): bones by name, kazari attach point, the gait */
  rig: RigPlayer | null;
  /** skeletal animation (no-ops without a rig). play('walk' | 'run' | 'turn' | 'idle', { speed, blend }); setMoveSpeed(v) = the world speed in figure heights / s (auto idle / walk / run); update(dt) once per frame */
  play(clip: ClipName, o?: PlayOpts): void; setMoveSpeed(v: number): void; update(dt: number): void; emote(name: EmoteName): void;
  dispose(): void;
};
const json = async <T,>(url: string): Promise<T | null> => { try { const r = await fetch(url); return r.ok ? ((await r.json()) as T) : null; } catch { return null; } };
const texLoader = new THREE.TextureLoader();
const loadTex = (url: string) => new Promise<THREE.Texture>((res, rej) => texLoader.load(url, res, undefined, rej));

export async function loadAnimal3d(animal: ProfileAnimalId, base: string = ANIMAL3D_BASE): Promise<Animal3d> {
  const [stats, looksMeta, gltf, maskA, maskB, maskC] = await Promise.all([
    json<StatsFile>(`${base}/${animal}.stats.json`), json<LooksFile>(`${base}/${animal}.looks.json`),
    new GLTFLoader().loadAsync(`${base}/${animal}.glb`), loadTex(`${base}/${animal}.maskA.png`), loadTex(`${base}/${animal}.maskB.png`), loadTex(`${base}/${animal}.maskC.png`),
  ]);
  if (!stats) throw new Error(`animal3d: no stats for ${animal}`);
  let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh; });
  const skinJson = (gltf.parser.json as { skins?: { extras?: { gait?: Record<string, number> } }[] }).skins?.[0];
  if (!mesh) throw new Error('animal3d: no mesh');
  const m = mesh as THREE.Mesh; const orig = m.material as THREE.MeshStandardMaterial;
  const material = createAnimalMaterial({ map: orig.map!, maskA, maskB, maskC, stats: REGION_NAMES.map((n) => (n === 'fixed' ? null : stats.stats[n] ?? null)), outline: stats.outline });
  orig.dispose(); m.material = material;
  const lookTex: Partial<Record<LookId, Promise<{ ovA: THREE.Texture | null; ovB: THREE.Texture | null }>>> = {};
  const getLook = (l: LookId) => (lookTex[l] ??= Promise.all([loadTex(`${base}/${animal}.look-${l}.A.png`).catch(() => null), looksMeta?.looks[l]?.tint ? loadTex(`${base}/${animal}.look-${l}.B.png`).catch(() => null) : Promise.resolve(null)]).then(([ovA, ovB]) => ({ ovA, ovB })));
  let stamp = 0;
  const setStyle = async (colour: MemberColorId, look: LookId | null = null, robe: RobeId = DEFAULT_ROBE) => {
    const my = ++stamp; const tints = tintsOf(animal, colour, robe); material.setRobeHem(robeHem(tintsOf(animal, colour), robe));
    if (!look || !LOOK_IDS.includes(look)) { material.setTints(tints); material.setLook(null); return; }
    const tx = await getLook(look); if (my !== stamp) return;
    const rt = recolourTintsFor(animal, look, tints);
    // blush-off looks: the blush region takes the fur colour measured on THIS model (the 2D constant is the painting's fur, Tripo's re-bake is lighter / different)
    if (looksMeta?.blushFur && rt[7] && tints[7] && (rt[7].L !== tints[7].L || rt[7].C !== tints[7].C || rt[7].h !== tints[7].h)) rt[7] = looksMeta.blushFur;
    material.setTints(rt);
    const byName: Record<string, Tint> = {}; REGION_NAMES.forEach((n, i) => { const t = tints[i]; if (t) byName[n] = t; });
    const tn = looksMeta?.looks[look]?.tint; material.setLook({ ovA: tx.ovA, ovB: tx.ovB, tint: tn ? resolveTint(tn, byName) : null });
  };
  const idx = m.geometry.index; const triangles = idx ? idx.count / 3 : m.geometry.attributes.position.count / 3;
  const rig = (m as THREE.SkinnedMesh).isSkinnedMesh ? createRigPlayer(m as THREE.SkinnedMesh, skinJson?.extras?.gait) : null;
  return { animal, root: gltf.scene, material, setStyle, triangles, rig, play: (c, o) => rig?.play(c, o), setMoveSpeed: (v) => rig?.setMoveSpeed(v), update: (dt) => rig?.update(dt), emote: (n) => rig?.emote(n), dispose() { m.geometry.dispose(); material.dispose(); maskA.dispose(); maskB.dispose(); maskC.dispose(); orig.map?.dispose(); } };
}
