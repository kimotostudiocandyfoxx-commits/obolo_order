import { ALL_SITES, BENCH, LIBRARY, MOVE, NOOK, PARK, SOLID_R, hasDoor, siteById, type Site } from './config';

/**
 * The snow ride and the walk, as a pure state machine (no three.js). Modes:
 *   ride      on the penguin, toward a target point (the finger's, a tapped thing's or a house's parking place), cruise MOVE.cruise, turn rate capped (no whip); the houses are solid, the way bends round them
 *   dismount  the animal steps off at the parking place (MOVE.dismountSec); the penguin stays there
 *   walk      on foot to the door steps
 *   nook      standing at an oshi library's door
 *   door      standing at My Library's door: the host opens the inside (doorDone)
 *   sit       on the painted bench of a place (Showtime), until the host calls leave()
 *   mount     stepping back onto the penguin (MOVE.standSec)
 * A target inside a house means that house: the ride ends at its parking place. `dash` says where a TAP sent the rider (a site's id, or '.' = a spot), steering by hand clears it.
 */
export type Mode = 'ride' | 'dismount' | 'walk' | 'nook' | 'door' | 'sit' | 'mount';
export type Ride = { mode: Mode; x: number; z: number; heading: number; speed: number; yawRate: number; target: { x: number; z: number } | null; /** the house the target belongs to */ into: string | null; /** the bench of that house, not its door */ seat: boolean; dash: string | null; /** top speed of this trip */ top: number; site: string | null; t: number; sledK: number; doorDone: boolean; /** the penguin while the animal is on foot */ park: { x: number; z: number; heading: number } | null; /** the place just left: steering near it does not stop there again until the rider has ridden off */ ignore: string | null };
export const createRide = (x: number, z: number, heading: number): Ride => ({ mode: 'ride', x, z, heading, speed: 0, yawRate: 0, target: null, into: null, seat: false, dash: null, top: MOVE.cruise, site: null, t: 0, sledK: 1, doorDone: false, park: null, ignore: null });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const parkOf = (s: Site, seat = false): { x: number; z: number } => (seat ? { x: s.cx + BENCH[s.kind].x + 2.7, z: s.cz + BENCH[s.kind].z + 0.5 } : { x: s.cx + PARK[s.kind].x, z: s.cz + PARK[s.kind].z });
export const benchOf = (s: Site): { x: number; z: number } => ({ x: s.cx + BENCH[s.kind].x, z: s.cz + BENCH[s.kind].z });
/** walk goal of a site: beside the door steps (oshi) or the door stand (My Library) */
export const goalOf = (s: Site, stage: number): { x: number; z: number } | null => s.kind === 'oshi' ? { x: s.cx + NOOK.bench.x, z: s.cz + NOOK.bench.z } : hasDoor(stage) ? { x: s.cx + LIBRARY.doorStand.x, z: s.cz + LIBRARY.doorStand.z } : null;
const houseAt = (x: number, z: number): Site | null => ALL_SITES.find((s) => Math.hypot(x - s.cx, z - s.cz) < SOLID_R[s.kind] + 0.4) ?? null;

/** steer to a point (every frame while a finger holds, or once); a point in a house = go to that house */
export function setTarget(r: Ride, x: number, z: number): void {
  if (r.mode !== 'ride') return; r.dash = null; r.seat = false; r.top = MOVE.cruise; const s = houseAt(x, z);
  if (s && s.id !== r.ignore) { r.into = s.id; r.target = parkOf(s); } else { r.into = null; r.target = { x, z }; }
}
/** a tap: ride there by itself. Far places a little faster, so no trip takes much longer than from one oshi library to the next */
const trip = (r: Ride, x: number, z: number, sec: number): number => Math.max(MOVE.cruise, Math.hypot(x - r.x, z - r.z) / sec);
export function dashTo(r: Ride, id: string, seat = false): boolean { const s = siteById(id); if (!s) return false; if (r.mode !== 'ride') hopOn(r); const p = parkOf(s, seat); r.ignore = null; r.seat = seat; r.into = s.id; r.target = p; r.dash = s.id; r.top = trip(r, p.x, p.z, 5); return true; }
export function dashToSpot(r: Ride, x: number, z: number): void { if (r.mode !== 'ride') hopOn(r); r.into = null; r.seat = false; r.target = { x, z }; r.dash = '.'; r.top = Math.min(13, trip(r, x, z, 1.1)); }
/** back on the penguin at once (a tap on something else while standing at a place) */
function hopOn(r: Ride): void { r.ignore = r.site; if (r.park) { r.x = r.park.x; r.z = r.park.z; r.heading = r.park.heading; } r.mode = 'ride'; r.t = 0; r.speed = 0; r.site = null; r.park = null; r.doorDone = false; }

/** where to point now: straight at the target, or past the edge of the house in the way */
function aimOf(r: Ride, t: { x: number; z: number }): number {
  const dx = t.x - r.x, dz = t.z - r.z, L = Math.hypot(dx, dz) || 1, straight = Math.atan2(dx, dz); let best: { along: number; a: number } | null = null;
  for (const s of ALL_SITES) {
    const R = SOLID_R[s.kind] + 1.1, cx = s.cx - r.x, cz = s.cz - r.z, D = Math.hypot(cx, cz), along = (cx * dx + cz * dz) / L; if (along < 0 || along > L + 1) continue;
    const off = (cx * dz - cz * dx) / L; if (Math.abs(off) >= R || Math.hypot(t.x - s.cx, t.z - s.cz) < R * 0.9) continue; if (best && best.along < along) continue;
    const to = Math.atan2(cx, cz), half = Math.asin(Math.min(1, R / Math.max(D, 0.01))), side = off > 0 ? 1 : -1; best = { along, a: to - side * half * 1.04 };
  }
  return best ? best.a : straight;
}
export function stepRide(r: Ride, dt: number, o: { stage: number; reduced?: boolean }): void {
  r.t += dt;
  if (r.mode === 'ride') {
    r.sledK = Math.min(1, r.sledK + dt / MOVE.standSec);
    if (r.target) {
      const d = Math.hypot(r.target.x - r.x, r.target.z - r.z);
      if (d < Math.max(MOVE.arrive, r.speed * dt)) {
        const s = siteById(r.into); r.target = null; if (r.dash === '.') r.dash = null; r.speed = 0;
        if (s && (r.seat || goalOf(s, o.stage))) { r.mode = 'dismount'; r.site = s.id; r.t = 0; r.park = { x: r.x, z: r.z, heading: r.heading }; return; }
      } else {
        const diff = wrap(aimOf(r, r.target) - r.heading), maxT = MOVE.turnRate * dt * Math.max(1, r.top / MOVE.cruise), turn = Math.max(-maxT, Math.min(maxT, diff)); r.heading = wrap(r.heading + turn); r.yawRate = turn / Math.max(dt, 1e-6);
        const slow = Math.max(0.3, 1 - Math.abs(diff) / 1.6), stop = Math.sqrt(2 * MOVE.brake * 0.8 * d) + 0.4; r.speed = Math.min(r.top * slow, stop, r.speed + MOVE.accel * Math.max(1, r.top / MOVE.cruise) * dt);
      }
    }
    if (!r.target) { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.yawRate *= 0.8; }
    r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt;
    for (const s of ALL_SITES) { const dx = r.x - s.cx, dz = r.z - s.cz, d = Math.hypot(dx, dz), R = SOLID_R[s.kind] + 0.5; if (d < R) { const k = R / Math.max(d, 0.01); r.x = s.cx + (d < 0.01 ? 0 : dx * k); r.z = s.cz + (d < 0.01 ? R : dz * k); } }
    const ig = siteById(r.ignore); if (ig && Math.hypot(r.x - ig.cx, r.z - ig.cz) > SOLID_R[ig.kind] + 7) r.ignore = null; // rode off: it stops there again
    return;
  }
  if (r.mode === 'dismount') { r.sledK = Math.max(0, r.sledK - dt / MOVE.dismountSec); if (r.t >= MOVE.dismountSec * (o.reduced ? 0.5 : 1)) { r.mode = 'walk'; r.t = 0; r.sledK = 0; } return; }
  if (r.mode === 'walk') {
    const s = siteById(r.site), g = s ? (r.seat ? benchOf(s) : goalOf(s, o.stage)) : null; if (!s || !g) { r.mode = 'mount'; r.t = 0; return; }
    const dx = g.x - r.x, dz = g.z - r.z, d = Math.hypot(dx, dz);
    if (d < 0.25) { r.speed = 0; if (r.seat) { r.mode = 'sit'; r.x = g.x; r.z = g.z; r.heading = 0; r.dash = null; r.into = null; r.t = 0; return; } r.heading = Math.atan2(s.cx - r.x, s.cz - r.z); if (s.kind === 'my') { r.mode = 'door'; r.doorDone = true; } else r.mode = 'nook'; r.dash = null; r.into = null; r.t = 0; return; }
    r.heading = Math.atan2(dx, dz); r.speed = Math.min(MOVE.walk * 1.25, d / Math.max(dt, 1e-6)); r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt; return;
  }
  if (r.mode === 'mount') { r.sledK = Math.min(1, r.sledK + dt / MOVE.standSec); const p = r.park; if (p) { const dx = p.x - r.x, dz = p.z - r.z, d = Math.hypot(dx, dz); if (d > 0.05) { r.heading = Math.atan2(dx, dz); r.speed = Math.min(d / dt, Math.max(4, d / Math.max(0.1, MOVE.standSec - r.t))); r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt; } } if (r.t >= MOVE.standSec * (o.reduced ? 0.5 : 1)) hopOn(r); return; }
  // nook / door: stay until the host calls leave()
}
/** leave a door: step back onto the penguin */
export const leave = (r: Ride): void => { if (r.mode === 'nook' || r.mode === 'door' || r.mode === 'walk' || r.mode === 'sit') { r.mode = 'mount'; r.t = 0; r.doorDone = false; } };
/** stand at a place at once (coming out of its door, QA) */
export function standAt(r: Ride, id: string): void { const s = siteById(id), g = s ? goalOf(s, 8) : null; if (!s || !g) return; const p = parkOf(s); Object.assign(r, { mode: s.kind === 'my' ? 'door' : 'nook', site: s.id, x: g.x, z: g.z, heading: Math.atan2(s.cx - g.x, s.cz - g.z), speed: 0, seat: false, target: null, into: null, dash: null, sledK: 0, doorDone: false, t: 0, park: { x: p.x, z: p.z, heading: Math.PI } }); }
export const allSiteIds = (): string[] => ALL_SITES.map((s) => s.id);
