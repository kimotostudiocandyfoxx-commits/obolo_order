import { ALL_SITES, LIBRARY, MOVE, NOOK, hasDoor, siteById, type Site } from './config';
import { siteAt } from './terrain';

/**
 * The snow ride and the walk, as a pure state machine (no three.js). Modes:
 *   ride      on the sled, steering to a tap target (one thumb), cruise MOVE.cruise, turn rate capped (thumb / camera rules: no whip)
 *   dismount  the sled folds into the Bati companion (MOVE.dismountSec), the animal steps off
 *   walk      on foot inside a glade, to the bench (an oshi place) or the door (My Library)
 *   nook      sitting at an oshi place's bench: the book fan is open
 *   door      standing at My Library's door: the host opens the inside (doorDone)
 *   mount     stepping back onto the sled (MOVE.standSec)
 * Crossing a glade's rim while riding starts the dismount (hysteresis MOVE.rimHyst so it never flickers).
 */
export type Mode = 'ride' | 'dismount' | 'walk' | 'nook' | 'door' | 'mount';
export type Ride = { mode: Mode; x: number; z: number; heading: number; speed: number; yawRate: number; target: { x: number; z: number } | null; site: string | null; t: number; sledK: number; doorDone: boolean; /** the place just left: it does not trigger again until the rider has ridden out of its circle */ ignore: string | null };
export const createRide = (x: number, z: number, heading: number): Ride => ({ mode: 'ride', x, z, heading, speed: 0, yawRate: 0, target: null, site: null, t: 0, sledK: 1, doorDone: false, ignore: null });
export const setTarget = (r: Ride, x: number, z: number): void => { if (r.mode === 'ride') r.target = { x, z }; };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** walk goal of a site: the bench (oshi) or the door stand (My Library, only when it has a door) */
export const goalOf = (s: Site, stage: number): { x: number; z: number } | null => s.kind === 'oshi' ? { x: s.cx + NOOK.bench.x, z: s.cz + NOOK.bench.z } : hasDoor(stage) ? { x: s.cx + LIBRARY.doorStand.x, z: s.cz + LIBRARY.doorStand.z } : null;

export function stepRide(r: Ride, dt: number, o: { stage: number; reduced?: boolean }): void {
  r.t += dt;
  if (r.mode === 'ride') {
    r.sledK = Math.min(1, r.sledK + dt / MOVE.standSec);
    if (r.target) {
      const dx = r.target.x - r.x, dz = r.target.z - r.z, d = Math.hypot(dx, dz);
      if (d < MOVE.arrive) { r.target = null; }
      else {
        const want = Math.atan2(dx, dz), diff = wrap(want - r.heading), maxT = MOVE.turnRate * dt;
        const turn = Math.max(-maxT, Math.min(maxT, diff)); r.heading = wrap(r.heading + turn); r.yawRate = turn / Math.max(dt, 1e-6);
        const slow = Math.max(0.35, 1 - Math.abs(diff) / 1.6); r.speed = Math.min(MOVE.cruise * slow, r.speed + MOVE.accel * dt);
      }
    }
    if (!r.target) { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.yawRate *= 0.8; }
    r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt;
    const s = siteAt(r.x, r.z);
    if (r.ignore && !(s && s.id === r.ignore)) r.ignore = null; // rode out of the circle: re-armed
    if (s && s.id !== r.ignore && Math.hypot(r.x - s.cx, r.z - s.cz) < s.R - MOVE.rimHyst && r.speed > 0.01 && goalOf(s, o.stage)) { r.mode = 'dismount'; r.site = s.id; r.t = 0; r.target = null; }
    return;
  }
  if (r.mode === 'dismount') { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.sledK = Math.max(0, r.sledK - dt / MOVE.dismountSec); r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt; if (r.t >= MOVE.dismountSec * (o.reduced ? 0.5 : 1)) { r.mode = 'walk'; r.t = 0; r.sledK = 0; } return; }
  if (r.mode === 'walk') {
    const s = siteById(r.site); const g = s ? goalOf(s, o.stage) : null; if (!g) { r.mode = 'mount'; r.t = 0; return; }
    const dx = g.x - r.x, dz = g.z - r.z, d = Math.hypot(dx, dz);
    if (d < 0.25) { r.speed = 0; r.heading = Math.atan2(s!.cx - r.x, s!.cz - r.z) || r.heading; if (s!.kind === 'my') { r.mode = 'door'; r.doorDone = true; } else r.mode = 'nook'; r.t = 0; return; }
    r.heading = Math.atan2(dx, dz); r.speed = Math.min(MOVE.walk, d / Math.max(dt, 1e-6)); r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt; return;
  }
  if (r.mode === 'mount') { r.sledK = Math.min(1, r.sledK + dt / MOVE.standSec); if (r.t >= MOVE.standSec * (o.reduced ? 0.5 : 1)) { r.mode = 'ride'; r.t = 0; r.sledK = 1; r.ignore = r.site; r.site = null; r.doorDone = false; } return; }
  // nook / door: stay until the host calls leave()
}
/** leave a nook / the door: step back onto the sled */
export const leave = (r: Ride): void => { if (r.mode === 'nook' || r.mode === 'door' || r.mode === 'walk') { r.mode = 'mount'; r.t = 0; r.doorDone = false; } };
export const allSiteIds = (): string[] => ALL_SITES.map((s) => s.id);
