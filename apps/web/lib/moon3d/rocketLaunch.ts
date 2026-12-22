import type { V3 } from './rocket';

/**
 * THE LAUNCH (prototype, ?rocketlaunch=1 / world.rocket.launch(planetId)): the rocket body (not the pad and its cloud puffs) lifts off the Moon and flies toward a planet's disc in the sky, the camera follows
 * it a little and then pulls back so it becomes a small shape heading for the disc, then the scene fades (the seam: onLaunchComplete(planetId)). Pure timeline + trajectory here (tested); the look is
 * components/moon3d/rocketModel.ts (flame, squash), moonWorld.ts (camera, puffs, fade).
 *
 *   0 .. ANTI    anticipation: a little squash, a soft wobble, cloud puffs from the base (PUFFS gives their times)
 *   ANTI .. +FLY liftoff: no countdown; the position follows a quadratic path (straight up first, then bending toward the planet) with an accelerating ease; the nose follows the path
 *   FLY .. +FADE the scene fades to the night colour; then onLaunchComplete; then a short hold and the rocket is back on its pad (RETURN) with a puff burst
 */
export const ANTI = 1.6, FLY = 9.5, FADE = 1.3, HOLD = 1.2, RETURN_IN = 1.0;
/** the climb itself takes PATH seconds; the rest of FLY the speck hangs near the planet while the camera settles and the disc grows */
export const PATH = 7.2;
export const LAUNCH_TOTAL = ANTI + FLY + FADE;
/** the times (s) the base puffs a cloud (anticipation, then at ignition, then as it leaves) */
export const PUFFS = [0.25, 0.75, 1.25, ANTI, ANTI + 0.35, ANTI + 0.8];
export type LaunchSample = {
  phase: 'anti' | 'fly' | 'fade' | 'gone';
  /** the squash (-1..1: + = squashed flat, - = stretched tall), the wobble tilt (rad), the flame's strength 0..1 */
  squash: number; wobble: number; flame: number;
  /** progress along the path 0..1 (accelerating) */
  u: number;
  /** camera: how far it has turned up to follow (0..1), the pull-back (0..1), the final settle toward the planet (0..1) */
  follow: number; pull: number; settle: number;
  /** the planet disc grows by this factor (1 = normal) */
  grow: number;
  /** the scene fade 0..1 (1 = faded out) */
  fade: number;
  /** the rocket's own size 1..0: it dwindles as it arrives at the planet (it stays a small rocket for a while first) */
  shrink: number;
};
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function launchSample(t: number, reduced = false): LaunchSample {
  if (reduced) { const f = sm(0, 0.7, t); return { phase: t < 0.7 ? 'fade' : 'gone', squash: 0, wobble: 0, flame: 0, u: 0, follow: 0, pull: 0, settle: 0, grow: 1, fade: f, shrink: 1 }; }
  if (t < ANTI) {
    const a = t / ANTI;
    return { phase: 'anti', squash: Math.sin(Math.min(1, a * 1.15) * Math.PI) * 0.6 * (a < 0.85 ? 1 : (1 - a) / 0.15 * 0.4 + 0.6), wobble: 0.03 * Math.sin(t * 17) * a, flame: sm(0.55, 1, a) * 0.5, u: 0, follow: 0, pull: 0, settle: 0, grow: 1, fade: 0, shrink: 1 };
  }
  const tau = t - ANTI;
  const u = Math.pow(Math.min(1, tau / PATH), 1.8);
  const fadeK = sm(ANTI + FLY, LAUNCH_TOTAL, t);
  return {
    phase: t < ANTI + FLY ? 'fly' : t < LAUNCH_TOTAL ? 'fade' : 'gone',
    squash: tau < 0.35 ? -0.7 * Math.sin((tau / 0.35) * Math.PI * 0.5) : -0.7 * Math.max(0, 1 - (tau - 0.35) / 0.6), // a quick stretch as it leaves
    wobble: 0.02 * Math.sin(t * 9) * Math.max(0, 1 - tau / 2),
    flame: tau < PATH * 0.8 ? 1 : 1 - sm(PATH * 0.8, PATH, tau),
    u, follow: sm(0.4, 3.4, tau), pull: sm(2, 6, tau), settle: sm(4.2, PATH + 0.6, tau),
    grow: 1 + 0.9 * sm(4, FLY + 1, tau), fade: fadeK, shrink: 1 - sm(PATH + 0.2, FLY - 0.4, tau),
  };
}
/** the flight path: a quadratic from `s` (the pad) through a point straight above it to `e` (toward the planet, far away); returns the point and the unit direction of travel at u */
export function launchPath(s: V3, e: V3, rise: number, u: number): { p: V3; d: V3 } {
  const c: V3 = { x: s.x, y: s.y + rise, z: s.z };
  const a = 1 - u;
  const p = { x: a * a * s.x + 2 * a * u * c.x + u * u * e.x, y: a * a * s.y + 2 * a * u * c.y + u * u * e.y, z: a * a * s.z + 2 * a * u * c.z + u * u * e.z };
  let d = { x: 2 * a * (c.x - s.x) + 2 * u * (e.x - c.x), y: 2 * a * (c.y - s.y) + 2 * u * (e.y - c.y), z: 2 * a * (c.z - s.z) + 2 * u * (e.z - c.z) };
  const l = Math.hypot(d.x, d.y, d.z) || 1; d = { x: d.x / l, y: d.y / l, z: d.z / l };
  return { p, d };
}
/** after the fade: the timeline of the return (a hold in the dark, then the scene fades back in with the rocket on its pad) */
export function returnSample(t: number): { back: boolean; fade: number } {
  return { back: t >= HOLD, fade: t < HOLD ? 1 : 1 - sm(HOLD, HOLD + RETURN_IN, t) };
}
export const RETURN_TOTAL = HOLD + RETURN_IN;
