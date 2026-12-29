import * as THREE from 'three';
import { loadAvatarModel, type AvatarModel } from '@/lib/avatar/load';
import { WalkDriver } from '@/lib/temple/walkRig';
import { avatarSpecOf, type AvatarSpec } from '@/lib/avatar/spec';
import type { LookId } from '@/lib/profile/looksOverlay';
import type { MemberColorId } from '@/lib/planet/memberColor';

/**
 * The animal that walks out of the rocket on the Moon arrival (lib/moon3d/arrival.ts). It is the ONE unified avatar (lib/avatar/load.ts: the user's animal x colour x look x robe, its own skeleton, the rig's
 * walk clips), drawn UNBENT like the plaza's hero group (the plaza places it at the globe bend's y itself). It exists only for the arrival: the plaza's controlled hero is still the Moon figure
 * (CONSISTENCY-PLAN §9: the Moon hero lane is separate), so the hand-off swaps the two under a cloud puff.
 * One skinned draw (~11k triangles) while it shows; nothing is drawn while it is hidden.
 */
export type ArrivalFigure = {
  ready: Promise<boolean>;
  spec: AvatarSpec;
  /** the drawn height in scene units at scale 1 (set by the world once it has measured its hero) */
  put: (x: number, y: number, z: number, yaw: number, scale: number) => void;
  show: (v: boolean) => void;
  shown: () => boolean;
  /** one frame: the ground speed (scene units / s) and yaw drive the rig's gait, and the rig is stepped */
  tick: (dt: number, speed: number, yaw: number) => void;
  /** test read-out */
  info: () => { shown: boolean; clip: string; v: number; omega: number; tris: number; draws: number; x: number; y: number; z: number; yaw: number; scale: number };
  dispose: () => void;
};

export function createArrivalFigure(scene: THREE.Object3D, specIn: { animal?: string | null; colour?: string | null; look?: string | null; robe?: string | null }): ArrivalFigure | null {
  const spec = avatarSpecOf(specIn);
  if (!spec) return null;
  const holder = new THREE.Group(); holder.name = 'moon-arrival-animal'; holder.visible = false; scene.add(holder);
  let model: AvatarModel | null = null, gone = false, scale = 1, want = false;
  const driver = new WalkDriver();
  const ready = loadAvatarModel(spec.animal, { style: { colour: spec.colour as MemberColorId, look: spec.look as LookId, robe: spec.robe ?? null } }).then((m) => {
    if (gone) { m.dispose(); return false; }
    model = m; holder.add(m.root); m.rig?.setMoveSpeed(0); m.update(0.016);
    holder.visible = want;
    return true;
  }).catch((e) => { console.warn('moon arrival: the animal could not be loaded', e); return false; });
  return {
    ready, spec,
    put: (x, y, z, yaw, s) => { holder.position.set(x, y, z); holder.rotation.set(0, yaw, 0); scale = s; holder.scale.setScalar(Math.max(0.001, s)); },
    show: (v) => { want = v; holder.visible = v && !!model; if (!v) { driver.reset(); } },
    shown: () => holder.visible,
    tick: (dt, speed, yaw) => {
      if (!model || !holder.visible) return;
      const d = driver.step(dt, speed, yaw, Math.max(1e-6, scale)), rig = model.rig;
      if (rig) { rig.setTurnRate(d.omega); rig.setMoveSpeed(d.v); rig.loco.v = d.v; }
      model.update(dt);
    },
    info: () => ({ shown: holder.visible, clip: String(model?.rig?.loco.clip ?? ''), v: model?.rig?.loco.v ?? 0, omega: model?.rig?.loco.omega ?? 0, tris: model?.triangles ?? 0, draws: holder.visible ? 1 : 0, x: holder.position.x, y: holder.position.y, z: holder.position.z, yaw: holder.rotation.y, scale }),
    dispose: () => { gone = true; holder.removeFromParent(); model?.dispose(); model = null; },
  };
}
