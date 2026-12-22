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
/** the three size variants (owner 12/22: bigger and further left; ?rocketsize=1|2|3, default DEFAULT_SIZE until the owner picks): 1 = 1.35x the first version, 2 = 1.9x, 3 = 2.6x (towering, cropped at the phone's edge) */
export type RocketSize = 1 | 2 | 3;
export const DEFAULT_SIZE: RocketSize = 1;
export const rocketSizeFrom = (q: string | null): RocketSize => (q === '1' ? 1 : q === '3' ? 3 : q === '2' ? 2 : DEFAULT_SIZE);
export const ROCKET_PORTRAIT_SIZES: Record<RocketSize, RocketPlace> = {
  1: { x: -0.4, z: 3.7, h: 2.16 },
  2: { x: -0.7, z: 4.0, h: 3.04 },
  3: { x: -1.4, z: 3.6, h: 4.16 },
};
/** a tablet held upright (aspect 0.62 to 0.8) sees more of the left than a phone but less than a landscape screen */
export const ROCKET_TABLET_SIZES: Record<RocketSize, RocketPlace> = {
  1: { x: -1.1, z: 3.3, h: 2.2 },
  2: { x: -1.4, z: 3.6, h: 2.7 },
  3: { x: -1.7, z: 3.6, h: 3.3 },
};
export const ROCKET_WIDE_SIZES: Record<RocketSize, RocketPlace> = {
  1: { x: -3.7, z: 2.6, h: 2.4 },
  2: { x: -3.9, z: 3.0, h: 2.9 },
  3: { x: -4.0, z: 3.2, h: 3.5 },
};
export type ScreenClass = 'phone' | 'tablet' | 'wide';
export const screenClass = (w: number, h: number): ScreenClass => (w < h * 0.62 ? 'phone' : w < h * 0.8 ? 'tablet' : 'wide');
export const ROCKET_WIDE = ROCKET_WIDE_SIZES[DEFAULT_SIZE], ROCKET_PORTRAIT = ROCKET_PORTRAIT_SIZES[DEFAULT_SIZE];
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
export const rocketPlaceFor = (cls: ScreenClass | boolean, override: RocketPlace | null = null, size: RocketSize = DEFAULT_SIZE): RocketPlace => override ?? ({ phone: ROCKET_PORTRAIT_SIZES, tablet: ROCKET_TABLET_SIZES, wide: ROCKET_WIDE_SIZES }[cls === true ? 'phone' : cls === false ? 'wide' : cls])[size];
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

/**
 * A walking path (the sit walk, which ignores the solids) bent round the rocket's collider: any leg that passes within `c.r` of the centre gets a waypoint on the circle's side the leg grazes.
 * Pure, tested. `from` is where the walk starts.
 */
export function detourPath(from: { x: number; z: number }, path: { x: number; z: number }[], c: { x: number; z: number; r: number }): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  let a = from;
  for (const b of path) {
    for (let guard = 0; guard < 3; guard++) {
      const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
      const t = L2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / L2));
      const qx = a.x + dx * t, qz = a.z + dz * t, d = Math.hypot(qx - c.x, qz - c.z);
      if (d >= c.r * 0.999) break;
      let nx = qx - c.x, nz = qz - c.z; const nl = Math.hypot(nx, nz);
      if (nl < 1e-6) { nx = -dz; nz = dx; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; } else { nx /= nl; nz /= nl; }
      const w = { x: c.x + nx * (c.r * 1.12 + 0.1), z: c.z + nz * (c.r * 1.12 + 0.1) };
      out.push(w); a = w;
    }
    out.push(b); a = b;
  }
  return out;
}
