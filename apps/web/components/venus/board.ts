import * as THREE from 'three';
import { createRider, type Rider } from '@/lib/rider/rider';
import { createVenusCloudMount } from '@/lib/rider/venusCloudMount';
import type { Mount } from '@/lib/rider/rider';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { RIDER_H } from '@/lib/venus/config';
import { attachGlasses } from '@/lib/rider/glasses';

/**
 * The Venus BOARD = the old cloud-bodied Venus Bati (public/lab/planet-mini/venus-cloud.glb, its sculpted face, belt and blue gem; owner 2027-01-01 chose it), as the rider mount 'venuscloud' (lib/rider/venusCloudMount.ts):
 * the body is turned so its face looks along the travel direction, the user's CURRENT animal sits in the cloud facing the same way (the existing rider code: createRider, seatedSkin, pose, Bati glasses GLASSES_TUNE 'venuscloud').
 * While the animal is on foot the Bati stays as a companion (`setRidden(false)`: the rider is hidden, the Bati shrinks and trails). Its own painted colours are kept (no cream tint).
 */
export type CloudBoard = {
  root: THREE.Group; rider: Rider | null; ready: Promise<boolean>; kind(): 'glb' | 'placeholder' | 'loading';
  /** the animal is on the board (rider shown, full size) or on foot (rider hidden, the Bati a smaller companion) */
  hasGlasses(): boolean; setRidden(on: boolean, k: number): void; lean(rad: number): void;
  update(dt: number, speed: number): void; tris(): number; dispose(): void;
};
const glassesOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('glasses') !== '0';
export function loadCloudBoard(animal: ProfileAnimalId, colour: MemberColorId, look: LookId | null, noRider = false): CloudBoard {
  const root = new THREE.Group(); root.name = 'cloudBoard'; const lean = new THREE.Group(); root.add(lean); lean.scale.setScalar(RIDER_H);
  let kind: 'glb' | 'placeholder' | 'loading' = 'loading'; let mount: Mount | null = null; let glasses: THREE.Group | null = null;
  const o: CloudBoard = {
    root, rider: null, ready: Promise.resolve(false), kind: () => kind,
    setRidden(on, kk) { if (o.rider) o.rider.group.visible = on; lean.scale.setScalar(RIDER_H * (on ? 1 : 0.55 + 0.45 * kk)); },
    lean(rad) { lean.rotation.z = rad; },
    update(dt, _speed) { mount?.bati.tick(dt); o.rider?.update(dt); },
    hasGlasses: () => !!glasses,
    tris() { let n = 0; root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return Math.round(n); },
    dispose() { o.rider?.dispose(); mount?.bati.dispose(); },
  };
  o.ready = (async () => {
    try {
      mount = await createVenusCloudMount(); lean.add(mount.root); kind = 'glb'; for (const b of mount.bodyMeshes ?? []) for (const q of Array.isArray(b.material) ? b.material : [b.material]) { const c = (q as THREE.MeshStandardMaterial).color; c?.multiply(new THREE.Color().setRGB(1.3, 1.27, 1.36)); } // whipped cream, not beige: the scene's warm light alone greyed the painted cloud
      if (glassesOn()) glasses = attachGlasses(mount.root, 'venuscloud', {}, mount.bodyMeshes); // the Bati's sunglasses on its sculpted eyes (GLASSES_TUNE 'venuscloud'); ?glasses=0 turns them off
    } catch (e) { console.warn('venus: the Bati GLB could not be loaded', e); kind = 'placeholder'; return false; }
    if (noRider) return false;
    try { o.rider = await createRider(animal, colour, look, mount, {}); return true; } catch (e) { console.warn('venus: the rider could not be loaded', e); return false; }
  })();
  return o;
}
