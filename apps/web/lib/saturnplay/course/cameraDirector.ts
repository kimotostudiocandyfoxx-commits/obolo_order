// The chase camera of a course (SATURN-EXPLORE-DESIGN 4.6): the home's chase rig minus the sky <-> chase scalar. `behind` is measured ALONG the spline (the point at s - behind) and the look-at is the point at s + ahead ON the spline,
// so the camera looks into the bend; the home's constant "outward" offset becomes "outside of the current bend" (low-passed 0.6 s, 0 on straights). Bank <= 3 degrees, low-passed; no shake, no head-bob, no speed FOV push, horizon level.
// Pure maths: the three.js camera copies `pos / look / fov / roll`.
import { CAM } from '../config';
import { COURSE, type Course } from './generate';
import { posAt, sampleAt } from './frame';

export type V3 = { x: number; y: number; z: number };
export type CCamIn = { dt: number; course: Course; s: number; d: number; yawRate: number; jy?: number; reduced: boolean };
export type CCamOut = { pos: V3; look: V3; fov: number; roll: number; /** the camera's own heading rate source: angle of (look - pos) */ yaw: number; fogNear: number; fogFar: number; bend: number };
export type CCamState = { init: boolean; out: number; bank: number; yaw: number; lat: number; lookLat: number };
export const createCourseCamera = (): CCamState => ({ init: false, out: 0, bank: 0, yaw: 0, lat: 0, lookLat: 0 });
const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

export function stepCourseCamera(st: CCamState, i: CCamIn): CCamOut {
  const ch = CAM.chase, c = i.course;
  if (!st.init) { st.init = true; st.lat = i.d; st.lookLat = i.d; }
  // outside of the bend ahead: the mean curvature of the next 12 u (left bend > 0 -> to the right of the line)
  let k = 0; for (let q = 0; q <= 12; q += 3) k += sampleAt(c, i.s + q).k; k /= 5;
  const outT = i.reduced ? 0 : Math.max(-1, Math.min(1, k / 0.04)) * CAM.outward;
  st.out += (outT - st.out) * ease(i.dt, 0.6);
  // the camera follows 60 % of the lane (the trike moves 40 % across the screen), softly
  st.lat += (i.d * ch.laneFollow - st.lat) * ease(i.dt, 0.18); st.lookLat += (i.d * 0.8 - st.lookLat) * ease(i.dt, 0.18);
  const bp = posAt(c, i.s - ch.behind, st.lat + st.out), lp = posAt(c, i.s + ch.ahead, st.lookLat);
  const pos = { x: bp.x, y: bp.y + ch.height, z: bp.z }, look = { x: lp.x, y: lp.y + ch.lookY, z: lp.z };
  const bankT = i.reduced ? 0 : Math.max(-1, Math.min(1, -i.yawRate / 0.45)) * (CAM.maxBankDeg * Math.PI / 180);
  st.bank += (bankT - st.bank) * ease(i.dt, CAM.bankLag);
  st.yaw = Math.atan2(look.x - pos.x, look.z - pos.z);
  return { pos, look, fov: i.reduced ? CAM.reducedFov : ch.fov, roll: st.bank, yaw: st.yaw, fogNear: CAM.fog.chaseNear, fogFar: CAM.fog.chaseFar, bend: CAM.bend.chase };
}
/** the smallest distance from the camera to the centre line of any OTHER stretch (more than `COURSE.clearS` u away in s from the camera's own nearest s); the walls are COURSE.wall from the line, so this must stay above it */
export function clearanceToOthers(c: Course, p: V3, ownS: number): number {
  let min = Infinity; const L = c.length;
  for (let j = 0; j < c.n; j++) { const sj = j * c.ds; let ds = Math.abs(sj - ownS) % L; ds = Math.min(ds, L - ds); if (ds <= COURSE.clearS) continue; min = Math.min(min, Math.hypot(c.x[j] - p.x, c.z[j] - p.z)); }
  return min;
}
