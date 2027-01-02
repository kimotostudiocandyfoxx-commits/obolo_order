import { routeOf } from './ground';
import { ALL_SITES, MOVE, myStand, seatOf, siteAt, siteById, type Site } from './config';

/**
 * Ride and walk on My Mars, a pure state machine (no three.js): ride (one thumb: tap / drag a target) -> dismount -> walk -> watch (in front of an oshi theatre) or door (My Theatre: the host opens the inside) or sit (on a theatre's cushion, for Showtime) -> mount -> ride.
 * Unlike Pluto the walk starts only when the TARGET lies in a theatre's circle, so riding past a theatre never stops you (the ring is compact), and every theatre is solid: both the ride and the walk slide round it.
 */
export type Mode = 'ride' | 'dismount' | 'walk' | 'watch' | 'door' | 'sit' | 'mount';
export type Ride = { mode: Mode; x: number; z: number; heading: number; speed: number; yawRate: number; target: { x: number; z: number } | null; site: string | null; t: number; rideK: number; doorDone: boolean; /** walking to / sitting on the cushion of `site`, not to its door */ seat: boolean; /** the rest of the way along the paths; null = not looked up yet */ route: { x: number; z: number }[] | null; /** how the target was given: `free` = a place, not a theatre's door (only a tapped door leads in), `path` = along the paths, `dash` = faster */ how: RideHow };
export type RideHow = { free?: boolean; path?: boolean; dash?: boolean; /** to the cushion of this theatre */ seat?: string };
export const createRide = (x: number, z: number, heading: number): Ride => ({ mode: 'ride', x, z, heading, speed: 0, yawRate: 0, target: null, site: null, t: 0, rideK: 1, doorDone: false, seat: false, route: null, how: {} });
export const setTarget = (r: Ride, x: number, z: number, how: RideHow = { dash: true }): void => { if (r.mode === 'ride') { r.target = { x, z }; r.route = null; r.how = how; } };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const goalOf = (s: Site, stage: number): { x: number; z: number } => { const p = s.kind === 'my' ? myStand(stage) : s.stand; return { x: s.cx + p.x, z: s.cz + p.z }; };
/** the heading toward (tx, tz) that goes round a theatre standing in the way (tangent on the shorter side; dead centre goes round clockwise) */
export function steer(x: number, z: number, tx: number, tz: number): number {
  let a = Math.atan2(tx - x, tz - z); const dist = Math.hypot(tx - x, tz - z);
  for (const s of ALL_SITES) {
    const dx = s.cx - x, dz = s.cz - z, d = Math.hypot(dx, dz), R = s.solid + 0.9; if (d > dist + R || d < 1e-6) continue;
    const c = Math.atan2(dx, dz), off = wrap(a - c), half = d <= R ? Math.PI / 2 : Math.asin(R / d); if (Math.abs(off) >= half) continue;
    const k = dist > 1e-6 ? Math.max(0, Math.min(1, ((tx - x) * dx + (tz - z) * dz) / (dist * dist))) : 0; if (Math.hypot(x + (tx - x) * k - s.cx, z + (tz - z) * k - s.cz) >= s.solid) continue; // the straight way stays outside it
    a = wrap(c + (off < 0 ? -1 : 1) * half);
  }
  return a;
}
const pushOut = (r: Ride): void => { for (const s of ALL_SITES) { const dx = r.x - s.cx, dz = r.z - s.cz, d = Math.hypot(dx, dz); if (d < s.solid) { const k = d < 1e-6 ? 0 : s.solid / d; r.x = d < 1e-6 ? s.cx : s.cx + dx * k; r.z = d < 1e-6 ? s.cz + s.solid : s.cz + dz * k; } } };
export function stepRide(r: Ride, dt: number, o: { stage: number; reduced?: boolean }): void {
  r.t += dt; const fwd = () => { r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt; pushOut(r); };
  if (r.mode === 'ride') {
    r.rideK = Math.min(1, r.rideK + dt / MOVE.standSec);
    if (r.target) {
      const sit = !!r.how.seat, s = sit ? siteById(r.how.seat!) : r.how.free ? null : siteAt(r.target.x, r.target.z); const g = s ? (sit ? seatOf(s) : goalOf(s, o.stage)) : null;
      if (s && g && ((!sit && Math.hypot(r.x - s.cx, r.z - s.cz) < s.R) || Math.hypot(g.x - r.x, g.z - r.z) < (sit ? 3.2 : MOVE.arrive + 0.4))) { r.mode = 'dismount'; r.seat = sit; r.site = s.id; r.t = 0; r.target = null; return; }
      if (!r.route) r.route = g ? routeOf(r.x, r.z, g.x, g.z) : r.how.path ? routeOf(r.x, r.z, r.target.x, r.target.z) : []; while (r.route.length && (Math.hypot(r.route[0].x - r.x, r.route[0].z - r.z) < 2.4 || (r.route.length > 1 && Math.hypot(r.route[1].x - r.x, r.route[1].z - r.z) < Math.hypot(r.route[1].x - r.route[0].x, r.route[1].z - r.route[0].z)))) r.route.shift(); const via = r.route[0];
      const tx = via ? via.x : g ? g.x : r.target.x, tz = via ? via.z : g ? g.z : r.target.z, d = via ? 9 : Math.hypot(tx - r.x, tz - r.z);
      if (d < MOVE.arrive) r.target = null;
      else { const diff = wrap(steer(r.x, r.z, tx, tz) - r.heading), fast = r.how.dash && d > 6 ? MOVE.dash : 1, m = MOVE.turnRate * (r.how.dash ? MOVE.dash : 1) * dt, turn = Math.max(-m, Math.min(m, diff)); r.heading = wrap(r.heading + turn); r.yawRate = turn / Math.max(dt, 1e-6); const want = Math.min(MOVE.cruise * fast * Math.max(0.3, 1 - Math.abs(diff) / 1.5) * Math.min(1, 0.35 + d / 4), Math.sqrt(8 * d)); /* it can still stop in time */ r.speed += Math.max(-MOVE.brake * dt, Math.min(MOVE.accel * dt, want - r.speed)); }
    }
    if (!r.target) { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.yawRate *= 0.8; }
    fwd(); return;
  }
  if (r.mode === 'dismount') { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.rideK = Math.max(0, r.rideK - dt / MOVE.dismountSec); fwd(); if (r.t >= MOVE.dismountSec * (o.reduced ? 0.5 : 1)) { r.mode = 'walk'; r.t = 0; r.rideK = 0; } return; }
  if (r.mode === 'walk') {
    const s = siteById(r.site), g = s ? (r.seat ? seatOf(s) : goalOf(s, o.stage)) : null; if (!s || !g) { r.mode = 'mount'; r.t = 0; return; }
    const d = Math.hypot(g.x - r.x, g.z - r.z); if (d < 0.2) { r.speed = 0; r.heading = Math.PI; r.mode = r.seat ? 'sit' : s.kind === 'my' ? 'door' : 'watch'; r.doorDone = !r.seat && s.kind === 'my'; r.t = 0; return; }
    r.heading = steer(r.x, r.z, g.x, g.z); r.speed = Math.min(MOVE.walk, d / Math.max(dt, 1e-6)); fwd(); return;
  }
  if (r.mode === 'mount') { r.rideK = Math.min(1, r.rideK + dt / MOVE.standSec); if (r.t >= MOVE.standSec * (o.reduced ? 0.5 : 1)) { r.mode = 'ride'; r.t = 0; r.rideK = 1; r.site = null; r.doorDone = false; r.seat = false; } }
}
export const leave = (r: Ride): void => { if (r.mode === 'watch' || r.mode === 'door' || r.mode === 'sit' || r.mode === 'walk') { r.mode = 'mount'; r.t = 0; r.doorDone = false; } };
