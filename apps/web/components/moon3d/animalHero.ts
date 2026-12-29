import * as THREE from 'three';
import { loadAvatarModel, type AvatarModel } from '@/lib/avatar/load';
import { WalkDriver } from '@/lib/temple/walkRig';
import { avatarSpecOf, type AvatarSpec } from '@/lib/avatar/spec';
import type { LookId } from '@/lib/profile/looksOverlay';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { EmoteName } from '@/lib/animal3d-rig/locomotion';
import type { Avatar } from './avatar';

/**
 * The Moon plaza's figures as the ONE unified 3D animal (CONSISTENCY-PLAN §9, Moon hero lane): `loadAvatarModel(animal, { style })` = the member's animal x colour x look x robe
 * (no kazari for now), its own skeleton + own material on the shared geometry, driven by the rig's idle / walk / run / turn from the plaza's ground speed and yaw
 * (lib/temple/walkRig.ts WalkDriver, the same drive the arrival figure and the temple walker use: speed in figure heights per second, the feet stay planted).
 * Drawn UNBENT in a holder group at the local origin (the feet); the plaza places and turns the group (the globe bend's y, the lean, the sofa's lying pose), exactly as it did for the Moon body.
 * Used for the hero and for the live (near) animal friends; far ones are billboards (animalFriends.ts).
 */
/** the drawn height in scene units at scale 1 (= the Moon hero's own height, `world.heroHeight()` 1.2; the animal's ears are inside the model's 1.0 unit). The arrival used the same number. */
export const HERO_FIG_H = 1.15;
/** the walk / run speeds a forced gait (QA) is played at, in figure heights per second (the Moon's own: 1.74 / 2.67 world units over 1.15) */
export const FORCED_SPEED = { walk: 1.5, run: 2.3 } as const;

export type HeroSpecIn = { animal?: string | null; colour?: string | null; look?: string | null; robe?: string | null };
export type AnimalFig = {
  root: THREE.Group;
  spec: AvatarSpec;
  ready: Promise<boolean>;
  loaded: () => boolean;
  /** one frame: the ground speed (scene units / s), the yaw, the drawn height of the figure in scene units; `idle` holds it standing (lying on the sofa, a held friend) */
  drive: (dt: number, speedU: number, yaw: number, figH: number, o?: { idle?: boolean; forced?: 'idle' | 'walk' | 'run' | null }) => void;
  emote: (n: EmoteName) => boolean;
  /** the head bone's world position + a little above it (name label / bubble anchor): `out` is overwritten */
  headTop: (out: THREE.Vector3) => THREE.Vector3;
  info: () => { clip: string; v: number; omega: number; tris: number; emote: boolean };
  /** QA: the feet's world positions (skeleton bones) + the gait's stance flags and reach errors (foot slide / planting measurement) */
  feet: () => { pos: [number, number, number][]; stance: boolean[]; reachErr: number[] } | null;
  tris: () => number;
  dispose: () => void;
};

/** a figure of the unified animal. The model loads async; `root` is invisible until it has (no popping of a half-built figure). */
export function createAnimalFig(specIn: HeroSpecIn | AvatarSpec): AnimalFig | null {
  const spec = avatarSpecOf(specIn);
  if (!spec) return null;
  const root = new THREE.Group(); root.name = 'animal-fig'; root.visible = false;
  let model: AvatarModel | null = null, gone = false, emoting = 0, lastForced: string | null = null;
  const driver = new WalkDriver();
  const holder = new THREE.Group(); root.add(holder);
  const ready = loadAvatarModel(spec.animal, { style: { colour: spec.colour as MemberColorId, look: spec.look as LookId, robe: spec.robe ?? null } }).then((m) => {
    if (gone) { m.dispose(); return false; }
    model = m; holder.add(m.root); holder.scale.setScalar(HERO_FIG_H);
    m.rig?.setMoveSpeed(0); m.update(0.016); m.root.traverse((o) => { o.frustumCulled = false; });
    root.visible = true;
    return true;
  }).catch((e) => { console.warn('moon3d: the 3D animal could not be loaded', e); return false; });
  const v3 = new THREE.Vector3();
  return {
    root, spec, ready, loaded: () => !!model,
    drive(dt, speedU, yaw, figH, o) {
      const m = model; if (!m) return;
      const rig = m.rig;
      if (rig) {
        const f = o?.forced;
        if (f) { rig.setTurnRate(0); if (f !== lastForced) { if (f === 'idle') rig.play('idle'); else { rig.play(f, { speed: FORCED_SPEED[f], blend: 0.05 }); rig.loco.v = FORCED_SPEED[f]; } } lastForced = f; driver.reset(); }
        else {
          lastForced = null;
          const d = driver.step(dt, o?.idle ? 0 : speedU, yaw, Math.max(1e-6, figH));
          rig.setTurnRate(o?.idle ? 0 : d.omega); rig.setMoveSpeed(d.v); rig.loco.v = d.v; // the world's own ramp is already smooth: the legs follow the ground exactly (no second easing = no sliding)
        }
      }
      if (emoting > 0) emoting -= dt;
      m.update(dt);
    },
    emote: (n) => { if (!model?.rig || emoting > 0) return false; model.emote(n); emoting = n === 'wave' ? 1.6 : 0.9; return true; },
    headTop: (out) => { const m = model; if (!m?.rig) return out.set(0, HERO_FIG_H * 1.02, 0).applyMatrix4(root.matrixWorld); m.rig.bones.head.getWorldPosition(v3); const sc = root.getWorldScale(new THREE.Vector3()).y; return out.copy(v3).addScaledVector(new THREE.Vector3(0, 1, 0), 0.2 * HERO_FIG_H * sc); },
    info: () => ({ clip: String(model?.rig?.loco.clip ?? ''), v: model?.rig?.loco.v ?? 0, omega: model?.rig?.loco.omega ?? 0, tris: model?.triangles ?? 0, emote: emoting > 0 }),
    feet: () => {
      const rig = model?.rig, lp = rig?.loco.lastPose; if (!rig || !lp) return null;
      root.updateMatrixWorld(true);
      return { pos: [rig.bones.footL, rig.bones.footR].map((b) => { const q = b.getWorldPosition(v3.clone()); return [q.x, q.y, q.z] as [number, number, number]; }), stance: [...lp.stance], reachErr: [...lp.reachErr] };
    },
    tris: () => model?.triangles ?? 0,
    dispose() { gone = true; root.removeFromParent(); model?.dispose(); model = null; },
  };
}

/** the plaza hero as an `Avatar` (the interface the world already drives: root / tick / dispose) plus the animal's drive */
export type AnimalHero = Avatar & { fig: AnimalFig; ready: Promise<boolean> };
export function createAnimalHero(spec: HeroSpecIn | AvatarSpec): AnimalHero | null {
  const fig = createAnimalFig(spec);
  if (!fig) return null;
  return { root: fig.root, real: true, setClip: () => {}, tick: () => {}, dispose: () => fig.dispose(), fig, ready: fig.ready };
}
