/**
 * Leaving the home meadow by its rim (sky exploration): anywhere on the rim, holding the finger outward for a moment lifts you off
 * (the gate and its stepping clouds stay the clear way out). Pure (rim.test.ts).
 */
import { edgeAt, islandD, CZ } from '../meadow/world';

/** is the player at the rim (within `band` of the walkable edge) and steering outward (cos of the angle to the outward normal > 0.5)? */
export function pushingOut(x: number, z: number, dx: number, dz: number, band = 2.6): boolean {
  const d = islandD(x, z);
  if (d < 1e-3 || d < edgeAt(x, z) - 1.6 - band) return false;
  const nx = x / d, nz = (z - CZ) / d, l = Math.hypot(dx, dz);
  return l > 0.1 && (dx * nx + dz * nz) / l > 0.5;
}
/** how long (s) the push must last */
export const RIM_HOLD_S = 0.7;
/** is the player in the rim band (to show the gentle 'keep pushing outward to fly up' cue) */
export function atRim(x: number, z: number, band = 2.6): boolean {
  return islandD(x, z) >= edgeAt(x, z) - 1.6 - band;
}
/** the outward angle at a point (0 = east, pi/2 = south), for where the sky starts after leaving the rim there */
export const outwardAngle = (x: number, z: number) => Math.atan2(z - CZ, x);
