import { MOVE, OSHI, bodyAt, siteAt, standAt, siteById, type Site } from './config';

/**
 * Ride, walk, stop: a pure state machine (the Pluto one is the pattern). ride = on the Bati towards a tap target; dismount = stepping off at a landing place; walk = on foot to the stair / the door (never through My Balloon); nook = at a 推しのバルーン, its works are
 * shown; door = at My Balloon's door (the host opens the inside); mount = back onto the Bati.
 */
export type Mode = 'ride' | 'dismount' | 'walk' | 'nook' | 'door' | 'mount';
export type Ride = { mode: Mode; x: number; z: number; heading: number; speed: number; yawRate: number; target: { x: number; z: number } | null; site: string | null; t: number; batiK: number; doorDone: boolean; /** a place just left is ignored until the Bati is out of it */ skip: string | null; /** the place whose door was tapped: the Bati dashes there and the visitor goes in */ dash: string | null; dashV: number; /** a dash to a floating work ends here */ spot: { x: number; z: number } | null; /** the dash has arrived at this door */ into: string | null };
export const createRide = (x: number, z: number, heading: number): Ride => ({ mode: 'ride', x, z, heading, speed: 0, yawRate: 0, target: null, site: null, t: 0, batiK: 1, doorDone: false, skip: null, dash: null, dashV: 0, spot: null, into: null });
export const setTarget = (r: Ride, x: number, z: number): void => { if (r.mode === 'ride') { r.target = { x, z }; r.dash = null; } };
/** a door was tapped (Jupiter's rule: the door is the way in, from anywhere): a quick dash of about 1.3 s, 12-34 units a second */
export function dashTo(r: Ride, id: string, stage: number): boolean {
  const s = siteById(id), g = s && goalOf(s, stage); if (!s || !g || r.into) return false; if (r.mode === 'nook' || r.mode === 'door') { if (r.site !== id) return false; r.into = id; return true; } if (r.mode !== 'ride') return false;
  r.dash = id; r.target = null; r.dashV = Math.max(12, Math.min(34, Math.hypot(g.x - r.x, g.z - r.z) / 1.3)); return true;
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const goalOf = (s: Site, stage: number): { x: number; z: number } => (s.kind === 'oshi' ? { x: s.cx + OSHI.stand.x, z: s.cz + OSHI.stand.z } : standAt(stage));
/** the next point to walk to: round the balloon's body when the straight line would cross it */
export function walkVia(x: number, z: number, g: { x: number; z: number }, body = bodyAt(8)): { x: number; z: number } {
  const c = body + 1.2; const dx = g.x - x, dz = g.z - z, l2 = dx * dx + dz * dz; if (l2 < 1e-6) return g; const t = Math.max(0, Math.min(1, -(x * dx + z * dz) / l2)); if (Math.hypot(x + dx * t, z + dz * t) >= c - 0.05) return g;
  const a = Math.atan2(x, z), side = wrap(Math.atan2(g.x, g.z) - a) >= 0 ? 1 : -1, r = (c + 0.3) / Math.cos(0.5), b = a + side * 0.5; return { x: Math.sin(b) * r, z: Math.cos(b) * r };
}
export function stepRide(r: Ride, dt: number, o: { stage: number; reduced?: boolean }): void {
  r.t += dt; const go = () => { r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt; };
  if (r.mode === 'ride' && r.dash) {
    const s = siteById(r.dash), g = s ? goalOf(s, o.stage) : r.spot; if (!g) { r.dash = null; return; } const v = walkVia(r.x, r.z, g, bodyAt(o.stage)), dx = v.x - r.x, dz = v.z - r.z, d = Math.hypot(dx, dz), left = Math.hypot(g.x - r.x, g.z - r.z);
    const diff = wrap(Math.atan2(dx, dz) - r.heading), m = 9 * dt, turn = Math.max(-m, Math.min(m, diff)); r.heading = wrap(r.heading + turn); r.yawRate = Math.max(-1.5, Math.min(1.5, turn / Math.max(dt, 1e-6))); const want = Math.min(r.dashV, Math.max(5, left * 4)); r.speed += (want - r.speed) * Math.min(1, dt * 7);
    const k = Math.min(1, (r.speed * dt) / Math.max(d, 1e-6)); r.x += dx * k; r.z += dz * k; if (left < 0.6 && !s) { r.dash = r.spot = null; r.speed = Math.min(r.speed, 1.5); } else if (left < 0.6 && s) { r.into = r.dash; r.site = r.dash; r.dash = null; r.speed = 0; r.mode = s.kind === 'my' ? 'door' : 'nook'; r.doorDone = s.kind === 'my'; r.t = 0; r.batiK = 1; /* still on the Bati: the cloth closes over the rider */ } return;
  }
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
    const d = Math.hypot(r.x, r.z); const B = bodyAt(o.stage) + 1.4; if (d < B && d > 1e-3) { r.x *= B / d; r.z *= B / d; } // never through My Balloon (leaving)
    return;
  }
  if (r.mode === 'dismount') { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.batiK = Math.max(0, r.batiK - dt / MOVE.dismountSec); go(); if (r.t >= MOVE.dismountSec * (o.reduced ? 0.5 : 1)) { r.mode = 'walk'; r.t = 0; r.batiK = 0; } return; }
  if (r.mode === 'walk') {
    const s = siteById(r.site), g = s ? goalOf(s, o.stage) : null; if (!s || !g) { r.mode = 'mount'; r.t = 0; return; }
    if (Math.hypot(g.x - r.x, g.z - r.z) < 0.25) { r.speed = 0; r.heading = s.kind === 'my' ? Math.PI : Math.atan2(s.cx - r.x, s.cz - r.z); if (s.kind === 'my') { r.mode = 'door'; r.doorDone = true; } else r.mode = 'nook'; r.t = 0; return; }
    const v = s.kind === 'my' ? walkVia(r.x, r.z, g, bodyAt(o.stage)) : g; const dx = v.x - r.x, dz = v.z - r.z; r.heading = Math.atan2(dx, dz); r.speed = Math.min(MOVE.walk, Math.hypot(dx, dz) / Math.max(dt, 1e-6)); go(); return;
  }
  if (r.mode === 'mount') { r.batiK = Math.min(1, r.batiK + dt / MOVE.standSec); if (r.t >= MOVE.standSec * (o.reduced ? 0.5 : 1)) { r.mode = 'ride'; r.t = 0; r.batiK = 1; r.skip = r.site; r.site = null; r.doorDone = false; } }
}
/** a floating work was tapped: a quick dash to a spot before it */
export function dashToSpot(r: Ride, x: number, z: number): void { if (r.mode !== 'ride' || r.into) return; r.dash = '.'; r.spot = { x, z }; r.target = null; r.dashV = Math.max(12, Math.min(34, Math.hypot(x - r.x, z - r.z) / 1.1)); }
export const leave = (r: Ride): void => { if (r.mode === 'nook' || r.mode === 'door' || r.mode === 'walk') { r.mode = 'mount'; r.t = 0; r.doorDone = false; } };
