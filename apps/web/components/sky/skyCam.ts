import { paritySpeed } from '@/lib/sky/field';

/**
 * The sky camera rig and the cruise speed (sky exploration), split from SkyCanvas so the lab shell can use them without loading the
 * three.js renderer (audit #10: SkyCanvas and IslandLab are loaded only when the sky / an island opens).
 */
/** heights: cloud sea 0, island tops, the flier */
export const ISLAND_TOP = 22;
export const FLY_Y = 120;
export const QV = (k: string, d: number) => Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : '') || d;
export const PITCH = (QV('skypitch', 56) * Math.PI) / 180;
export const DIST = QV('skydist', 76);
/** a wider lens than the meadow's: the portrait screen must hold several islands across (client R119: islands one after another) */
export const FOV = QV('skyfov', 48);
export const AHEAD = 16;
/** the camera looks at a point this far below the flier (so the figure sits low on the screen, in the thumb zone) */
export const DROP = 16;
/** see SkyState.look: how far north of the flier the island plane shows under it on the screen (at cruise) */
export function skyLook(y = ISLAND_TOP) {
  const fy = FLY_Y - DROP, camY = fy + Math.sin(PITCH) * DIST, camZ = -AHEAD + Math.cos(PITCH) * DIST;
  const t = (camY - y) / (camY - FLY_Y);
  return camZ * (t - 1);
}
/** the sky's cruise speed: the islands scroll across the screen as fast as the meadow's ground does at its default 2x speed (7.5 x 2
 *  units/s seen from 30 units away); here the island plane is ~170 units from the camera. Capped for comfort; reduced motion 70 %. */
export function skyCruise() {
  const camY = FLY_Y - DROP + Math.sin(PITCH) * DIST;
  const slant = (camY - ISLAND_TOP) / Math.sin(PITCH);
  const calm = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return paritySpeed(15, 30, slant, QV('skyspeedcap', 110)) * (calm ? 0.7 : 1) * QV('skyspeed', 1);
}
