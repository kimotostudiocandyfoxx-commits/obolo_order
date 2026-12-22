import type { V3 } from './rocket';
import { COVER_S, UNCOVER_S, coverProgress } from './brushCover';

/**
 * THE LAUNCH (prototype, ?rocketlaunch=1 / world.rocket.launch(planetId)): the rocket body (not the pad and its cloud puffs) lifts off the Moon and flies toward a planet's disc in the sky, the camera follows it a
 * little and then pulls back. While it is still flying toward the planet (it never reaches it: the part where it passed the disc and tumbled away was cut, owner 12/22) the BRUSH COVER begins (lib/moon3d/brushCover.ts):
 * strokes of slightly different colours paint over the screen until it is completely covered, and then onLaunchComplete(planetId) is called (the seam: it navigates to the planet's start, which uncovers with the same
 * brush effect, or returns false and the plaza uncovers the same way and the rocket is back on its pad). Pure timeline + trajectory here (tested); the look is components/moon3d/rocketModel.ts, rocketFx.ts, brushCover.ts.
 *
 *   0 .. ANTI              anticipation: a little squash, a soft wobble, cloud puffs from the base (PUFFS gives their times)
 *   ANTI .. +COVER_AT      liftoff: the position follows a quadratic path (straight up first, then bending toward the planet) with an accelerating ease; the nose follows the path; the flame burns
 *   .. +COVER_S            the brush cover paints the screen while the rocket keeps flying
 */
export const ANTI = 1.6, COVER_AT = 3.6, HOLD = 0.4;
/** the climb takes PATH seconds in all; the cover is complete long before the rocket would reach the disc (at that moment u is about 0.5) */
export const PATH = 9.6;
export const LAUNCH_TOTAL = ANTI + COVER_AT + COVER_S;
/** kept for the callers that read the old names */
export const FLY = COVER_AT + COVER_S;
/** the times (s) the base puffs a cloud (anticipation, then at ignition, then as it leaves) */
export const PUFFS = [0.25, 0.75, 1.25, ANTI, ANTI + 0.35, ANTI + 0.8];
export type LaunchSample = {
  phase: 'anti' | 'fly' | 'cover' | 'gone';
  /** the squash (-1..1: + = squashed flat, - = stretched tall), the wobble tilt (rad), the flame's strength 0..1 */
  squash: number; wobble: number; flame: number;
  /** progress along the path 0..1 (accelerating; stays below about 0.55) */
  u: number;
  /** camera: how far it has turned up to follow (0..1), the pull-back (0..1), the final settle toward the planet (0..1) */
  follow: number; pull: number; settle: number;
  /** the planet disc grows by this factor (1 = normal) */
  grow: number;
  /** the brush cover's progress 0..1 (1 = the screen is completely painted); with reduced motion it is the cross-fade's progress */
  cover: number;
  /** the rocket's own size 1..0 (1 for the whole launch now: it keeps flying until it is painted over) */
  shrink: number;
};
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function launchSample(t: number, reduced = false): LaunchSample {
  if (reduced) { const c = sm(0, 0.7, t); return { phase: t < 0.7 ? 'cover' : 'gone', squash: 0, wobble: 0, flame: 0, u: 0, follow: 0, pull: 0, settle: 0, grow: 1, cover: c, shrink: 1 }; }
  if (t < ANTI) {
    const a = t / ANTI;
    return { phase: 'anti', squash: Math.sin(Math.min(1, a * 1.15) * Math.PI) * 0.6 * (a < 0.85 ? 1 : (1 - a) / 0.15 * 0.4 + 0.6), wobble: 0.03 * Math.sin(t * 17) * a, flame: sm(0.55, 1, a) * 0.5, u: 0, follow: 0, pull: 0, settle: 0, grow: 1, cover: 0, shrink: 1 };
  }
  const tau = t - ANTI;
  const u = Math.pow(Math.min(1, tau / PATH), 1.8);
  const ck = Math.min(1, Math.max(0, (tau - COVER_AT) / COVER_S));
  return {
    phase: t < ANTI + COVER_AT ? 'fly' : t < LAUNCH_TOTAL ? 'cover' : 'gone',
    squash: tau < 0.35 ? -0.7 * Math.sin((tau / 0.35) * Math.PI * 0.5) : -0.7 * Math.max(0, 1 - (tau - 0.35) / 0.6), // a quick stretch as it leaves
    wobble: 0.02 * Math.sin(t * 9) * Math.max(0, 1 - tau / 2),
    flame: 1,
    u, follow: sm(0.4, 3.4, tau), pull: sm(2, 6, tau), settle: 0.5 * sm(3, COVER_AT + COVER_S, tau),
    grow: 1 + 0.35 * sm(2, COVER_AT + COVER_S, tau), cover: coverProgress(ck * COVER_S), shrink: 1,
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
/** when the launch does not hand over to a planet (?arrive=0, a locked planet): a short hold under the full cover, then the SAME brush strokes sweep away over the plaza (the rocket is back on its pad by then) */
export function returnSample(t: number): { back: boolean; cover: number } {
  const u = Math.min(1, Math.max(0, (t - HOLD) / UNCOVER_S));
  return { back: t >= HOLD, cover: t < HOLD ? 1 : 1 - coverProgress(u * UNCOVER_S, UNCOVER_S) };
}
export const RETURN_TOTAL = HOLD + UNCOVER_S;
