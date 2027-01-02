// Orb rows on the circular groove lanes (SATURN-DESIGN b8): a row = 3 orbs at the same angle on the 3 lane rings; rows spawn ~45 u of arc ahead of the trike, at most 2 alive; the trike picks the orb of
// the lane it is in by gentle magnet (radius 0.6 lane); the other two drift away; nothing is "missed" (drifted orbs go back to the queue when the trike leaves the record). Pure, clock-free: update(dt).
import { PLAY, inZoneOf, type Plate } from './config';
import { clampLane, laneRadius, wrapPi, wrap2Pi, polar, type Lane } from './lanes';
import type { Orb, OrbRow } from './types';

export type OrbState = 'idle' | 'taken' | 'drift' | 'gone';
export type PlacedOrb = { orb: Orb; lane: Lane; /** floats in the air: picked only by a jump */ air: boolean; state: OrbState; t: number; /** 0..1 fade-in while far */ appear: number; phase: number };
export type AliveRow = { rowId: string; alpha: number; orbs: PlacedOrb[] };
export type OrbPlan = { plate: Plate | null; queue: OrbRow[]; rows: AliveRow[]; cooldown: number; /** lane order shuffles per row so a lane is not a ranking */ rowNo: number; picked: { row: AliveRow; po: PlacedOrb } | null };

export const createPlan = (): OrbPlan => ({ plate: null, queue: [], rows: [], cooldown: 0, rowNo: 0, picked: null });
export const pushRows = (p: OrbPlan, rows: OrbRow[]) => { for (const r of rows) if (!p.queue.some((q) => q.rowId === r.rowId) && !p.rows.some((q) => q.rowId === r.rowId)) p.queue.push(r); };
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** the lane slots of a row: orb i goes to lane order[i]; a 3-orb row uses all three, a shorter row leaves some lanes empty (rotated by row number) */
export function lanesFor(n: number, rowNo: number): Lane[] {
  const base: Lane[][] = [[-1, 0, 1], [0, 1, -1], [1, -1, 0]];
  return base[rowNo % 3].slice(0, n);
}
export type PlanIn = { /** the trike's jump height above the road (0 on the ground) */ jy?: number; dt: number; plate: Plate | null; onPlate: boolean; theta: number; laneCur: number; /** a voice is PLAYING: no new row, no pick. While it only waits to be kept (the 3 s after its end) the next row already rolls in */ paused: boolean; /** more voices of this record are on their way: wait for a full row of 3 */ more?: boolean };
/** how many queued orbs a record can use: My Record any, a favourite record only its genre */
export const queuedFor = (p: OrbPlan, genre: string | null) => p.queue.reduce((n, r) => n + r.orbs.filter((o) => !genre || o.genre === genre).length, 0);
/** take the next row for a record: My Record = the next row as it came; a favourite record = up to 3 orbs of its genre from anywhere in the queue (the others stay) */
export function takeRow(p: OrbPlan, genre: string | null): OrbRow | null {
  if (!genre) return p.queue.shift() ?? null;
  const got: Orb[] = []; for (const r of p.queue) { const keep: Orb[] = []; for (const o of r.orbs) (o.genre === genre && got.length < 3 ? got : keep).push(o); r.orbs = keep; }
  p.queue = p.queue.filter((r) => r.orbs.length > 0); return got.length ? { rowId: 'g-' + got[0].workId, orbs: got } : null;
}
export type PlanEvents = { spawned: string[]; picked: { rowId: string; orb: Orb } | null; dry: boolean };

export function updatePlan(p: OrbPlan, i: PlanIn): PlanEvents {
  const ev: PlanEvents = { spawned: [], picked: null, dry: false };
  const dt = i.dt;
  // leaving a record (or changing records): the rows fade, their orbs go back to the front of the queue (nothing is missed)
  if (p.plate && (!i.onPlate || !i.plate || i.plate.id !== p.plate.id)) {
    for (const r of p.rows) { const keep = r.orbs.filter((o) => o.state === 'idle').map((o) => o.orb); if (keep.length) p.queue.unshift({ rowId: r.rowId, orbs: keep }); }
    p.rows = []; p.plate = null; p.cooldown = 0.8;
  }
  if (i.onPlate && i.plate && !p.plate) { p.plate = i.plate; p.cooldown = Math.max(p.cooldown, 1.6); }
  // life of orbs in animation
  for (const r of p.rows) for (const o of r.orbs) { if (o.state === 'taken' || o.state === 'drift') { o.t += dt; if (o.t >= (o.state === 'taken' ? PLAY.pickSecs : PLAY.driftSecs)) o.state = 'gone'; } }
  p.rows = p.rows.filter((r) => r.orbs.some((o) => o.state !== 'gone'));
  if (p.picked && !p.rows.includes(p.picked.row)) p.picked = null;
  if (!p.plate) { ev.dry = false; return ev; }
  const plate = p.plate; p.cooldown = Math.max(0, p.cooldown - dt);
  // spawn
  const circ = Math.PI * 2 * plate.rMid; const ahead = Math.min(PLAY.spawnAhead, circ * 0.4); const arc = plate.kind === 'oshi' ? PLAY.oshiArc : ahead / plate.rMid; const gap = Math.min(PLAY.rowGap, circ * 0.5) / plate.rMid; const maxRows = plate.kind === 'oshi' || circ < 100 ? 1 : PLAY.maxRows; // a short lap shows ONE row at a time (a second row would sit on the far side of the circle)
  const live = p.rows.filter((r) => r.orbs.some((o) => o.state === 'idle'));
  const have = queuedFor(p, plate.genre);
  if (!i.paused && p.cooldown <= 0 && !p.picked && live.length < maxRows && have >= (i.more && plate.genre ? 3 : 1)) {
    const far = live.reduce((m, r) => Math.max(m, wrapPi(r.alpha - i.theta)), -1e9);
    const alpha = live.length ? wrap2Pi(i.theta + Math.max(arc, far + gap)) : wrap2Pi(i.theta + arc);
    const row = takeRow(p, plate.genre)!; const lanes = lanesFor(row.orbs.length, p.rowNo++);
    const ar: AliveRow = { rowId: row.rowId, alpha, orbs: row.orbs.map((o, k) => ({ orb: o, lane: lanes[k], air: row.orbs.length === 3 && (p.rowNo - 1) % 3 === 1 && k === 1 && !inZoneOf(plate.id, alpha, 0.25), state: 'idle' as OrbState, t: 0, appear: 0, phase: (hash(o.workId) % 628) / 100 })) };
    p.rows.push(ar); ev.spawned.push(row.rowId);
  }
  // appear (fade in over the last 20 u of visibility) and pick
  for (const r of live) {
    const dA = wrapPi(r.alpha - i.theta); const dU = dA * plate.rMid; // arc length ahead (negative = passed)
    for (const o of r.orbs) if (o.state === 'idle') { o.t += dt; /* age: a row that appears inside the picture fades in */ o.appear = Math.max(0, Math.min(1, (PLAY.spawnAhead + 2 - dU) / 8, o.t / 0.5)); }
    if (!p.picked && !i.paused && dU <= PLAY.pickArc && dU > -6) {
      const jy = i.jy ?? 0; const best = r.orbs.filter((o) => o.state === 'idle' && (o.air ? jy >= PLAY.airMin : jy < PLAY.groundMax)).sort((a, b) => Math.abs(a.lane - i.laneCur) - Math.abs(b.lane - i.laneCur))[0];
      if (best) {
        best.state = 'taken'; best.t = 0; p.picked = { row: r, po: best }; ev.picked = { rowId: r.rowId, orb: best.orb };
        for (const o of r.orbs) if (o !== best && o.state === 'idle') { o.state = 'drift'; o.t = 0; }
      }
    }
    // a row that was passed without anything happening (the trike was paused / coasted past): fade it, back to the queue
    if (!p.picked && dU < -8) { for (const o of r.orbs) if (o.state === 'idle') { p.queue.unshift({ rowId: r.rowId + 'r', orbs: [o.orb] }); o.state = 'gone'; } }
  }
  ev.dry = queuedFor(p, plate.genre) === 0 && !p.rows.length;
  return ev;
}
/** a card closed: the next row waits ~2 s */
export const afterCard = (p: OrbPlan) => { if (!p.rows.some((r) => r.orbs.some((o) => o.state === 'idle'))) p.cooldown = PLAY.nextRowDelay; p.picked = null; };
/** the orb returned (audio failed): back to the queue front */
export const returnOrb = (p: OrbPlan, orb: Orb) => { p.queue.unshift({ rowId: 'ret-' + orb.workId, orbs: [orb] }); p.picked = null; p.cooldown = 1.2; };
/** a voice has ended and waits to be kept: the next row may roll in */
export const voiceEnded = (p: OrbPlan) => { p.picked = null; p.cooldown = Math.max(p.cooldown, 0.4); };

/** world position of a placed orb (floating centre) */
export function orbWorld(p: OrbPlan, r: AliveRow, o: PlacedOrb, time: number): { x: number; y: number; z: number; scale: number; alpha: number } {
  const plate = p.plate!; const q = polar(plate, r.alpha, laneRadius(plate, o.lane)); const size = PLAY.orbSizes[o.orb.sizeClass] * Math.min(1, plate.laneW / 2.2);
  let y = 1.15 + size * 0.1 + (o.air ? PLAY.airOrbY : 0) + Math.sin(time * 1.8 + o.phase) * 0.07, s = size, a = o.appear, x = q.x, z = q.z;
  if (o.state === 'drift') { const k = Math.min(1, o.t / PLAY.driftSecs); const e = k * k * (3 - 2 * k); y += e * 3.2; a *= 1 - e; s *= 1 + 0.15 * e; x += Math.cos(r.alpha) * e * 1.5 * (o.lane); z += Math.sin(r.alpha) * e * 1.5 * (o.lane); }
  if (o.state === 'taken') { const k = Math.min(1, o.t / PLAY.pickSecs); const e = k * k * (3 - 2 * k); y += e * 1.2; s *= 1 - 0.6 * e; a *= 1 - e; }
  return { x, y, z, scale: s, alpha: a };
}
export { clampLane };
