import { ALL_SITES, MOVE, NOOK, BUBBLE, hasDoor, siteById, type Site } from './config';
import { siteAt } from './terrain';

/**
 * The swim as a pure state machine (no three.js). Modes:
 *   swim      gliding on the Bati, steering to a tap target (one thumb), cruise MOVE.cruise, turn rate capped (thumb / camera rules: no whip)
 *   approach  entered a site's rim: the Bati drifts by itself to the dock spot (oshi: beside the coral bench; My Bubble: in front of the door)
 *   dock      parked at an oshi bubble: the capsule fan is open
 *   door      parked at My Bubble's door: the host shows the inside (doorDone)
 * `leave` returns to swim and sets a cooldown so the rim does not catch the Bati again at once.
 */
export type Mode = 'swim' | 'approach' | 'dock' | 'door';
export type Swim = { mode: Mode; x: number; z: number; heading: number; speed: number; yawRate: number; target: { x: number; z: number } | null; site: string | null; t: number; cool: number; doorDone: boolean };
export const createSwim = (x: number, z: number, heading: number): Swim => ({ mode: 'swim', x, z, heading, speed: 0, yawRate: 0, target: null, site: null, t: 0, cool: 0, doorDone: false });
export const setTarget = (r: Swim, x: number, z: number): void => { if (r.mode === 'swim') r.target = { x, z }; };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** dock spot of a site: beside the bench (oshi) or in front of the door (My Bubble, only when it has a door) */
export const goalOf = (s: Site, stage: number): { x: number; z: number } | null => s.kind === 'oshi' ? { x: s.cx + NOOK.bench.x, z: s.cz + NOOK.bench.z } : hasDoor(stage) ? { x: s.cx + BUBBLE.doorStand.x, z: s.cz + BUBBLE.doorStand.z } : null;

export function stepSwim(r: Swim, dt: number, o: { stage: number; reduced?: boolean }): void {
  r.t += dt; r.cool = Math.max(0, r.cool - dt);
  if (r.mode === 'swim') {
    if (r.target) {
      const dx = r.target.x - r.x, dz = r.target.z - r.z, d = Math.hypot(dx, dz);
      if (d < MOVE.arrive) r.target = null;
      else {
        const want = Math.atan2(dx, dz), diff = wrap(want - r.heading), maxT = MOVE.turnRate * dt;
        const turn = Math.max(-maxT, Math.min(maxT, diff)); r.heading = wrap(r.heading + turn); r.yawRate = turn / Math.max(dt, 1e-6);
        const slow = Math.max(0.35, 1 - Math.abs(diff) / 1.6); r.speed = Math.min(MOVE.cruise * slow, r.speed + MOVE.accel * dt);
      }
    }
    if (!r.target) { r.speed = Math.max(0, r.speed - MOVE.brake * dt); r.yawRate *= 0.8; }
    r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt;
    const s = siteAt(r.x, r.z);
    if (r.cool <= 0 && s && Math.hypot(r.x - s.cx, r.z - s.cz) < s.R - MOVE.rimHyst && r.speed > 0.01 && goalOf(s, o.stage)) { r.mode = 'approach'; r.site = s.id; r.t = 0; r.target = null; }
    return;
  }
  if (r.mode === 'approach') {
    const s = siteById(r.site); const g = s ? goalOf(s, o.stage) : null; if (!s || !g) { r.mode = 'swim'; return; }
    const dx = g.x - r.x, dz = g.z - r.z, d = Math.hypot(dx, dz);
    if (d < 0.3) { r.speed = 0; r.heading = Math.atan2(s.cx - r.x, s.cz - r.z) || r.heading; if (s.kind === 'my') { r.mode = 'door'; r.doorDone = true; } else r.mode = 'dock'; r.t = 0; return; }
    const want = Math.atan2(dx, dz), diff = wrap(want - r.heading), maxT = MOVE.turnRate * dt * (o.reduced ? 2 : 1); r.heading = wrap(r.heading + Math.max(-maxT, Math.min(maxT, diff)));
    r.speed = Math.min(MOVE.approach, d / Math.max(dt, 1e-6)); r.x += Math.sin(r.heading) * r.speed * dt; r.z += Math.cos(r.heading) * r.speed * dt; return;
  }
  // dock / door: stay until the host calls leave()
}
/** leave a dock / the door: back to swimming */
export const leave = (r: Swim): void => { if (r.mode === 'dock' || r.mode === 'door' || r.mode === 'approach') { r.mode = 'swim'; r.t = 0; r.cool = MOVE.coolSec; r.doorDone = false; r.site = null; r.speed = 0; } };
export const allSiteIds = (): string[] => ALL_SITES.map((s) => s.id);
