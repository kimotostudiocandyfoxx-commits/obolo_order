import * as THREE from 'three';
import { createRider, type Rider, type Mount } from '@/lib/rider/rider';
import { createPenguinMount } from '@/lib/rider/plutoPenguinMount';
import { attachGlasses } from '@/lib/rider/glasses';
import type { RideTune } from '@/lib/rider/ridePose';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { RIDER_H } from '@/lib/pluto/config';

/**
 * The Pluto vehicle = the PENGUIN BATI (owner 2027-01-01): the pink jelly Bati with a penguin body (lib/rider/plutoPenguinMount.ts: the Tripo model when public/pluto/penguin.glb exists, a procedural stand-in until then), the Bati sunglasses
 * (GLASSES_TUNE.penguin) and the user's CURRENT animal seated on its back by the existing rider code. On foot the animal walks and the penguin waits where it was parked, a little smaller so it fits beside a house (`setRidden(false)`).
 */
export type PenguinBati = {
  root: THREE.Group; rider: Rider | null; ready: Promise<boolean>; kind(): 'glb' | 'standin' | 'loading'; hasGlasses(): boolean;
  setRidden(on: boolean, k: number): void; /** the animal sits somewhere else, in the same pose (a bench: `y` = its seat); the penguin itself stays parked at `park`. null = back to normal */ sitAt(at: { x: number; y: number; z: number; yaw: number } | null, park?: { x: number; y: number; z: number; yaw: number }): void; lean(rad: number): void; update(dt: number): void; tris(): number; dispose(): void;
};
/** sitting on a bench: the knees come forward and the boots hang in front of the seat, the hands rest on the lap */
const BENCH_TUNE = { footL: [0.1, 0.34] as [number, number], footR: [-0.1, 0.34] as [number, number], footDy: -0.17, poleL: [0.12, 0.9, 1] as [number, number, number], poleR: [-0.12, 0.9, 1] as [number, number, number], arm: 0.34, elbow: 0.5, armIn: 0.22, lean: 0.02, hemLift: 0.7, tailLift: 0.6 };
const glassesOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('glasses') !== '0';
export function loadPenguinBati(animal: ProfileAnimalId, colour: MemberColorId, look: LookId | null, noRider = false): PenguinBati {
  const root = new THREE.Group(); root.name = 'penguinBati'; const lean = new THREE.Group(); root.add(lean); lean.scale.setScalar(RIDER_H);
  let kind: 'glb' | 'standin' | 'loading' = 'loading'; let mount: Mount | null = null; let glasses: THREE.Group | null = null; let parked: THREE.Group | null = null, benched = false, riding: Partial<RideTune> | null = null; const seatP = new THREE.Vector3();
  const o: PenguinBati = {
    root, rider: null, ready: Promise.resolve(false), kind: () => kind, hasGlasses: () => !!glasses,
    setRidden(on, k) { if (o.rider) o.rider.group.visible = on; lean.scale.setScalar(RIDER_H * (on ? 1 : 0.86 + 0.14 * k)); },
    sitAt(at, park) {
      const on = !!at && !!mount && !!o.rider; if (on !== benched) {
        benched = on; if (!mount) return; const g = o.rider?.group;
        if (on && !parked && g) { const up = g.parent; g.removeFromParent(); const body = mount.root.clone(true); up?.add(g); parked = new THREE.Group(); parked.scale.setScalar(RIDER_H * 0.86); parked.add(body); root.parent?.add(parked); }
        if (o.rider) { riding ??= { ...o.rider.tune }; Object.assign(o.rider.tune, riding, on ? BENCH_TUNE : {}); }
        for (const m of mount.bodyMeshes) m.visible = !on; if (glasses) glasses.visible = !on; if (parked) parked.visible = on;
      }
      if (!on || !at || !mount) return; o.rider!.group.visible = true; lean.scale.setScalar(RIDER_H); root.rotation.y = at.yaw; root.position.set(at.x, 0, at.z); root.updateMatrixWorld(true); mount.seatNode.getWorldPosition(seatP); root.position.set(at.x * 2 - seatP.x, at.y - seatP.y, at.z * 2 - seatP.z); if (parked && park) { parked.position.set(park.x, park.y, park.z); parked.rotation.y = park.yaw; }
    },
    lean(rad) { lean.rotation.z = rad; },
    update(dt) { mount?.bati.tick(dt); o.rider?.update(dt); },
    tris() { let n = 0; root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return Math.round(n); },
    dispose() { parked?.removeFromParent(); o.rider?.dispose(); mount?.bati.dispose(); },
  };
  o.ready = (async () => {
    try { const m = await createPenguinMount(); mount = m; lean.add(m.root); kind = m.kind; if (glassesOn()) glasses = attachGlasses(m.root, 'penguin', {}, m.bodyMeshes); }
    catch (e) { console.warn('pluto: the penguin Bati could not be built', e); return false; }
    if (noRider) return false;
    try { o.rider = await createRider(animal, colour, look, mount, {}); return true; } catch (e) { console.warn('pluto: the rider could not be loaded', e); return false; }
  })();
  return o;
}
