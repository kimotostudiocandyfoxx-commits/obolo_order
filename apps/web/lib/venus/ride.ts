import { ALL_HALLS, DONUT, EDGE, HOUSE, LIE, MOVE, MY_HALL, hallById, houseHasDoor, type Hall } from './config';
import { groundHeight, lieSpotOf } from './bowl';

/**
 * The Venus ride / walk / lie-down state machine (VENUS-DESIGN-V2, JUPITER-REFERENCE 3.0). Pure: `stepRide(state, dt, opts)` advances it, the scene only draws it. As on Jupiter nothing starts by riding close: a hall is solid, and only a tap gives a GOAL:
 *   ride      on the cloud; toward a target point; never faster than the cruise (a dash to a tapped thing is quicker); halls are ridden round
 *   goal seat the rug of My Hall or the cloud bed of a donut: to the front of its steps, off the cloud, up on foot, lie down (Showtime)
 *   goal door My Hall: up the steps and through the tower's door ('enter', then `doorDone`); a favourite's hall: to the front of its steps, then `knock` = its id (the scene flies in through its door)
 *   rise      standing up (lieK 1 -> 0), the cloud returns (boardK 0 -> 1), out over the steps, then ride
 *   stand     on foot at the tower's door after coming out; the first steering mounts the cloud again
 * Reduced motion shortens every ease (a cut), it never changes where things end up.
 */
export type RideMode = 'ride' | 'dismount' | 'walk' | 'lie' | 'rise' | 'stand' | 'enter';
export type Goal = { kind: 'seat' | 'door'; hall: string };
type P = { x: number; z: number };
export type Ride = {
  mode: RideMode; x: number; z: number; heading: number; speed: number; yawRate: number;
  target: P | null; /** the quick ride to a tapped thing */ dash: boolean; goal: Goal | null;
  /** the hall the visitor is on (on foot or lying) */ hall: string | null; /** the hall it is riding out of: not solid until it is clear of it */ lock: string | null;
  spot: { x: number; z: number; bodyYaw: number } | null; t: number; boardK: number; lieK: number; /** waypoints on foot */ path: P[]; /** where to ride after standing up */ after: P | null;
  /** went through the door of My Hall */ doorDone: boolean; /** arrived in front of a favourite's hall whose door was tapped (the scene takes it and sets null) */ knock: string | null;
};
export const createRide = (x: number, z: number, heading: number): Ride => ({ mode: 'ride', x, z, heading, speed: 0, yawRate: 0, target: null, dash: false, goal: null, hall: null, lock: null, spot: null, t: 0, boardK: 1, lieK: 0, path: [], after: null, doorDone: false, knock: null });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const k = (reduced: boolean, sec: number) => (reduced ? sec * 0.35 : sec);

/** the ground in front of a hall's steps (My Hall: the south; a favourite's: the side facing My Hall), `out` units outside its foot */
export function frontOf(h: Hall, out = 0.9): P { if (h.kind === 'my') return { x: 0, z: h.R + out }; const l = Math.hypot(h.cx, h.cz); return { x: h.cx * (1 - (h.R + out) / l), z: h.cz * (1 - (h.R + out) / l) }; }
/** the on-foot way to the tower's door: the tower is on the right of the platform top and the booth on the left, so from the steps a short straight walk in front of both; one waypoint square in front of the door, then the door spot */
export const doorPath = (): P[] => [{ x: HOUSE.doorStand.x, z: HOUSE.doorStand.z + 3.4 }, { x: HOUSE.doorStand.x, z: HOUSE.doorStand.z }];
/**
 * The way into a donut hall: the ring is solid except the steps on the side that faces My Hall, so the visitor walks round outside it the shorter way to the gate, through the gate and in to the hole.
 * Waypoints only (the lying spot is the last target). Pure, tested: never inside the ring's wall (radius innerR..outerR) except at the gate.
 */
export function oshiPath(h: Hall, x: number, z: number): P[] {
  const out: P[] = []; const a0 = Math.atan2(x - h.cx, z - h.cz); const aG = Math.atan2(-h.cx, -h.cz); // the gate faces My Hall (0 = +z)
  const d = wrap(aG - a0); const steps = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 6)));
  const r0 = Math.hypot(x - h.cx, z - h.cz); if (r0 > DONUT.walkR + 0.4 || r0 < DONUT.walkR - 0.4) out.push({ x: h.cx + Math.sin(a0) * DONUT.walkR, z: h.cz + Math.cos(a0) * DONUT.walkR });
  for (let i = 1; i <= steps; i++) { const a = a0 + (d * i) / steps; out.push({ x: h.cx + Math.sin(a) * DONUT.walkR, z: h.cz + Math.cos(a) * DONUT.walkR }); }
  out.push({ x: h.cx + Math.sin(aG) * DONUT.gateR, z: h.cz + Math.cos(aG) * DONUT.gateR }); out.push({ x: h.cx + Math.sin(aG) * (DONUT.innerR - 0.6), z: h.cz + Math.cos(aG) * (DONUT.innerR - 0.6) });
  return out;
}
/** a point inside a hall is not a place to ride to: the nearest free ground instead (a favourite's hall: the front of its steps) */
export function freeGround(x: number, z: number): P {
  const l = Math.hypot(x, z); if (l > EDGE) { x *= EDGE / l; z *= EDGE / l; }
  for (const h of ALL_HALLS) { const d = Math.hypot(x - h.cx, z - h.cz); if (d >= h.R + 0.9) continue; if (h.kind === 'oshi' || d < 1e-3) return frontOf(h); return { x: h.cx + ((x - h.cx) / d) * (h.R + 0.9), z: h.cz + ((z - h.cz) / d) * (h.R + 0.9) }; }
  return { x, z };
}
/** ride there (only on the cloud): forgets what was tapped before. `dash` = a tapped thing is waiting there */
export function setTarget(r: Ride, x: number, z: number, dash = false): void { if (r.mode !== 'ride') return; r.goal = null; r.dash = dash; r.target = freeGround(x, z); }
/** let go of the screen: stop here */
export function halt(r: Ride): void { if (r.mode === 'ride' && !r.dash && !r.goal) r.target = null; }
/** the visitor tapped a seat or a door */
export function goTo(r: Ride, goal: Goal, stage = 8): boolean {
  const h = hallById(goal.hall); if (!h || r.doorDone || r.mode === 'dismount' || r.mode === 'enter') return false; if (goal.kind === 'door' && h.kind === 'my' && !houseHasDoor(stage)) return false;
  if (r.mode === 'ride') { r.goal = goal; r.dash = true; r.target = frontOf(h); return true; }
  if (r.hall !== h.id || (goal.kind === 'door' && h.kind === 'oshi')) { r.goal = goal; return standUp(r, frontOf(h)); } // another hall: off this one first
  r.goal = goal; if (r.lieK > 0) { r.mode = 'rise'; r.t = 0; return true; } onFoot(r, h); return true;
}
function onFoot(r: Ride, h: Hall): void {
  const door = r.goal?.kind === 'door'; r.mode = 'walk'; r.t = 0; r.speed = 0; r.boardK = 0; r.hall = h.id;
  if (door) { r.spot = { x: HOUSE.doorStand.x, z: HOUSE.doorStand.z, bodyYaw: Math.PI }; r.path = doorPath(); } else { r.spot = lieSpotOf(h, r, LIE.rest); r.path = h.kind === 'oshi' ? oshiPath(h, r.x, r.z) : []; }
}
/** stand up / mount the cloud and ride out (to `after`, or just in front of the steps). Only while lying, walking or standing on foot */
export function standUp(r: Ride, after: P | null = null): boolean {
  if (r.mode !== 'lie' && r.mode !== 'walk' && r.mode !== 'stand') return false;
  if (!after) r.goal = null; r.after = after; r.mode = 'rise'; r.t = 0; r.target = null; r.path = []; return true;
}
/** back from the tower: standing at its door on foot, the Bati beside */
export function standAtDoor(r: Ride): void { Object.assign(r, createRide(HOUSE.doorStand.x, HOUSE.doorStand.z + 0.6, 0), { mode: 'stand', hall: 'my', boardK: 0 }); }
/** back from a favourite's room: on the cloud in front of its steps, looking at it */
export function waitAt(r: Ride, h: Hall): void { const p = frontOf(h); Object.assign(r, createRide(p.x, p.z, h.kind === 'my' ? Math.PI : Math.atan2(h.cx, h.cz))); }

/** the next point to ride to on the way to `t`: round any hall that stands between (tested: the way never crosses a hall) */
export function wayRound(x: number, z: number, t: P, lock: string | null): P {
  const dx = t.x - x, dz = t.z - z, L = Math.hypot(dx, dz); if (L < 1e-3) return t; const ux = dx / L, uz = dz / L; let best: { s: number; p: P } | null = null;
  for (const h of ALL_HALLS) {
    if (h.id === lock) continue; const s = (h.cx - x) * ux + (h.cz - z) * uz; if (s <= 0 || s >= L) continue; const px = x + ux * s - h.cx, pz = z + uz * s - h.cz, d = Math.hypot(px, pz), R = h.R + 0.6; if (d >= R || (best && best.s < s)) continue;
    const [nx, nz] = d > 0.05 ? [px / d, pz / d] : [uz, -ux]; const at = (q: 1 | -1): P => ({ x: h.cx + q * nx * (h.R + 4.2), z: h.cz + q * nz * (h.R + 4.2) }), p = at(1); best = { s, p: Math.hypot(p.x, p.z) > EDGE ? at(-1) : p }; // round on the nearer side, but never behind a favourite's hall (its sweets building stands there)
  }
  return best?.p ?? t;
}
export function stepRide(r: Ride, dt: number, o: { reduced?: boolean } = {}): void {
  const red = !!o.reduced; r.t += dt;
  if (r.mode === 'ride') {
    if (r.target) {
      const dist = Math.hypot(r.target.x - r.x, r.target.z - r.z); // off a hall the way always leads over its steps first
      if (dist < MOVE.arrive) {
        r.target = null; r.dash = false; const g = r.goal, h = hallById(g?.hall ?? null);
        if (g && h) { if (g.kind === 'door' && h.kind === 'oshi') { r.goal = null; r.knock = h.id; } else { r.mode = 'dismount'; r.t = 0; r.hall = h.id; r.lock = null; } return; }
      } else {
        const from = hallById(r.lock), w = from && Math.hypot(r.x - from.cx, r.z - from.cz) < from.R ? frontOf(from, 3) : wayRound(r.x, r.z, r.target, r.lock), want = Math.atan2(w.x - r.x, w.z - r.z), dh = wrap(want - r.heading), cruise = r.dash ? MOVE.dash : MOVE.cruise, maxTurn = MOVE.turnRate * (cruise / MOVE.cruise) * dt;
        const turn = Math.max(-maxTurn, Math.min(maxTurn, dh)); r.heading = wrap(r.heading + turn); r.yawRate = turn / Math.max(dt, 1e-6);
        const v = cruise * Math.min(1, dist / (r.dash ? 9 : 6)) * (1 - 0.45 * Math.min(1, Math.abs(dh) / 1.2)); r.speed += Math.max(-MOVE.brake * dt, Math.min(MOVE.accel * (r.dash ? 1.6 : 1) * dt, v - r.speed));
      }
    }
    if (!r.target) { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.yawRate *= 0.8; }
    r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt;
    if (r.lock) { const h = hallById(r.lock); if (!h || Math.hypot(r.x - h.cx, r.z - h.cz) > h.R + 0.4) r.lock = null; }
    for (const h of ALL_HALLS) { if (h.id === r.lock) continue; const d = Math.hypot(r.x - h.cx, r.z - h.cz), R = h.R + 0.3; if (d < R) { const nx = d > 1e-3 ? (r.x - h.cx) / d : 0, nz = d > 1e-3 ? (r.z - h.cz) / d : 1; r.x = h.cx + nx * R; r.z = h.cz + nz * R; } } // a hall is solid
    return;
  }
  if (r.mode === 'dismount') {
    const u = Math.min(1, r.t / k(red, MOVE.dismountSec)); r.boardK = 1 - u; r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.yawRate = 0;
    if (u >= 1) onFoot(r, hallById(r.hall) ?? MY_HALL); return;
  }
  if (r.mode === 'walk') {
    const s = r.spot; if (!s) { r.mode = 'lie'; r.t = 0; return; }
    const wp = r.path[0] ?? s, dx = wp.x - r.x, dz = wp.z - r.z, dist = Math.hypot(dx, dz);
    if (dist > 1e-3) r.heading = wrap(r.heading + wrap(Math.atan2(dx, dz) - r.heading) * Math.min(1, dt * (red ? 30 : 8)));
    const step = (red ? MOVE.walk * 2.5 : MOVE.walk) * dt;
    if (dist > Math.max(step, 0.25)) { r.x += (dx / dist) * step; r.z += (dz / dist) * step; r.speed = step / Math.max(dt, 1e-6); return; }
    if (r.path.length) { r.path.shift(); return; }
    r.x = s.x; r.z = s.z; r.speed = 0; r.t = 0; const door = r.goal?.kind === 'door'; r.goal = null; if (door) { r.mode = 'enter'; r.heading = Math.PI; } else r.mode = 'lie'; return;
  }
  if (r.mode === 'stand') { r.speed = 0; return; }
  if (r.mode === 'enter') { r.speed = 0; if (r.t >= k(red, MOVE.enterSec)) r.doorDone = true; return; }
  if (r.mode === 'lie') { r.speed = 0; r.lieK = Math.min(1, r.lieK + dt / k(red, MOVE.lieSec)); if (r.spot) r.heading = wrap(r.heading + wrap(r.spot.bodyYaw - r.heading) * Math.min(1, dt * 6)); return; }
  // rise
  r.lieK = Math.max(0, r.lieK - dt / k(red, MOVE.riseSec)); if (r.lieK > 0) return; const h = hallById(r.hall);
  if (h && r.goal?.hall === h.id && !r.after) { onFoot(r, h); return; } // from the rug straight to the door
  r.boardK = Math.min(1, r.boardK + dt / k(red, MOVE.boardBackSec)); if (r.boardK < 1) return;
  r.lock = r.hall; r.mode = 'ride'; r.t = 0; r.spot = null; r.hall = null; r.dash = !!r.goal; r.target = r.after ?? (h ? frontOf(h, 3.5) : null); r.after = null;
  if (r.target) r.heading = Math.atan2(r.target.x - r.x, r.target.z - r.z);
}
/** the ground height under the rider (the scene sets the board / animal on it) */
export const rideY = (r: Ride): number => groundHeight(r.x, r.z);
