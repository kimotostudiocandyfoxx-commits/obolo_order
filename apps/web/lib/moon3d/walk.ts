import { CENTRE, SOFA, TABLE, WALK_R, sofaGeom, type SofaParams, type SeatPose } from './params';

/** Walking on the plaza ground: steps toward a target, blocked by the sofa and the table, a path round the sofa, the seat zone. Pure (tested). */
export type P2 = { x: number; z: number };
const PLAYER_R = 0.28;

/** an obstacle layout other than the placeholder crescent (the real sofa glb): a footprint test, the table disc and the radius round everything */
export type ObstacleLayout = { sofaHit: (p: P2, margin: number) => boolean; table: { x: number; z: number; r: number }; radius: number };
let override: ObstacleLayout | null = null;
/** the world sets this when the sofa is not the placeholder (null = the placeholder crescent) */
export const setObstacles = (l: ObstacleLayout | null) => { override = l; };

export function inSofa(p: P2, sp: SofaParams = SOFA, margin = PLAYER_R): boolean {
  if (override) return override.sofaHit(p, margin);
  const g = sofaGeom(sp);
  const dx = p.x - CENTRE.x, dz = p.z - CENTRE.z;
  const r = Math.hypot(dx, dz);
  if (r < sp.rIn - margin * 0.3 || r > g.rimR + margin) return false;
  const phi = Math.atan2(dx, -dz);
  return Math.abs(phi) <= g.span / 2 + margin / Math.max(0.5, r);
}
export const inTable = (p: P2, margin = PLAYER_R) => {
  const t = override?.table ?? { x: CENTRE.x, z: CENTRE.z, r: TABLE.r };
  return Math.hypot(p.x - t.x, p.z - t.z) < t.r + margin;
};

/** push a point out of the obstacles and inside the walkable disc; the sofa is only entered through the sit action */
export function resolve(p: P2, sp: SofaParams = SOFA): P2 {
  let q = { ...p };
  const d = Math.hypot(q.x, q.z);
  if (d > WALK_R) q = { x: (q.x / d) * WALK_R, z: (q.z / d) * WALK_R };
  if (inTable(q)) {
    const t = override?.table ?? { x: CENTRE.x, z: CENTRE.z, r: TABLE.r };
    const dx = q.x - t.x, dz = q.z - t.z, l = Math.hypot(dx, dz) || 1;
    const r = t.r + PLAYER_R + 0.02;
    q = { x: t.x + (dx / l) * r, z: t.z + (dz / l) * r };
  }
  if (override && inSofa(q, sp)) {
    // push out along the line from the centre until free
    const l = Math.hypot(q.x, q.z) || 1;
    for (let r = l; r < override.radius + 2; r += 0.05) { const c = { x: (q.x / l) * r, z: (q.z / l) * r }; if (!override.sofaHit(c, PLAYER_R)) { q = c; break; } }
  } else if (inSofa(q, sp)) {
    const g = sofaGeom(sp);
    const dx = q.x - CENTRE.x, dz = q.z - CENTRE.z, r = Math.hypot(dx, dz) || 1;
    const target = r < (sp.rIn + g.rimR) / 2 ? sp.rIn - PLAYER_R * 0.3 - 0.02 : g.rimR + PLAYER_R + 0.12;
    q = { x: CENTRE.x + (dx / r) * target, z: CENTRE.z + (dz / r) * target };
  }
  return q;
}

/** waypoints to reach `to` from `from`: round the open mouth of the crescent when the way would cross the sofa */
export function planPath(from: P2, to: P2, sp: SofaParams = SOFA): P2[] {
  const g = sofaGeom(sp);
  const hits = (a: P2, b: P2) => { for (let i = 1; i <= 16; i++) { const t = i / 16; if (inSofa({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, sp, 0.1)) return true; } return false; };
  if (!hits(from, to)) return [to];
  const side = from.x >= 0 ? 1 : -1;
  const out = (override ? override.radius : g.rimR) + 1.2;
  return [{ x: side * out, z: from.z < 0 ? 0.4 : from.z }, { x: side * 1.4, z: 1.6 }, { x: to.x, z: Math.max(to.z, 0.5) }, to];
}

export function stepToward(pos: P2, target: P2, dt: number, speed: number, sp: SofaParams = SOFA): { pos: P2; arrived: boolean } {
  const dx = target.x - pos.x, dz = target.z - pos.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return { pos: target, arrived: true };
  const s = Math.min(d, speed * dt);
  return { pos: resolve({ x: pos.x + (dx / d) * s, z: pos.z + (dz / d) * s }, sp), arrived: s >= d - 1e-6 };
}

export function seatZoneAt(p: P2, seats: SeatPose[]): SeatPose | null {
  let best: SeatPose | null = null, bd = 1e9;
  for (const s of seats) {
    const d = Math.hypot(p.x - s.approach.x, p.z - s.approach.z);
    if (d <= s.zone && d < bd) { best = s; bd = d; }
  }
  return best;
}

/**
 * THE SIT APPROACH'S SPEED (owner 12/22: the hero was dragged to the sofa with its legs still): the same gait speeds as steering and the friend run (steer.ts walkSpeedJ / runSpeedJ, so the
 * feet do not slip: the step cadence is derived from the ground speed), a far seat is RUN to and a near one walked to, the speed ramps up and down (acceleration `up`, and no faster than
 * `slowK` x the remaining distance on the last stretch so it arrives at a walk and stops on the spot). Avatar heights per second.
 */
export const SIT_RUN_FAR = 5;
export function sitSpeed(cur: number, o: { dt: number; remaining: number; last: boolean; walk: number; run: number; up?: number; down?: number; slowK?: number }): number {
  let target = o.remaining > SIT_RUN_FAR ? o.run : o.walk;
  if (o.last) target = Math.min(target, Math.max(0.3 * o.walk, o.remaining * (o.slowK ?? 3)));
  const up = (o.up ?? 8) * o.dt, down = (o.down ?? 14) * o.dt;
  return cur + Math.max(-down, Math.min(up, target - cur));
}
/** the length of the way left: from `pos` along the waypoints */
export function pathLeft(pos: P2, wp: P2[]): number {
  let l = 0, a = pos;
  for (const b of wp) { l += Math.hypot(b.x - a.x, b.z - a.z); a = b; }
  return l;
}
