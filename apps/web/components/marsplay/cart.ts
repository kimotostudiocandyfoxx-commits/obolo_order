import * as THREE from 'three';
import { createRider, type Rider } from '@/lib/rider/rider';
import { createCartMount, type CartMount } from '@/lib/rider/marsCartMount';
import { attachGlasses } from '@/lib/rider/glasses';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { RIDER_H } from '@/lib/marsplay/config';

/** the ride of My Mars: the popcorn cart Bati (lib/rider/marsCartMount.ts) with the user's CURRENT animal in the popcorn. On foot the cart waits beside its rider, a little smaller */
export type CartRide = { root: THREE.Group; rider: Rider | null; ready: Promise<boolean>; setRidden(on: boolean, k: number): void; lean(rad: number): void; update(dt: number, camera: THREE.Camera): void; dispose(): void };
export function loadCart(animal: ProfileAnimalId, colour: MemberColorId, look: LookId | null, noRider = false): CartRide {
  const root = new THREE.Group(); root.name = 'cartBati'; const lean = new THREE.Group(); root.add(lean); lean.scale.setScalar(RIDER_H); let mount: CartMount | null = null;
  const o: CartRide = {
    root, rider: null, ready: Promise.resolve(false), setRidden(on, k) { if (o.rider) o.rider.group.visible = on; lean.scale.setScalar(RIDER_H * (on ? 1 : 0.72 + 0.28 * k)); }, lean(rad) { lean.rotation.z = rad; },
    update(dt, camera) { if (o.rider) o.rider.update(dt); else mount?.bati.tick(dt); mount?.look(camera); }, dispose() { o.rider?.dispose(); mount?.bati.dispose(); },
  };
  o.ready = (async () => { try { mount = await createCartMount(); lean.add(mount.root); root.updateMatrixWorld(true); attachGlasses(mount.root, mount.form, {}, mount.bodyMeshes); if (noRider) return true; o.rider = await createRider(animal, colour, look, mount, {}); o.rider.update(1 / 60); mount.fit(o.rider); return true; } catch (e) { console.warn('mars: the cart Bati or its rider could not be built', e); return false; } })(); return o;
}
