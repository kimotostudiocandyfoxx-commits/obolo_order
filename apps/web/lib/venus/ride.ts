import { MOVE, LIE, HOUSE, DONUT, hallById, houseHasDoor, ALL_HALLS, type Hall } from './config';
import { groundHeight, lieSpotOf } from './bowl';

/**
 * The Venus ride / walk / lie-down state machine (VENUS-DESIGN-V2 section 3). Pure: `stepRide(state, dt, opts)` advances it, the scene only draws it.
 *   ride      on the cloud board; steering = a target point (tap / drag on the ground); cruise 7 u/s, turn rate <= 1.6 rad/s, eased stop
 *   dismount  the board crosses a rim (hysteresis) -> it folds into the cloud Bati (boardK 1 -> 0 over 0.8 s), the speed dies
 *   walk      the animal walks (3 u/s) to its lying spot on the slope
 *   lie       lies back on the slope (lieK 0 -> 1 over 1.2 s); the lying camera takes over
 *   rise      standing up (lieK 1 -> 0 over 1.0 s), the board returns (boardK 0 -> 1), then ride again, leaving the bowl
 * Reduced motion shortens every ease (a cut), it never changes where things end up.
 */
export type RideMode = 'ride' | 'dismount' | 'walk' | 'lie' | 'rise' | 'stand' | 'enter';
export type Ride = {
  mode: RideMode; x: number; z: number; heading: number; speed: number; yawRate: number;
  target: { x: number; z: number } | null; hall: string | null; /** a hall that cannot be entered again until the rider is clear of it */ lock: string | null;
  spot: { x: number; z: number; bodyYaw: number } | null; t: number; boardK: number; lieK: number;
  /** the rider wants the HOUSE DOOR (the walk goes to the door, not to a lying spot); when it arrives the mode becomes 'enter' and `doorDone` turns true once */
  wantDoor: boolean; toDoor: boolean; doorDone: boolean;
  /** waypoints on foot (round the booth to the door) */ path: { x: number; z: number }[];
};
export const createRide = (x: number, z: number, heading: number): Ride => ({ mode: 'ride', x, z, heading, speed: 0, yawRate: 0, target: null, hall: null, lock: null, spot: null, t: 0, boardK: 1, lieK: 0, wantDoor: false, toDoor: false, doorDone: false, path: [] });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const k = (reduced: boolean, sec: number) => (reduced ? sec * 0.35 : sec);


/** the on-foot way to the door: out to a ring round the booth (radius 6.4), round the shorter way to the north, then to the door; never through the booth */
export function doorPath(x: number, z: number): { x: number; z: number }[] {
  const RR = 6.4; const out: { x: number; z: number }[] = []; const r0 = Math.hypot(x, z); const a0 = Math.atan2(x, z); // 0 = +z (south), pi = north
  if (r0 < RR - 0.3) out.push({ x: Math.sin(a0) * RR, z: Math.cos(a0) * RR });
  const aT = a0 >= 0 ? Math.PI : -Math.PI; const steps = Math.max(1, Math.ceil(Math.abs(aT - a0) / (Math.PI / 4)));
  for (let k = 1; k <= steps; k++) { const a = a0 + ((aT - a0) * k) / steps; if (r0 >= RR - 0.3 && k === 0) continue; out.push({ x: Math.sin(a) * RR, z: Math.cos(a) * RR }); }
  for (const q of HOUSE.stair) out.push({ x: q.x, z: q.z });
  out.push({ x: HOUSE.doorStand.x, z: HOUSE.doorStand.z }); return out;
}
/**
 * The way into a donut hall (推しホール): the ring is solid except the stair gap on the side that faces My Hall, so the rider (dismounted just outside the ring) walks round outside it the shorter way to the gate, through the gate and in to the hole.
 * Waypoints only (the lying spot is the last target). Pure, tested: never inside the ring's wall (radius innerR..outerR) except at the gate.
 */
export function oshiPath(h: Hall, x: number, z: number): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = []; const a0 = Math.atan2(x - h.cx, z - h.cz); const aG = Math.atan2(-h.cx, -h.cz); // the gate faces My Hall (0 = +z)
  let d = wrap(aG - a0); const steps = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 6)));
  const r0 = Math.hypot(x - h.cx, z - h.cz); if (r0 > DONUT.walkR + 0.4 || r0 < DONUT.walkR - 0.4) out.push({ x: h.cx + Math.sin(a0) * DONUT.walkR, z: h.cz + Math.cos(a0) * DONUT.walkR });
  for (let k = 1; k <= steps; k++) { const a = a0 + (d * k) / steps; out.push({ x: h.cx + Math.sin(a) * DONUT.walkR, z: h.cz + Math.cos(a) * DONUT.walkR }); }
  out.push({ x: h.cx + Math.sin(aG) * DONUT.gateR, z: h.cz + Math.cos(aG) * DONUT.gateR }); out.push({ x: h.cx + Math.sin(aG) * (DONUT.innerR - 0.6), z: h.cz + Math.cos(aG) * (DONUT.innerR - 0.6) });
  return out;
}
const setDoorSpot = (r: Ride): void => { r.spot = { x: HOUSE.doorStand.x, z: HOUSE.doorStand.z, bodyYaw: Math.PI }; r.path = doorPath(r.x, r.z); };
export function setTarget(r: Ride, x: number, z: number): void { if (r.mode === 'ride') r.target = { x, z }; }
/** stand up: only while lying (or walking to the spot) */
export function standUp(r: Ride): boolean {
  if (r.mode !== 'lie' && r.mode !== 'walk' && r.mode !== 'stand') return false;
  r.mode = 'rise'; r.t = 0; r.target = null; r.toDoor = false; return true;
}
/** the door of the house mushroom (only when the house has a door at this growth stage): riding in = dismount at the rim and walk to the door; lying / walking / standing = get up and walk there */
export function goDoor(r: Ride, stage: number): boolean {
  if (!houseHasDoor(stage) || r.doorDone || r.mode === 'dismount' || r.mode === 'enter') return false;
  r.wantDoor = true;
  if (r.mode === 'ride') { r.target = { x: HOUSE.doorStand.x, z: HOUSE.doorStand.z }; return true; }
  r.hall = r.hall ?? 'my';
  if (r.mode === 'lie' && r.lieK > 0) { r.mode = 'rise'; r.t = 0; r.target = null; return true; } // get up first, then walk to the door
  r.mode = 'walk'; r.t = 0; r.toDoor = true; setDoorSpot(r); return true;
}
/** back from the house: standing at the door on foot, the Bati beside */
export function standAtDoor(r: Ride): void { r.mode = 'stand'; r.hall = 'my'; r.x = HOUSE.doorStand.x; r.z = HOUSE.doorStand.z + 0.6; r.heading = 0; r.speed = 0; r.boardK = 0; r.lieK = 0; r.spot = null; r.target = null; r.wantDoor = false; r.toDoor = false; r.doorDone = false; r.lock = null; }
/** tap the slope while lying: lie somewhere else (walk there) */
export function relocate(r: Ride, x: number, z: number): boolean {
  const h = hallById(r.hall); if (!h || (r.mode !== 'lie' && r.mode !== 'walk' && r.mode !== 'stand')) return false;
  const d = Math.hypot(x - h.cx, z - h.cz); const f = (d - h.pedestalR * 0.3) / (h.pedestalR * 0.7);
  const fc = Math.max(LIE.band[0], Math.min(LIE.band[1], f));
  r.spot = lieSpotOf(h, { x, z }, fc); r.path = []; r.mode = 'walk'; r.t = 0; r.toDoor = false; r.wantDoor = false; return true;
}

export function stepRide(r: Ride, dt: number, o: { reduced?: boolean } = {}): void {
  const red = !!o.reduced;
  r.t += dt;
  if (r.mode === 'ride') {
    if (r.target) {
      const dx = r.target.x - r.x, dz = r.target.z - r.z, dist = Math.hypot(dx, dz);
      if (dist < MOVE.arrive) { r.target = null; }
      else {
        const want = Math.atan2(dx, dz); const dh = wrap(want - r.heading); const maxTurn = MOVE.turnRate * dt;
        const turn = Math.max(-maxTurn, Math.min(maxTurn, dh)); r.heading = wrap(r.heading + turn); r.yawRate = turn / Math.max(dt, 1e-6);
        const slow = Math.min(1, dist / 6), turnSlow = 1 - 0.45 * Math.min(1, Math.abs(dh) / 1.2);
        const v = MOVE.cruise * slow * turnSlow; r.speed += Math.max(-MOVE.brake * dt, Math.min(MOVE.accel * dt, v - r.speed));
      }
    }
    if (!r.target) { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.yawRate *= 0.8; }
    r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt;
    // clear of the locked hall again? (the rim + hysteresis)
    if (r.lock) { const h = hallById(r.lock); if (!h || Math.hypot(r.x - h.cx, r.z - h.cz) > h.R + MOVE.rimHyst) r.lock = null; }
    for (const h of ALL_HALLS) {
      if (h.id === r.lock) continue;
      if (Math.hypot(r.x - h.cx, r.z - h.cz) < h.R - 0.2) { r.mode = 'dismount'; r.t = 0; r.hall = h.id; r.target = null; if (r.wantDoor && h.id === 'my') { r.toDoor = true; setDoorSpot(r); } else { r.wantDoor = false; r.spot = lieSpotOf(h, { x: r.x, z: r.z }, LIE.rest); r.path = h.kind === 'oshi' ? oshiPath(h, r.x, r.z) : []; } break; }
    }
    return;
  }
  if (r.mode === 'dismount') {
    const dur = k(red, MOVE.dismountSec); const u = Math.min(1, r.t / dur);
    r.boardK = 1 - u; r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt; r.yawRate = 0;
    if (u >= 1) { r.mode = 'walk'; r.t = 0; r.speed = 0; r.boardK = 0; }
    return;
  }
  if (r.mode === 'walk') {
    const s = r.spot; if (!s) { r.mode = 'lie'; r.t = 0; return; }
    const wp = r.path.length ? r.path[0] : s; const last = !r.path.length || r.path.length === 1;
    const dx = wp.x - r.x, dz = wp.z - r.z, dist = Math.hypot(dx, dz);
    if (dist > 1e-3) r.heading = wrap(r.heading + wrap(Math.atan2(dx, dz) - r.heading) * Math.min(1, dt * (red ? 30 : 8)));
    const step = (red ? MOVE.walk * 2.5 : MOVE.walk) * dt;
    if (dist <= Math.max(step, 0.25)) {
      if (!last) { r.path.shift(); return; }
      r.path = []; r.x = s.x; r.z = s.z; r.speed = 0; r.t = 0; if (r.toDoor) { r.mode = 'enter'; r.heading = Math.PI; } else r.mode = 'lie';
    } else { r.x += (dx / dist) * step; r.z += (dz / dist) * step; r.speed = step / Math.max(dt, 1e-6); }
    return;
  }
  if (r.mode === 'stand') { r.speed = 0; return; }
  if (r.mode === 'enter') { r.speed = 0; if (r.t >= k(red, 0.7)) r.doorDone = true; return; }
  if (r.mode === 'lie') {
    r.speed = 0; r.lieK = Math.min(1, r.lieK + dt / k(red, MOVE.lieSec));
    if (r.spot) r.heading = wrap(r.heading + wrap(r.spot.bodyYaw - r.heading) * Math.min(1, dt * 6));
    return;
  }
  // rise
  r.lieK = Math.max(0, r.lieK - dt / k(red, MOVE.riseSec));
  if (r.lieK <= 0) {
    if (r.wantDoor) { r.mode = 'walk'; r.t = 0; r.toDoor = true; setDoorSpot(r); return; }
    r.boardK = Math.min(1, r.boardK + dt / k(red, MOVE.boardBackSec));
    if (r.boardK >= 1) {
      const h = hallById(r.hall);
      r.lock = r.hall; r.mode = 'ride'; r.t = 0; r.spot = null; r.hall = null;
      if (h) { const a = Math.atan2(r.x - h.cx, r.z - h.cz); r.heading = a; r.target = { x: h.cx + Math.sin(a) * (h.R + 3), z: h.cz + Math.cos(a) * (h.R + 3) }; }
    }
  }
}
/** the ground height under the rider (the scene sets the board / animal on it) */
export const rideY = (r: Ride): number => groundHeight(r.x, r.z);
export const currentHall = (r: Ride): Hall | null => hallById(r.hall);
