// Orb rows on a course (SATURN-EXPLORE-DESIGN 4.4 / 4.7): the home's orbPlan with the circle angle replaced by the arc length s. A row = up to 3 orbs at the same s on the 3 lanes, rows spawn ~36 u ahead, at most 2 alive, the trike picks the orb of
// the lane it is in by the gentle magnet, the others drift away, nothing is "missed" (passed rows go back to the queue). Endless laps: the queue is refilled by the feed, a dry queue is the calm end state. Pure, clock-free: update(dt).
import { PLAY } from '../config';
import type { Lane } from '../lanes';
import type { Orb, OrbRow } from '../types';
import { lanesFor, type OrbState } from '../orbPlan';
import { COURSE, type Course } from './generate';
import { dS, posAt, wrapS } from './frame';

export type CPlacedOrb = { orb: Orb; lane: Lane; air: boolean; state: OrbState; t: number; appear: number; phase: number };
export type CAliveRow = { rowId: string; /** the row's arc length */ s: number; orbs: CPlacedOrb[] };
export type CoursePlan = { queue: OrbRow[]; rows: CAliveRow[]; cooldown: number; rowNo: number; picked: { row: CAliveRow; po: CPlacedOrb } | null };
export const createCoursePlan = (): CoursePlan => ({ queue: [], rows: [], cooldown: 1.6, rowNo: 0, picked: null });
export const pushCourseRows = (p: CoursePlan, rows: OrbRow[]) => { for (const r of rows) if (!p.queue.some((q) => q.rowId === r.rowId) && !p.rows.some((q) => q.rowId === r.rowId)) p.queue.push(r); };
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export type CPlanIn = { dt: number; course: Course; s: number; laneCur: number; jy: number; paused: boolean };
export type CPlanEvents = { spawned: string[]; picked: { rowId: string; orb: Orb } | null; dry: boolean };

export function updateCoursePlan(p: CoursePlan, i: CPlanIn): CPlanEvents {
  const ev: CPlanEvents = { spawned: [], picked: null, dry: false }; const dt = i.dt, c = i.course;
  for (const r of p.rows) for (const o of r.orbs) if (o.state === 'taken' || o.state === 'drift') { o.t += dt; if (o.t >= (o.state === 'taken' ? PLAY.pickSecs : PLAY.driftSecs)) o.state = 'gone'; }
  p.rows = p.rows.filter((r) => r.orbs.some((o) => o.state !== 'gone')); if (p.picked && !p.rows.includes(p.picked.row)) p.picked = null;
  p.cooldown = Math.max(0, p.cooldown - dt);
  const live = p.rows.filter((r) => r.orbs.some((o) => o.state === 'idle'));
  if (!i.paused && p.cooldown <= 0 && !p.picked && live.length < PLAY.maxRows && p.queue.length > 0) {
    const far = live.reduce((m, r) => Math.max(m, dS(c, i.s, r.s)), -1e9);
    let at = wrapS(c, i.s + (live.length ? Math.max(PLAY.spawnAhead, far + PLAY.rowGap) : PLAY.spawnAhead));
    if (wrapS(c, at) < 6) at = 9; // no air orb / jump trouble right after the start gate: rows start a little behind the tonearm's 6 u
    const row = p.queue.shift()!; const lanes = lanesFor(row.orbs.length, p.rowNo++);
    p.rows.push({ rowId: row.rowId, s: at, orbs: row.orbs.map((o, k) => ({ orb: o, lane: lanes[k], air: row.orbs.length === 3 && (p.rowNo - 1) % 3 === 1 && k === 1 && !(wrapS(c, at) < 15), state: 'idle' as OrbState, t: 0, appear: 0, phase: (hash(o.workId) % 628) / 100 })) });
    ev.spawned.push(row.rowId);
  }
  for (const r of live) {
    const dU = dS(c, i.s, r.s);
    for (const o of r.orbs) o.appear = o.state === 'idle' ? Math.max(0, Math.min(1, (PLAY.spawnAhead + 2 - dU) / 8)) : o.appear;
    if (!p.picked && !i.paused && dU <= PLAY.pickArc && dU > -6) {
      const best = r.orbs.filter((o) => o.state === 'idle' && (o.air ? i.jy >= PLAY.airMin : i.jy < PLAY.groundMax)).sort((a, b) => Math.abs(a.lane - i.laneCur) - Math.abs(b.lane - i.laneCur))[0];
      if (best) { best.state = 'taken'; best.t = 0; p.picked = { row: r, po: best }; ev.picked = { rowId: r.rowId, orb: best.orb }; for (const o of r.orbs) if (o !== best && o.state === 'idle') { o.state = 'drift'; o.t = 0; } }
    }
    if (!p.picked && dU < -8) for (const o of r.orbs) if (o.state === 'idle') { p.queue.unshift({ rowId: r.rowId + 'r', orbs: [o.orb] }); o.state = 'gone'; }
  }
  ev.dry = p.queue.length === 0 && !p.rows.length; return ev;
}
export const afterCourseCard = (p: CoursePlan) => { p.cooldown = PLAY.nextRowDelay; p.picked = null; };
export const returnCourseOrb = (p: CoursePlan, orb: Orb) => { p.queue.unshift({ rowId: 'ret-' + orb.workId, orbs: [orb] }); p.picked = null; p.cooldown = 1.2; };
/** world position of a placed orb (floating centre), the lane offset is right-positive */
export function courseOrbWorld(c: Course, r: CAliveRow, o: CPlacedOrb, time: number): { x: number; y: number; z: number; scale: number; alpha: number } {
  const q = posAt(c, r.s, o.lane * COURSE.laneW); const size = PLAY.orbSizes[o.orb.sizeClass];
  let y = 1.15 + size * 0.1 + (o.air ? PLAY.airOrbY : 0) + Math.sin(time * 1.8 + o.phase) * 0.07, s = size, a = o.appear, x = q.x, z = q.z; const base = q.y;
  if (o.state === 'drift') { const k = Math.min(1, o.t / PLAY.driftSecs), e = k * k * (3 - 2 * k); y += e * 3.2; a *= 1 - e; s *= 1 + 0.15 * e; x += Math.cos(q.h) * -e * 1.5 * o.lane; z += Math.sin(q.h) * e * 1.5 * o.lane; }
  if (o.state === 'taken') { const k = Math.min(1, o.t / PLAY.pickSecs), e = k * k * (3 - 2 * k); y += e * 1.2; s *= 1 - 0.6 * e; a *= 1 - e; }
  return { x, y: y + base, z, scale: s, alpha: a };
}
