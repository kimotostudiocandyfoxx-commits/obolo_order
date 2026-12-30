// The speed profile of a course (SATURN-EXPLORE-DESIGN 4.3-10): the along-the-line speed `v(s)` such that the YAW RATE of the path, k * v, never exceeds `yawCurve` (0.32 rad/s; the home's cap is 0.38 and the other 0.06 stays for lane changes),
// with a look-ahead (the trike slows BEFORE a bend) and acceleration limits both ways round the loop. The yaw rate of an offset lane is the same as the centre line's (the tangent is shared), so the cap holds in every lane; the ground speed of a lane
// is v * (1 + k * d) (d to the right, k > 0 = left: the right lane is the outside of a left bend and runs faster). Pure.
import { PLAY } from '../config';
import type { Course } from './generate';
import { wrapS } from './frame';

export const COURSE_PLAY = { cruise: PLAY.cruise, /** the curve's share of the home's yaw cap */ yawCurve: 0.32, lookBehind: 2, lookAhead: 8, smooth: 8, /** the profile's acceleration (a little below the drive's, so the drive can follow it) */ accel: PLAY.accel * 0.85, minSpeed: 1.6 } as const;
export type SpeedProfile = { v: number[]; ds: number; n: number };

export function buildSpeedProfile(c: Course, o: { cruise?: number; yawCurve?: number } = {}): SpeedProfile {
  const n = c.n, cruise = o.cruise ?? COURSE_PLAY.cruise, yc = o.yawCurve ?? COURSE_PLAY.yawCurve, ds = c.ds;
  const lb = Math.ceil(COURSE_PLAY.lookBehind / ds), la = Math.ceil(COURSE_PLAY.lookAhead / ds), sm = Math.max(1, Math.round(COURSE_PLAY.smooth / ds / 2));
  // the worst |k| in the look window, then smoothed over `smooth` u (so a sharp spike does not make a jerk)
  const kw: number[] = []; for (let i = 0; i < n; i++) { let m = 0; for (let j = -lb; j <= la; j++) m = Math.max(m, Math.abs(c.k[(i + j + n * 4) % n])); kw.push(m); }
  const v: number[] = []; for (let i = 0; i < n; i++) { let m = 0; for (let j = -sm; j <= sm; j++) m = Math.max(m, kw[(i + j + n * 4) % n]); v.push(Math.max(COURSE_PLAY.minSpeed, Math.min(cruise, m > 1e-6 ? yc / m : cruise))); }
  // never above the curve cap itself, then limit the deceleration (brake early) and the acceleration, twice round the loop so the seam is clean
  const cap = v.slice(); const a2 = 2 * COURSE_PLAY.accel * ds;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = n * 2 - 1; i >= 0; i--) { const a = i % n, b = (i + 1) % n; v[a] = Math.min(v[a], Math.sqrt(v[b] * v[b] + a2)); }
    for (let i = 0; i < n * 2; i++) { const a = i % n, b = (i + 1) % n; v[b] = Math.min(v[b], Math.sqrt(v[a] * v[a] + a2)); }
  }
  for (let i = 0; i < n; i++) v[i] = Math.min(v[i], cap[i]);
  return { v, ds, n };
}
/** v at s (linear) */
export function speedAt(p: SpeedProfile, c: Pick<Course, 'length'>, s: number): number { const t = wrapS(c, s) / p.ds, i = Math.floor(t) % p.n, j = (i + 1) % p.n, w = t - Math.floor(t); return p.v[i] + (p.v[j] - p.v[i]) * w; }
/** the ground speed on a lane offset d (right-positive) for a line speed v on a bend of signed curvature k */
export const groundSpeed = (v: number, k: number, d: number) => v * Math.max(0.3, 1 + k * d);
/** the lap time at the profile speeds (centre line), seconds */
export function lapSeconds(p: SpeedProfile): number { let t = 0; for (let i = 0; i < p.n; i++) t += p.ds / ((p.v[i] + p.v[(i + 1) % p.n]) / 2); return t; }
