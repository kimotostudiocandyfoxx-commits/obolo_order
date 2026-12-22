import { HERO_H } from './feel';

/**
 * THE MOON ROCKET (owner's concept 1, the chubby pastel rocket on its quilted launch pad with three cloud puffs): a decoration in the plaza at the LEFT of the sofa as the default first-view camera
 * sees it (the summon pad is diagonally right). Non-interactive for now: it is a solid (the hero walks round it), it idles with a tiny wobble, nothing else. ?rocket=0 turns it off.
 * The model (public/lab/moon/rocket.glb, scripts/moonassets/rocket-process.mjs) is 1.0 tall with its origin at the centre of the pad's bottom; the plaza scales it by `h`.
 * Pure helpers here (tested); the look and the loading are components/moon3d/rocketModel.ts.
 */
/** ?rocket=0 = off; default on */
export const rocketOn = (q: string | null) => q !== '0';
/**
 * where it stands (avatar heights; +x is the camera's right, +z toward the camera) and how tall it is (avatar heights, pad included).
 * WIDE screens (landscape, tablets): well LEFT of the sofa, outside the cloud ring, about 1.9 times the hero: a landmark that does not take the sofa's place.
 * PORTRAIT (a phone sees only about 2 heights across, panned right for the summon pad, so anything left of the sofa is off screen): the same left side but pulled in to the front-left corner
 * of the ring, so its right half shows at the screen's left edge, below the sofa's bed (the sofa itself stays clear), a little smaller (1.6).
 */
export type RocketPlace = { x: number; z: number; h: number };
export const ROCKET_WIDE: RocketPlace = { x: -3.3, z: 2.3, h: 1.9 };
export const ROCKET_PORTRAIT: RocketPlace = { x: -0.45, z: 3.1, h: 1.6 };
export const ROCKET = {
  /** the pad + clouds footprint radius, in model units (the model is 1.0 tall) */
  footR: 0.44,
  /** the angle (rad) the porthole is off the model's +z axis (it faces +z, 9 degrees toward +x) */
  portholeRad: 0.156,
  /** the model's pad top (model units): the wobble pivots here, so the feet never leave the pad */
  padTopY: 0.17,
};
/** ?rocketat=x,z[,h] overrides the place for every screen (a test / tuning hook); null = the screen's own */
export function rocketOverrideFrom(q: string | null): RocketPlace | null {
  const n = (q ?? '').split(',').map(Number);
  if (n.length >= 2 && n.slice(0, 2).every(Number.isFinite)) return { x: n[0], z: n[1], h: Number.isFinite(n[2]) && n[2] > 0 ? n[2] : ROCKET_WIDE.h };
  return null;
}
export const rocketPlaceFor = (portrait: boolean, override: RocketPlace | null = null): RocketPlace => override ?? (portrait ? ROCKET_PORTRAIT : ROCKET_WIDE);
/** the walk collider radius round the rocket's centre (avatar heights): the pad's footprint plus the walker's own radius */
export const rocketColliderR = (p: RocketPlace, walkerR: number) => p.h * ROCKET.footR * 0.92 + walkerR;
/** the collider in Jupiter units, the shape walk.ts / the chat camera read (lib/meadow/world.ts Solid) */
export const rocketSolid = (p: RocketPlace, walkerR: number) => ({ x: p.x * HERO_H, z: p.z * HERO_H, yaw: 0, half: 0, r: rocketColliderR(p, walkerR) * HERO_H });
/** the yaw (about +y) that turns the porthole toward a point (the default first-view camera): the model's porthole sits `portholeRad` off its +z axis */
export const rocketYawToward = (p: RocketPlace, tx: number, tz: number) => Math.atan2(tx - p.x, tz - p.z) - ROCKET.portholeRad;
/** the default first view's camera position (avatar heights): a portrait screen is panned right (PORTRAIT_PAN), the camera stands 30 Jupiter units back at pitch 33 degrees */
export const DEFAULT_CAM_XZ = { x: 0.9, z: 10.8 };
/** a friend's anchor (Jupiter units, circle radius rad) pushed out of the rocket's footprint plus a margin; `hero` = HERO_H */
export function avoidRocket(ax: number, az: number, rad: number, hero: number, p: RocketPlace, margin = 0.9): { ax: number; az: number } {
  const cx = p.x * hero, cz = p.z * hero, need = p.h * ROCKET.footR * hero + rad + margin;
  const dx = ax - cx, dz = az - cz, d = Math.hypot(dx, dz);
  if (d >= need) return { ax, az };
  const l = d || 1;
  return { ax: cx + (d ? dx / l : 1) * need, az: cz + (d ? dz / l : 0) * need };
}
/**
 * The idle: a very slow, tiny rocking of the rocket on its pad (about 0.5 degree) and a hair of breathing. `t` seconds. Returns the tilt about x / z (rad) and the lift (model units).
 * Two incommensurate slow sines, so it never reads as a loop; reduced motion = 0.
 */
export function rocketIdle(t: number, reduced = false): { rx: number; rz: number; dy: number } {
  if (reduced) return { rx: 0, rz: 0, dy: 0 };
  return { rx: 0.009 * Math.sin(t * 0.9), rz: 0.011 * Math.sin(t * 0.63 + 1.3), dy: 0.0015 * (1 + Math.sin(t * 1.1 + 0.4)) };
}
