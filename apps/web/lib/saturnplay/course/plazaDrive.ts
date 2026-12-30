// Getting into the plaza and out again (SATURN-EXPLORE-DESIGN 4.10): the race drive stays untouched; this is the tiny path controller the scene runs INSTEAD of it while the trike is in the plaza.
// IN: from the inner lane at the access, a cubic Bezier (continuous heading) through the opening in the rim to the parking ring (HALL.parkR from the hall's middle), the trike slows to a stop facing the hall. OUT: the same curve driven BACKWARDS (the heading stays the curve's tangent), which ends
// exactly on the road facing the travel direction, and the race resumes from there. Pure: no three.js.
import { HALL } from '../explore/hall';
import { COURSE, type Course } from './generate';
import { posAt, sampleAt, wrapS, dS } from './frame';

export type V2 = { x: number; z: number };
export type PlazaPath = { p0: V2; p1: V2; p2: V2; p3: V2; len: number; /** the road point the path starts from (s, d) */ s0: number; d0: number; v0: number };
export type PlazaPlan = { /** the hall's middle */ hall: V2; /** unit vector from the road toward the hall at the access */ u: V2; /** the parking ring point (where the trike stops) */ ring: V2; /** the heading the trike has when parked (facing the hall) */ parkHeading: number; /** the inner lane (-1 | +1) */ lane: -1 | 1; /** the inner lane offset */ dIn: number; accessS: number };
/** the plan of a course's plaza: the inner lane is the one on the plaza side */
export function plazaPlan(c: Course): PlazaPlan {
  const P = c.plaza, road = posAt(c, P.accessS, 0); let ux = P.cx - road.x, uz = P.cz - road.z; const L = Math.hypot(ux, uz) || 1; ux /= L; uz /= L;
  const ring = { x: P.cx - ux * HALL.parkR, z: P.cz - uz * HALL.parkR };
  return { hall: { x: P.cx, z: P.cz }, u: { x: ux, z: uz }, ring, parkHeading: Math.atan2(ux, uz), lane: P.side, dIn: P.side * COURSE.laneW, accessS: P.accessS };
}
const bez = (a: V2, b: V2, c: V2, d: V2, t: number): V2 => { const k = 1 - t, w0 = k * k * k, w1 = 3 * k * k * t, w2 = 3 * k * t * t, w3 = t * t * t; return { x: a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3, z: a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3 }; };
const dbez = (a: V2, b: V2, c: V2, d: V2, t: number): V2 => { const k = 1 - t; return { x: 3 * k * k * (b.x - a.x) + 6 * k * t * (c.x - b.x) + 3 * t * t * (d.x - c.x), z: 3 * k * k * (b.z - a.z) + 6 * k * t * (c.z - b.z) + 3 * t * t * (d.z - c.z) }; };
/** the entry path from the trike's present place on the road (x, z, heading, speed) to the parking ring */
export function buildPath(plan: PlazaPlan, from: { x: number; z: number; heading: number; speed: number; s: number; d: number }): PlazaPath {
  const lead = Math.max(2.5, Math.hypot(plan.ring.x - from.x, plan.ring.z - from.z) * 0.45);
  const p0 = { x: from.x, z: from.z }, p1 = { x: from.x + Math.sin(from.heading) * lead, z: from.z + Math.cos(from.heading) * lead }, p3 = plan.ring, p2 = { x: plan.ring.x - plan.u.x * lead * 0.8, z: plan.ring.z - plan.u.z * lead * 0.8 };
  let len = 0, prev = p0; for (let i = 1; i <= 24; i++) { const q = bez(p0, p1, p2, p3, i / 24); len += Math.hypot(q.x - prev.x, q.z - prev.z); prev = q; }
  return { p0, p1, p2, p3, len, s0: from.s, d0: from.d, v0: Math.max(1.5, from.speed) };
}
export const pathAt = (p: PlazaPath, tau: number): V2 & { heading: number } => { const t = Math.max(0, Math.min(1, tau)), q = bez(p.p0, p.p1, p.p2, p.p3, t), d = dbez(p.p0, p.p1, p.p2, p.p3, t); return { ...q, heading: Math.atan2(d.x, d.z) }; };
/** the speed along the path at tau: from the race speed to a steady 4.6 u/s, then to a stop over the last 12 % */
export function pathSpeed(p: PlazaPath, tau: number): number { const k = Math.max(0, Math.min(1, tau)), base = p.v0 + (4.6 - p.v0) * k, end = Math.max(0, Math.min(1, (k - 0.88) / 0.12)); return Math.max(0, base * (1 - end * end * (3 - 2 * end) * 0.97)); }
export type PlazaState = { mode: 'race' | 'toAccess' | 'in' | 'parked' | 'out'; tau: number; path: PlazaPath | null; /** the blend of the camera into the plaza pose, 0..1 */ cam: number };
export const createPlazaState = (): PlazaState => ({ mode: 'race', tau: 0, path: null, cam: 0 });
export const wantPlaza = (st: PlazaState) => { if (st.mode === 'race') st.mode = 'toAccess'; };
export const wantRace = (st: PlazaState) => { if (st.mode === 'toAccess') st.mode = 'race'; else if (st.mode === 'parked' || st.mode === 'in') { st.mode = 'out'; } };
/** while 'toAccess': is it time to turn in? (the trike has just come within `lead` u before the access on the inner lane) */
export function atAccess(c: Course, plan: PlazaPlan, s: number, d: number, lead = 5): boolean { const ahead = dS(c, s, wrapS(c, plan.accessS - lead)); return ahead <= 0.4 && ahead > -3 && Math.abs(d - plan.dIn) < 1.2; }
/** one step of the path controller; returns the pose. `in`: tau goes up, `out`: tau goes down (reversing). */
export function stepPlaza(st: PlazaState, dt: number): { x: number; z: number; heading: number; speed: number; done: 'parked' | 'road' | null } | null {
  const p = st.path; if (!p || (st.mode !== 'in' && st.mode !== 'out')) return null;
  if (st.mode === 'in') { const sp = Math.max(0.35, pathSpeed(p, st.tau)); st.tau = Math.min(1, st.tau + (sp * dt) / p.len); const q = pathAt(p, st.tau); if (st.tau >= 1) { st.mode = 'parked'; return { ...q, speed: 0, done: 'parked' }; } return { ...q, speed: sp, done: null }; }
  const sp = Math.max(1.4, Math.min(3.2, 1.4 + st.tau * 4)); st.tau = Math.max(0, st.tau - (sp * dt) / p.len); const q = pathAt(p, st.tau); if (st.tau <= 0) { st.mode = 'race'; st.path = null; return { ...q, speed: 1.6, done: 'road' }; } return { ...q, speed: -sp, done: null };
}
/** the rim opening: arc lengths [from, to] (wrapping) where the inner rim / posts / rail are left out */
export const accessGap = (c: Course, plan: PlazaPlan, half = 3.4): { from: number; to: number } => ({ from: wrapS(c, plan.accessS - half), to: wrapS(c, plan.accessS + half) });
export const inGap = (c: Course, gap: { from: number; to: number }, s: number): boolean => { const w = wrapS(c, s); return gap.from <= gap.to ? w >= gap.from && w <= gap.to : w >= gap.from || w <= gap.to; };
void sampleAt;
