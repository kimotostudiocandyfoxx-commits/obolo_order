import * as THREE from 'three';
import { createDeparture, type Departure } from '@/components/meadow/rocketDeparture';
import { createLanding, type Landing, type LandingSpec } from '@/components/meadow/rocketLanding';
import { ARRIVE_KEY, arrivalArm, arrivalTakeOnce } from '@/lib/moon3d/arrival';
import { DEFAULT_PALETTE, arrivalSet } from '@/lib/moon3d/brushCover';
import type { Destination } from '@/lib/moon3d/destinations';
import { planetOf } from '@/lib/planet/planets';
import { landingKey, landsByRocket, rocketFrame, toLocal, toWorld } from '@/lib/planet/plaza/rocketSite';

/**
 * ROCKET ARRIVAL AND DEPARTURE for a planet with its own 3D scene: Jupiter's, in the planet's size (lib/planet/plaza/rocketSite.ts).
 *   const rocket = createPlazaRocket({ planet: 'uranus', scene, camera, renderer, figH: RIDER_H, site: { x: -9, z: 16 }, spec: avatar, reduced, place: (x, z) => { ride.x = x; ride.z = z; } });
 *   every frame after the camera is set:  rocket.frame(dt);   hide the rider while rocket.riderHidden();   take no touches while rocket.busy();
 *   the destination card's のる:            rocket.depart(destination, { x: ride.x, z: ride.z });
 * The landing plays by itself when the Moon left its note (or ?rocketarrive=1; ?rocketarrive=0 = never). The page also needs <BrushArrival planet="…" /> (components/moon3d), which lifts the brush cover.
 */
export type PlazaRocketOpts = {
  planet: string; scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; /** the animal's height here */ figH: number; /** free ground in front of MY place where the rocket stands */ site: { x: number; z: number };
  spec: LandingSpec | null; reduced: boolean; /** moves the (hidden) rider with the walking animal, so the camera follows */ place: (x: number, z: number) => void;
  /** keeps a departing rocket on free ground (rim, buildings) */ clamp?: (x: number, z: number) => { x: number; z: number }; /** the full-screen brush cover in this planet's own wipe colours instead of the destination's */ ownCover?: boolean; /** QA: do not leave the page */ stay?: boolean;
};
export type PlazaRocket = { frame(dt: number): void; busy(): boolean; riderHidden(): boolean; depart(dest: Destination, from: { x: number; z: number }): boolean; state(): { landing: ReturnType<Landing['state']> | null; departure: ReturnType<Departure['state']> | null }; dispose(): void };
export function createPlazaRocket(o: PlazaRocketOpts): PlazaRocket {
  const f = rocketFrame(o.figH, o.site), group = new THREE.Group(); group.name = 'plazaRocket'; group.position.set(f.dx, 0, f.dz); group.scale.setScalar(f.k); o.scene.add(group);
  const things: { dispose(): void }[] = [], keep = <T extends { dispose(): void }>(x: T): T => { things.push(x); return x; }, host = group as unknown as THREE.Scene; // the two plays only add to and remove from it
  const clip = o.renderer.localClippingEnabled; o.renderer.localClippingEnabled = true; const place = (x: number, z: number) => { const w = toWorld(f, x, z); o.place(w.x, w.z); }; const pal = [...planetOf(o.planet).paint.wipe];
  let landing: Landing | null = null, leaving: Departure | null = null; const cp = new THREE.Vector3(), at = new THREE.Vector3(), look = new THREE.Vector3();
  const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('rocketarrive'); let note: ReturnType<typeof arrivalTakeOnce> = null; try { note = arrivalTakeOnce(window.sessionStorage, Date.now(), landingKey(o.planet)); } catch { /* no storage */ }
  if (q !== '0' && (q === '1' || note)) landing = createLanding({ scene: host, keep, cam: o.camera, spec: note?.spec ?? o.spec, reduced: o.reduced, place, showHero: () => undefined });
  const local = () => cp.copy(o.camera.position).sub(group.position).divideScalar(f.k);
  return {
    frame(dt) {
      if (landing) { landing.frame(dt, local()); if (!landing.busy()) { landing.dispose(); landing = null; } }
      if (!leaving) return; leaving.frame(dt, local());
      // the launch looks after the rocket: it moves a copy of the camera in its own space
      o.camera.getWorldDirection(look); at.copy(local()); look.add(at); const a0 = at.clone(), l0 = look.clone(); leaving.camera(at, look);
      if (!at.equals(a0) || !look.equals(l0)) { o.camera.position.copy(at.multiplyScalar(f.k).add(group.position)); o.camera.lookAt(look.multiplyScalar(f.k).add(group.position)); o.camera.updateMatrixWorld(); }
      if (!leaving.busy()) { leaving.dispose(); leaving = null; }
    },
    busy: () => !!landing || !!leaving, riderHidden: () => !!landing?.heroHidden() || !!leaving,
    depart(dest, from) {
      if (landing || leaving) return false;
      leaving = createDeparture({
        scene: host, keep, cam: o.camera, spec: o.spec, reduced: o.reduced, dest, hero: toLocal(f, from.x, from.z), place, palette: pal, cover: o.ownCover ? pal : undefined, clamp: o.clamp ? (x, z) => { const w = toWorld(f, x, z), c = o.clamp!(w.x, w.z); return toLocal(f, c.x, c.z); } : undefined,
        navigate: (d, palette) => {
          if (o.stay) return false;
          try {
            if (!arrivalSet(window.sessionStorage, d.id, palette.length >= 5 ? palette : DEFAULT_PALETTE)) return false; const s = o.spec?.animal ? { animal: o.spec.animal, colour: o.spec.colour ?? 'sakura', look: o.spec.look ?? null, robe: o.spec.robe ?? null } : null;
            if (d.id === 'moon' || landsByRocket(d.id)) arrivalArm(window.sessionStorage, o.planet, Date.now(), d.id === 'moon' ? ARRIVE_KEY : landingKey(d.id), s);
            window.location.assign(d.id === 'moon' && window.location.pathname.startsWith('/lab/') ? '/lab/moon3d' : d.arriveRoute ?? d.route); return true;
          } catch { return false; }
        },
      });
      return true;
    },
    state: () => ({ landing: landing?.state() ?? null, departure: leaving?.state() ?? null }),
    dispose() { landing?.dispose(); leaving?.dispose(); landing = leaving = null; o.scene.remove(group); things.forEach((t) => t.dispose()); o.renderer.localClippingEnabled = clip; },
  };
}
