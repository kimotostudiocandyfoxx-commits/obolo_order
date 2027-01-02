import { MOVE, MY, OSHI, hasDoor, siteAt, siteById, type Site } from './config';

/**
 * Ride, walk, stop: a pure state machine (the Pluto one is the pattern). ride = on the Bati towards a tap target; dismount = stepping off at a landing place; walk = on foot to the stair / the door (never through My Balloon); nook = at a 推しのバルーン, its works are
 * shown; door = at My Balloon's door (the host opens the inside); mount = back onto the Bati.
 */
export type Mode = 'ride' | 'dismount' | 'walk' | 'nook' | 'door' | 'mount';
export type Ride = { mode: Mode; x: number; z: number; heading: number; speed: number; yawRate: number; target: { x: number; z: number } | null; site: string | null; t: number; batiK: number; doorDone: boolean; /** a place just left is ignored until the Bati is out of it */ skip: string | null };
export const createRide = (x: number, z: number, heading: number): Ride => ({ mode: 'ride', x, z, heading, speed: 0, yawRate: 0, target: null, site: null, t: 0, batiK: 1, doorDone: false, skip: null });
export const setTarget = (r: Ride, x: number, z: number): void => { if (r.mode === 'ride') r.target = { x, z }; };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const goalOf = (s: Site, stage: number): { x: number; z: number } | null => (s.kind === 'oshi' ? { x: s.cx + OSHI.stand.x, z: s.cz + OSHI.stand.z } : hasDoor(stage) ? { x: MY.stand.x, z: MY.stand.z } : null);
/** the next point to walk to: round the balloon's body when the straight line would cross it */
export function walkVia(x: number, z: number, g: { x: number; z: number }): { x: number; z: number } {
  const c = MY.body + 1.2; const dx = g.x - x, dz = g.z - z, l2 = dx * dx + dz * dz; if (l2 < 1e-6) return g; const t = Math.max(0, Math.min(1, -(x * dx + z * dz) / l2)); if (Math.hypot(x + dx * t, z + dz * t) >= c - 0.05) return g;
  const a = Math.atan2(x, z), side = wrap(Math.atan2(g.x, g.z) - a) >= 0 ? 1 : -1, r = (c + 0.3) / Math.cos(0.5), b = a + side * 0.5; return { x: Math.sin(b) * r, z: Math.cos(b) * r };
}
export function stepRide(r: Ride, dt: number, o: { stage: number; reduced?: boolean }): void {
  r.t += dt; const go = () => { r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt; };
  if (r.mode === 'ride') {
    r.batiK = Math.min(1, r.batiK + dt / MOVE.standSec);
    if (r.target) {
      const dx = r.target.x - r.x, dz = r.target.z - r.z;
      if (Math.hypot(dx, dz) < MOVE.arrive) r.target = null;
      else { const diff = wrap(Math.atan2(dx, dz) - r.heading), m = MOVE.turnRate * dt, turn = Math.max(-m, Math.min(m, diff)); r.heading = wrap(r.heading + turn); r.yawRate = turn / Math.max(dt, 1e-6); r.speed = Math.min(MOVE.cruise * Math.max(0.35, 1 - Math.abs(diff) / 1.6), r.speed + MOVE.accel * dt); }
    }
    if (!r.target) { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.yawRate *= 0.8; }
    go(); const s = siteAt(r.x, r.z); if (!s || s.id !== r.skip) r.skip = null;
    if (s && s.id !== r.skip && Math.hypot(r.x - s.cx, r.z - s.cz) < s.R - MOVE.rim && r.speed > 0.01 && goalOf(s, o.stage)) { r.mode = 'dismount'; r.site = s.id; r.t = 0; r.target = null; }
    const d = Math.hypot(r.x, r.z); if (d < MY.body + 1.4 && d > 1e-3) { r.x *= (MY.body + 1.4) / d; r.z *= (MY.body + 1.4) / d; } // never through My Balloon (a stage without a door, or leaving)
    return;
  }
  if (r.mode === 'dismount') { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.batiK = Math.max(0, r.batiK - dt / MOVE.dismountSec); go(); if (r.t >= MOVE.dismountSec * (o.reduced ? 0.5 : 1)) { r.mode = 'walk'; r.t = 0; r.batiK = 0; } return; }
  if (r.mode === 'walk') {
    const s = siteById(r.site), g = s ? goalOf(s, o.stage) : null; if (!s || !g) { r.mode = 'mount'; r.t = 0; return; }
    if (Math.hypot(g.x - r.x, g.z - r.z) < 0.25) { r.speed = 0; r.heading = s.kind === 'my' ? Math.PI : Math.atan2(s.cx - r.x, s.cz - r.z); if (s.kind === 'my') { r.mode = 'door'; r.doorDone = true; } else r.mode = 'nook'; r.t = 0; return; }
    const v = s.kind === 'my' ? walkVia(r.x, r.z, g) : g; const dx = v.x - r.x, dz = v.z - r.z; r.heading = Math.atan2(dx, dz); r.speed = Math.min(MOVE.walk, Math.hypot(dx, dz) / Math.max(dt, 1e-6)); go(); return;
  }
  if (r.mode === 'mount') { r.batiK = Math.min(1, r.batiK + dt / MOVE.standSec); if (r.t >= MOVE.standSec * (o.reduced ? 0.5 : 1)) { r.mode = 'ride'; r.t = 0; r.batiK = 1; r.skip = r.site; r.site = null; r.doorDone = false; } }
}
export const leave = (r: Ride): void => { if (r.mode === 'nook' || r.mode === 'door' || r.mode === 'walk') { r.mode = 'mount'; r.t = 0; r.doorDone = false; } };
