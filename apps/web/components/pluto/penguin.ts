import * as THREE from 'three';
import { createRider, type Rider, type Mount } from '@/lib/rider/rider';
import { createPenguinMount } from '@/lib/rider/plutoPenguinMount';
import { attachGlasses } from '@/lib/rider/glasses';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { RIDER_H } from '@/lib/pluto/config';

/**
 * The Pluto vehicle = the PENGUIN BATI (owner 2027-01-01): the pink jelly Bati with a penguin body (lib/rider/plutoPenguinMount.ts: the Tripo model when public/pluto/penguin.glb exists, a procedural stand-in until then), the Bati sunglasses
 * (GLASSES_TUNE.penguin) and the user's CURRENT animal seated on its back by the existing rider code. On foot the animal walks and the Bati trails as a smaller companion (`setRidden(false)`).
 */
export type PenguinBati = {
  root: THREE.Group; rider: Rider | null; ready: Promise<boolean>; kind(): 'glb' | 'standin' | 'loading'; hasGlasses(): boolean;
  setRidden(on: boolean, k: number): void; lean(rad: number): void; update(dt: number): void; tris(): number; dispose(): void;
};
const glassesOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('glasses') !== '0';
export function loadPenguinBati(animal: ProfileAnimalId, colour: MemberColorId, look: LookId | null, noRider = false): PenguinBati {
  const root = new THREE.Group(); root.name = 'penguinBati'; const lean = new THREE.Group(); root.add(lean); lean.scale.setScalar(RIDER_H);
  let kind: 'glb' | 'standin' | 'loading' = 'loading'; let mount: Mount | null = null; let glasses: THREE.Group | null = null;
  const o: PenguinBati = {
    root, rider: null, ready: Promise.resolve(false), kind: () => kind, hasGlasses: () => !!glasses,
    setRidden(on, k) { if (o.rider) o.rider.group.visible = on; lean.scale.setScalar(RIDER_H * (on ? 1 : 0.55 + 0.45 * k)); },
    lean(rad) { lean.rotation.z = rad; },
    update(dt) { mount?.bati.tick(dt); o.rider?.update(dt); },
    tris() { let n = 0; root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return Math.round(n); },
    dispose() { o.rider?.dispose(); mount?.bati.dispose(); },
  };
  o.ready = (async () => {
    try { const m = await createPenguinMount(); mount = m; lean.add(m.root); kind = m.kind; if (glassesOn()) glasses = attachGlasses(m.root, 'penguin', {}, m.bodyMeshes); }
    catch (e) { console.warn('pluto: the penguin Bati could not be built', e); return false; }
    if (noRider) return false;
    try { o.rider = await createRider(animal, colour, look, mount, {}); return true; } catch (e) { console.warn('pluto: the rider could not be loaded', e); return false; }
  })();
  return o;
}
