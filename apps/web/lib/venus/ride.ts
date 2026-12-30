import { MOVE, LIE, hallById, ALL_HALLS, type Hall } from './config';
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
export type RideMode = 'ride' | 'dismount' | 'walk' | 'lie' | 'rise';
export type Ride = {
  mode: RideMode; x: number; z: number; heading: number; speed: number; yawRate: number;
  target: { x: number; z: number } | null; hall: string | null; /** a hall that cannot be entered again until the rider is clear of it */ lock: string | null;
  spot: { x: number; z: number; bodyYaw: number } | null; t: number; boardK: number; lieK: number;
};
export const createRide = (x: number, z: number, heading: number): Ride => ({ mode: 'ride', x, z, heading, speed: 0, yawRate: 0, target: null, hall: null, lock: null, spot: null, t: 0, boardK: 1, lieK: 0 });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const k = (reduced: boolean, sec: number) => (reduced ? sec * 0.35 : sec);

export function setTarget(r: Ride, x: number, z: number): void { if (r.mode === 'ride') r.target = { x, z }; }
/** stand up: only while lying (or walking to the spot) */
export function standUp(r: Ride): boolean {
  if (r.mode !== 'lie' && r.mode !== 'walk') return false;
  r.mode = 'rise'; r.t = 0; r.target = null; return true;
}
/** tap the slope while lying: lie somewhere else (walk there) */
export function relocate(r: Ride, x: number, z: number): boolean {
  const h = hallById(r.hall); if (!h || (r.mode !== 'lie' && r.mode !== 'walk')) return false;
  const d = Math.hypot(x - h.cx, z - h.cz); const f = (d - h.pedestalR) / (h.R - h.pedestalR);
  const fc = Math.max(LIE.band[0], Math.min(LIE.band[1], f));
  r.spot = lieSpotOf(h, { x, z }, fc); r.mode = 'walk'; r.t = 0; return true;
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
      if (Math.hypot(r.x - h.cx, r.z - h.cz) < h.R - 0.2) { r.mode = 'dismount'; r.t = 0; r.hall = h.id; r.target = null; r.spot = lieSpotOf(h, { x: r.x, z: r.z }, LIE.rest); break; }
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
    const dx = s.x - r.x, dz = s.z - r.z, dist = Math.hypot(dx, dz);
    if (dist > 1e-3) r.heading = wrap(r.heading + wrap(Math.atan2(dx, dz) - r.heading) * Math.min(1, dt * (red ? 30 : 8)));
    const step = (red ? MOVE.walk * 2.5 : MOVE.walk) * dt;
    if (dist <= Math.max(step, 0.25)) { r.x = s.x; r.z = s.z; r.mode = 'lie'; r.t = 0; r.speed = 0; }
    else { r.x += (dx / dist) * step; r.z += (dz / dist) * step; r.speed = step / Math.max(dt, 1e-6); }
    return;
  }
  if (r.mode === 'lie') {
    r.speed = 0; r.lieK = Math.min(1, r.lieK + dt / k(red, MOVE.lieSec));
    if (r.spot) r.heading = wrap(r.heading + wrap(r.spot.bodyYaw - r.heading) * Math.min(1, dt * 6));
    return;
  }
  // rise
  r.lieK = Math.max(0, r.lieK - dt / k(red, MOVE.riseSec));
  if (r.lieK <= 0) {
    r.boardK = Math.min(1, r.boardK + dt / k(red, MOVE.boardBackSec));
    if (r.boardK >= 1) {
      const h = hallById(r.hall); r.lock = r.hall; r.mode = 'ride'; r.t = 0; r.spot = null; r.hall = null;
      if (h) { const a = Math.atan2(r.x - h.cx, r.z - h.cz); r.heading = a; r.target = { x: h.cx + Math.sin(a) * (h.R + 3), z: h.cz + Math.cos(a) * (h.R + 3) }; }
    }
  }
}
/** the ground height under the rider (the scene sets the board / animal on it) */
export const rideY = (r: Ride): number => groundHeight(r.x, r.z);
export const currentHall = (r: Ride): Hall | null => hallById(r.hall);
