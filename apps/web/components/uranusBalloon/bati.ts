import * as THREE from 'three';
import { createRider, type Rider } from '@/lib/rider/rider';
import { createUranusMount, uranusBatiFromQuery, type UranusBati } from '@/lib/rider/uranusBatiMount';
import { attachGlasses } from '@/lib/rider/glasses';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { RIDER_H } from '@/lib/uranusBalloon/config';

/** The ride of My Uranus: the spinning top (the owner's pick 2027-01-02; the saucer only with ?bati=saucer) with the user's CURRENT animal on its back. On foot the Bati waits behind, a little smaller. */
type UranusMount = Awaited<ReturnType<typeof createUranusMount>>;
export type UranusRide = { root: THREE.Group; rider: Rider | null; which: UranusBati; ready: Promise<boolean>; kind(): string; setRidden(on: boolean, k: number): void; lean(rad: number): void; update(dt: number): void; dispose(): void };
export function loadRide(animal: ProfileAnimalId, colour: MemberColorId, look: LookId | null, noRider = false): UranusRide {
  const root = new THREE.Group(); root.name = 'uranusBati'; const lean = new THREE.Group(); root.add(lean); lean.scale.setScalar(RIDER_H); let mount: UranusMount | null = null; const which = uranusBatiFromQuery();
  const o: UranusRide = {
    root, which, rider: null, ready: Promise.resolve(false), kind: () => mount?.kind ?? 'loading',
    setRidden(on, k) { if (o.rider) o.rider.group.visible = on; lean.scale.setScalar(RIDER_H * (on ? 1 : 0.6 + 0.4 * k)); }, lean(rad) { lean.rotation.z = rad; },
    update(dt) { if (o.rider) o.rider.update(dt); else mount?.bati.tick(dt); }, dispose() { o.rider?.dispose(); mount?.bati.dispose(); },
  };
  o.ready = (async () => {
    try { mount = await createUranusMount(which); lean.add(mount.root); attachGlasses(mount.root, mount.form, {}, mount.bodyMeshes); } catch (e) { console.warn('uranus: the Bati could not be built', e); return false; }
    if (noRider) return false; try { o.rider = await createRider(animal, colour, look, mount, {}); return true; } catch (e) { console.warn('uranus: the rider could not be loaded', e); return false; }
  })(); return o;
}
