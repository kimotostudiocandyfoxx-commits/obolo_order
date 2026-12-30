// The race controller on a course (SATURN-EXPLORE-DESIGN 4.5): a PARALLEL, pure copy of the `plate` branch of lib/saturnplay/drive.ts. circle angle theta -> arc length s, ring radius r -> lateral offset d (right-positive),
// the lane spring on r -> the same critically damped spring on d, `cruiseAt(r)` -> the speed profile of the course. No leaving over the rim, no bridge zones; the way out is the そらへ lift-off (the scene's business).
// update(dt) only, deterministic, no three.js. Heading is a yaw with forward = (sin h, cos h), like the home.
import { PLAY } from '../config';
import { clampLane, wrapPi, type Lane } from '../lanes';
import { COURSE, type Course } from './generate';
import { dS, normalAt, sampleAt, tangentAt, wrapS } from './frame';
import { speedAt, type SpeedProfile } from './speed';

export type CourseDrive = {
  /** arc length along the centre line (wraps) and the lateral offset (right-positive) */ s: number; d: number; vd: number;
  /** target lane (-1 left, 0, +1 right) and the continuous lane */ lane: Lane; laneCur: number;
  /** speed along the line (u/s) and the ground speed (what the wheels and the camera see) */ sdot: number; speed: number;
  x: number; z: number; heading: number; /** the road height under the trike (elevation flag; 0 = flat) */ y: number; yawRate: number; laneVel: number;
  enterT: number; /** laps finished */ lap: number; /** counts every pass of the start gate (the tonearm's tick) */ gate: number;
  jt: number; jDur: number; jH: number; jy: number;
};
export type CourseCtl = { hold?: boolean; paused?: boolean; reduced?: boolean };

/** the lane that is the OUTSIDE of the first bend (the home's outer-lane default): the side away from the average turn of the first 70 u */
export function defaultLane(c: Course): Lane { let k = 0; for (let q = 0; q < 70; q += 2) k += sampleAt(c, q).k; return k > 0 ? 1 : k < 0 ? -1 : -1; }

export function createCourseDrive(c: Course, o: { s?: number; lane?: Lane } = {}): CourseDrive {
  const lane = o.lane ?? defaultLane(c), s = wrapS(c, o.s ?? -14), d = lane * COURSE.laneW; const p = sampleAt(c, s);
  const t = tangentAt(c, s), n = normalAt(c, s);
  return { s, d, vd: 0, lane, laneCur: lane, sdot: PLAY.enterSpeed, speed: PLAY.enterSpeed, x: p.x + n.x * d, z: p.z + n.z * d, heading: Math.atan2(t.x, t.z), y: p.y, yawRate: 0, laneVel: 0, enterT: 0, lap: 0, gate: 0, jt: -1, jDur: 1, jH: 0, jy: 0 };
}
const approach = (v: number, t: number, a: number) => (v < t ? Math.min(t, v + a) : Math.max(t, v - a));
/** the lane step (a tap / swipe) */
export function nudgeLane(s: CourseDrive, step: -1 | 0 | 1) { if (!step) return; s.lane = clampLane(s.lane + step); }
export function setLane(s: CourseDrive, u: Lane) { s.lane = u; }
/** is s within `a` u after the start gate? */
export const afterGate = (c: Course, s: number, a: number) => wrapS(c, s) < a;
/** swipe up: the home's fixed auto-landing arc, measured in time (the speed is not touched). Not within 6 u after the gate, never twice at once. */
export function jump(c: Course, s: CourseDrive, reduced = false): boolean {
  if (s.jt >= 0 || afterGate(c, s.s, 6)) return false;
  s.jt = 0; s.jDur = reduced ? PLAY.jump.secsReduced : PLAY.jump.secs; s.jH = reduced ? PLAY.jump.heightReduced : PLAY.jump.height; return true;
}

export function updateCourseDrive(s: CourseDrive, dt: number, c: Course, prof: SpeedProfile, ctl: CourseCtl = {}): CourseDrive {
  const prevH = s.heading, prevLane = s.laneCur, prevS = s.s;
  if (s.jt >= 0) { s.jt += dt; const u = s.jt / s.jDur; if (u >= 1) { s.jt = -1; s.jy = 0; } else s.jy = s.jH * 4 * u * (1 - u); }
  s.enterT += dt;
  const vline = speedAt(prof, c, s.s);
  const target = ctl.paused ? PLAY.idle : ctl.hold ? Math.min(PLAY.coast, vline) : s.enterT < PLAY.enterEase ? Math.min(vline, PLAY.enterSpeed + (PLAY.cruise - PLAY.enterSpeed) * Math.min(1, s.enterT / PLAY.enterEase)) : vline;
  s.sdot = approach(s.sdot, target, PLAY.accel * dt * (ctl.paused ? 1.6 : 1));
  // the lane spring (critically damped, the home's omega); the walls clamp d to the shoulders
  const dT = s.lane * COURSE.laneW, w = s.enterT < 1.5 ? 4 + (PLAY.laneOmega - 4) * (s.enterT / 1.5) : ctl.reduced ? PLAY.laneOmegaReduced : PLAY.laneOmega;
  s.vd += (w * w * (dT - s.d) - 2 * w * s.vd) * dt; s.d += s.vd * dt; const wall = COURSE.half + 0.2; if (s.d > wall) { s.d = wall; s.vd = Math.min(0, s.vd); } else if (s.d < -wall) { s.d = -wall; s.vd = Math.max(0, s.vd); }
  s.s += s.sdot * dt; if (s.s >= c.length) { s.s -= c.length; s.lap++; s.gate++; } else if (s.s < 0 && prevS >= 0) { /* started before the gate: wraps once the first time */ s.s = wrapS(c, s.s); }
  const p = sampleAt(c, s.s), t = tangentAt(c, s.s), n = normalAt(c, s.s);
  s.x = p.x + n.x * s.d; s.z = p.z + n.z * s.d; s.y = p.y;
  const g = s.sdot * Math.max(0.3, 1 + p.k * s.d); s.speed = g;
  const vx = g * t.x + s.vd * n.x, vz = g * t.z + s.vd * n.z; if (Math.hypot(vx, vz) > 0.05) s.heading = Math.atan2(vx, vz);
  s.laneCur = s.d / COURSE.laneW;
  s.yawRate = wrapPi(s.heading - prevH) / Math.max(1e-4, dt); s.laneVel = (s.laneCur - prevLane) / Math.max(1e-4, dt);
  return s;
}
/** the arc length ahead (positive) / behind (negative) of `to` as seen from the trike */
export const arcAhead = (c: Course, from: number, to: number) => dS(c, from, to);
