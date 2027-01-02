import * as THREE from 'three';
import { createRider, type Rider, type Mount } from '@/lib/rider/rider';
import { createWhaleMount } from '@/lib/rider/neptuneWhaleMount';
import { attachGlasses } from '@/lib/rider/glasses';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { RIDER_H } from '@/lib/neptune/config';

/**
 * The Neptune vehicle = the WHALE BATI (owner 2027-01-02, sheet neptV1 top-left): the pink jelly Bati as a round chubby whale (lib/rider/neptuneWhaleMount.ts: the Tripo model when public/neptune/whale.glb exists, a procedural stand-in
 * with a waving tail until then), the Bati sunglasses (GLASSES_TUNE.whale) and the user's CURRENT animal seated on its back by the existing rider code (Pluto's penguin is the pattern). Bob / squash / tail come from the mount's tick.
 */
export type WhaleBati = {
  root: THREE.Group; rider: Rider | null; ready: Promise<boolean>; kind(): 'glb' | 'standin' | 'loading'; hasGlasses(): boolean;
  lean(rad: number): void; update(dt: number): void; tris(): number; dispose(): void;
};
/** the Tripo body reads grey-lilac under the cool sea light: lift it toward the painted rose-pink with a soft pink self-colour through its own texture (no glow, no bloom) */
function pinken(meshes: THREE.Mesh[]): void { for (const m of meshes) { const mt = m.material as THREE.MeshStandardMaterial; if (!mt.isMeshStandardMaterial || !mt.map) continue; mt.emissive = new THREE.Color('#ff9fbd'); mt.emissiveMap = mt.map; mt.emissiveIntensity = 0.55; mt.roughness = Math.min(mt.roughness, 0.6); mt.needsUpdate = true; } }
const glassesOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('glasses') !== '0';
export function loadWhaleBati(animal: ProfileAnimalId, colour: MemberColorId, look: LookId | null, noRider = false): WhaleBati {
  const root = new THREE.Group(); root.name = 'whaleBati'; const lean = new THREE.Group(); root.add(lean); lean.scale.setScalar(RIDER_H);
  let kind: 'glb' | 'standin' | 'loading' = 'loading'; let mount: Mount | null = null; let glasses: THREE.Group | null = null;
  const o: WhaleBati = {
    root, rider: null, ready: Promise.resolve(false), kind: () => kind, hasGlasses: () => !!glasses,
    lean(rad) { lean.rotation.z = rad; },
    update(dt) { mount?.bati.tick(dt); o.rider?.update(dt); },
    tris() { let n = 0; root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return Math.round(n); },
    dispose() { o.rider?.dispose(); mount?.bati.dispose(); },
  };
  o.ready = (async () => {
    try { const m = await createWhaleMount(); mount = m; lean.add(m.root); if (m.kind === 'glb') pinken(m.bodyMeshes); kind = m.kind; if (glassesOn()) glasses = attachGlasses(m.root, 'whale', {}, m.bodyMeshes); }
    catch (e) { console.warn('neptune: the whale Bati could not be built', e); return false; }
    if (noRider) return false;
    try { o.rider = await createRider(animal, colour, look, mount, {}); return true; } catch (e) { console.warn('neptune: the rider could not be loaded', e); return false; }
  })();
  return o;
}
