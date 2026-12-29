// The Bati-trike's rails controller (SATURN-DESIGN b1/b2/b8, Drive.ts): parked on the sand -> drive onto a record (radius test with 0.5 u hysteresis) -> auto-run round its groove lanes (3 lanes, eased lane change) -> leave over the rim.
// Pure and deterministic: update(dt) only. Position is world x/z, heading is a yaw with forward = (sin h, cos h). No three.js.
import { BRIDGE_ZONE, HOUSE_ROUTE, deckHalfW, MY_PLATE, PLAY, ROAD, inBridgeZone, type Plate } from './config';
import { clampLane, headingOf, laneRadius, polar, wrap2Pi, wrapPi, type Lane } from './lanes';

export type DriveMode = 'parked' | 'roam' | 'plate';
export type DriveState = {
  mode: DriveMode; x: number; z: number; heading: number; speed: number;
  /** the record the trike is on (hysteresis applied) or null */ plateId: string | null;
  theta: number; r: number; vr: number; enterT: number;
  /** target lane and the continuous lane (-1 left/outer .. +1 right/inner) */ lane: Lane; laneCur: number;
  /** roam goal: a plate to drive onto, or a point to park at */ goalPlate: string | null; goal: { x: number; z: number } | null;
  /** leaving the plate over the rim */ leaving: boolean;
  /** a leave / go-to-the-house request while on the record: it starts only when the way out of the lanes does not run under the bridge (the ramp is in the way there) */ leaveReq: boolean;
  /** a way of waypoints to follow (the entrance road): the trike runs its centre line, so it can never leave the road */ route: { x: number; z: number }[] | null; routeTag: 'house' | null; /** set when the route ended: 'house' = standing at the door (the enter hook) */ at: 'house' | null;
  /** jump: time into the arc (-1 = on the ground), its length / height, and the current height above the road */ jt: number; jDur: number; jH: number; jy: number;
  /** signed yaw rate (rad/s), for the camera bank */ yawRate: number; /** lateral velocity across lanes, u/s */ laneVel: number;
};
export type DriveCtl = { hold?: boolean; /** a voice card is open: idle */ paused?: boolean; reduced?: boolean };

export function createDrive(start: { x: number; z: number }, heading = Math.PI): DriveState {
  return { mode: 'parked', x: start.x, z: start.z, heading, speed: 0, plateId: null, theta: 0, r: 0, vr: 0, enterT: 0, lane: 0, laneCur: 0, goalPlate: null, goal: null, leaving: false, leaveReq: false, route: null, routeTag: null, at: null, jt: -1, jDur: 1, jH: 0, jy: 0, yawRate: 0, laneVel: 0 };
}
/** cruise speed at a ring radius: the yaw rate stays below PLAY.maxYawRate (the outer lane is the fastest, the default) */
export const cruiseAt = (r: number) => Math.min(PLAY.cruise, PLAY.maxYawRate * Math.max(1, r));
const approach = (v: number, t: number, a: number) => (v < t ? Math.min(t, v + a) : Math.max(t, v - a));
const turnTo = (h: number, t: number, maxStep: number) => h + Math.max(-maxStep, Math.min(maxStep, wrapPi(t - h)));
/** the way out (about 2 s of travel along the lane, then over the rim) is clear of the bridge's arc */
export const exitClear = (theta: number): boolean => { for (const f of [0, 0.25, 0.5, 0.75, 1, 1.25]) if (inBridgeZone(theta + f * 0.9, 0.2)) return false; return true; };
const BRIDGE_ZONE_Z_SAND = 30; // on the sand at / beyond the ramp foot: step aside first
const distTo = (s: DriveState, p: Plate) => Math.hypot(s.x - p.cx, s.z - p.cz);

/** waypoints from (x, z) to `to`, going round My Record's rim when the straight line would cut over the record */
export function routeAround(from: { x: number; z: number }, to: { x: number; z: number }, c = { x: MY_PLATE.cx, z: MY_PLATE.cz }, rad = MY_PLATE.R + 5): { x: number; z: number }[] {
  const dx = to.x - from.x, dz = to.z - from.z, L2 = dx * dx + dz * dz; const t = L2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((c.x - from.x) * dx + (c.z - from.z) * dz) / L2));
  if (Math.hypot(from.x + dx * t - c.x, from.z + dz * t - c.z) >= rad) return [to];
  const a1 = Math.atan2(from.z - c.z, from.x - c.x), a2 = Math.atan2(to.z - c.z, to.x - c.x), da = wrapPi(a2 - a1); const out: { x: number; z: number }[] = [];
  for (const k of [0.33, 0.67]) out.push({ x: c.x + Math.cos(a1 + da * k) * (rad + 1), z: c.z + Math.sin(a1 + da * k) * (rad + 1) });
  out.push(to); return out;
}
/** go in through the front door: leave the record if on it, round the rim to the road, then straight up the road to the door (the route is followed exactly) */
export function driveToHouse(s: DriveState) {
  s.at = null; s.goalPlate = null; s.goal = null; s.routeTag = 'house';
  if (s.mode === 'plate') { s.leaveReq = true; s.route = []; return; }
  s.mode = 'roam'; s.route = [...routeAround({ x: s.x, z: s.z }, HOUSE_ROUTE[0]), HOUSE_ROUTE[1]];
}
/** ask the trike to drive onto a record (the "はしる" button, or tapping a favourite record) */
export function driveTo(s: DriveState, p: Plate) { if (s.plateId === p.id && !s.leaving) return; s.route = null; s.routeTag = null; s.at = null; s.leaveReq = false; s.goalPlate = p.id; s.goal = null; if (s.mode === 'parked') s.mode = 'roam'; if (s.mode === 'plate') s.leaveReq = true
  else if (p.id === MY_PLATE.id) { // coming in from the sand: never up the bridge's ramp: enter the lanes beside it
    const a = Math.atan2(s.z - p.cz, s.x - p.cx); if (inBridgeZone(a, 0.3)) { const sd = s.x >= 0 ? -1 : 1, ea = BRIDGE_ZONE.center + sd * (BRIDGE_ZONE.half + 0.55); s.route = [...(s.z > BRIDGE_ZONE_Z_SAND ? [{ x: -sd * (deckHalfW(s.z) + 4), z: s.z }] : []), { x: p.cx + Math.cos(ea) * (p.R + 5), z: p.cz + Math.sin(ea) * (p.R + 5) }]; }
  } }
/** leave the record you are on (the "おりる" button): out over the rim, then park */
export function leave(s: DriveState) { s.route = null; s.routeTag = null; if (s.mode === 'plate') { s.leaveReq = true; s.goalPlate = null; } else { s.goalPlate = null; s.goal = { x: s.x, z: s.z }; } }
/** swipe up: a fixed auto-landing arc (only while running on a record; never on the road, never twice at once). The speed is not touched. */
export function jump(s: DriveState, reduced = false): boolean { if (s.mode !== 'plate' || s.leaving || s.leaveReq || s.jt >= 0) return false;
  if (s.plateId === MY_PLATE.id) { const arc = (s.speed * (reduced ? PLAY.jump.secsReduced : PLAY.jump.secs)) / Math.max(1, s.r); for (const f of [0, 0.25, 0.5, 0.75, 1]) if (inBridgeZone(s.theta + arc * f, 0.1)) return false; } /* no jump that would be in the air under the bridge */ s.jt = 0; s.jDur = reduced ? PLAY.jump.secsReduced : PLAY.jump.secs; s.jH = reduced ? PLAY.jump.heightReduced : PLAY.jump.height; return true; }
export function nudgeLane(s: DriveState, step: -1 | 0 | 1) { if (!step || s.mode !== 'plate') return; s.lane = clampLane(s.lane + step); }
export function setLane(s: DriveState, u: Lane) { if (s.mode === 'plate') s.lane = u; }

export function updateDrive(s: DriveState, dt: number, plates: readonly Plate[], ctl: DriveCtl = {}): DriveState {
  const byId = (id: string | null) => (id ? plates.find((p) => p.id === id) ?? null : null);
  const prevH = s.heading; const prevLane = s.laneCur;
  if (s.jt >= 0) { s.jt += dt; const u = s.jt / s.jDur; if (u >= 1 || s.mode !== 'plate' || s.leaving) { s.jt = -1; s.jy = 0; } else s.jy = s.jH * 4 * u * (1 - u); }
  if (s.mode === 'plate') {
    const p = byId(s.plateId)!;
    s.enterT += dt; if (s.leaveReq && (p.id !== MY_PLATE.id || exitClear(s.theta))) { s.leaving = true; s.leaveReq = false; }
    if (s.jt >= 0 && p.id === MY_PLATE.id && inBridgeZone(s.theta, 0.05)) s.jy = Math.min(s.jy, 0.3); // never into the deck
    const cruise = cruiseAt(s.r);
    const target = s.leaving ? cruise * 0.9 : ctl.paused ? PLAY.idle : ctl.hold ? Math.min(PLAY.coast, cruise) : s.enterT < PLAY.enterEase ? PLAY.enterSpeed + (cruise - PLAY.enterSpeed) * Math.min(1, s.enterT / PLAY.enterEase) : cruise;
    s.speed = approach(s.speed, target, PLAY.accel * dt * (ctl.paused ? 1.6 : 1));
    const rT = s.leaving ? p.R + 7 : laneRadius(p, s.lane);
    const lo = s.enterT < 1.5 ? PLAY.enterOmega + (PLAY.laneOmega - PLAY.enterOmega) * (s.enterT / 1.5) : ctl.reduced ? PLAY.laneOmegaReduced : PLAY.laneOmega;
    const w = s.leaving ? 1.6 : ctl.reduced && s.enterT >= 1.5 ? PLAY.laneOmegaReduced : lo;
    // critically damped spring on the radius (keeps the incoming radial velocity: no jerk at the rim)
    const acc = w * w * (rT - s.r) - 2 * w * s.vr; s.vr += acc * dt; s.r += s.vr * dt;
    s.theta = wrap2Pi(s.theta + (s.speed / Math.max(1, s.r)) * dt);
    const q = polar(p, s.theta, s.r); const vt = s.speed;
    const vx = s.vr * Math.cos(s.theta) - vt * Math.sin(s.theta), vz = s.vr * Math.sin(s.theta) + vt * Math.cos(s.theta);
    s.x = q.x; s.z = q.z; if (Math.hypot(vx, vz) > 0.05) s.heading = headingOf(vx, vz);
    s.laneCur = (p.rMid - s.r) / p.laneW; // continuous lane coordinate from the real radius
    if (Math.hypot(s.x - p.cx, s.z - p.cz) > p.R + PLAY.hysteresis && s.leaving) { // crossed the rim: off the record
      s.mode = 'roam'; s.plateId = null; s.leaving = false; s.lane = -1; s.laneCur = 0;
      if (s.routeTag === 'house') s.route = [...routeAround({ x: s.x, z: s.z }, HOUSE_ROUTE[0]), HOUSE_ROUTE[1]];
      else if (!s.goalPlate) { const a = Math.atan2(s.z - p.cz, s.x - p.cx); s.goal = { x: p.cx + Math.cos(a + 0.35) * (p.R + 12), z: p.cz + Math.sin(a + 0.35) * (p.R + 12) }; }
    }
  } else if (s.mode === 'roam') {
    let tx = s.x, tz = s.z; let arrived = false;
    const gp = byId(s.goalPlate); const rt = s.route && s.route.length ? s.route[0] : null; const lastLeg = !!rt && s.route!.length === 1;
    if (rt) { tx = rt.x; tz = rt.z; arrived = Math.hypot(tx - s.x, tz - s.z) < (lastLeg ? 0.25 : 0.9); if (arrived) { s.route!.shift(); if (s.route!.length) arrived = false; } }
    else if (gp) { // a straight run at the record's centre side: radial entry at the nearest rim point
      const d = distTo(s, gp); const k = d < 1e-3 ? 0 : 1 / d; const rr = Math.max(0, laneRadius(gp, -1));
      tx = gp.cx + (s.x - gp.cx) * k * rr; tz = gp.cz + (s.z - gp.cz) * k * rr;
    } else if (s.goal) { tx = s.goal.x; tz = s.goal.z; const dd = Math.hypot(tx - s.x, tz - s.z); arrived = dd < 0.6; }
    const dx = tx - s.x, dz = tz - s.z, dd = Math.hypot(dx, dz);
    const onRoad = !!rt && Math.abs(s.x - ROAD.x) < 0.8 && s.z < ROAD.zStart + 1; // on the road itself: gentle speed (the road is short and walled)
    const want = !arrived && dd > 0.3 ? (onRoad ? 5.5 : PLAY.roam) * (gp || rt ? 1 : Math.min(1, 0.25 + dd / 10)) * (lastLeg ? Math.min(1, 0.15 + dd / 3) : 1) : 0;
    s.speed = approach(s.speed, want, PLAY.accel * 2.5 * dt);
    if (dd > 0.3) s.heading = turnTo(s.heading, headingOf(dx, dz), 3 * dt);
    s.x += Math.sin(s.heading) * s.speed * dt; s.z += Math.cos(s.heading) * s.speed * dt;
    if (gp && distTo(s, gp) < gp.R - PLAY.hysteresis) { // on the record: race mode begins
      s.mode = 'plate'; s.plateId = gp.id; s.goalPlate = null; s.leaving = false; s.enterT = 0;
      s.theta = wrap2Pi(Math.atan2(s.z - gp.cz, s.x - gp.cx)); s.r = distTo(s, gp); s.vr = -Math.min(s.speed, 6) * 0.6; s.speed = PLAY.enterSpeed; s.lane = -1; s.laneCur = (gp.rMid - s.r) / gp.laneW;
    } else if (!gp && !rt && arrived && s.speed < 0.2) { s.mode = 'parked'; s.goal = null; s.speed = 0; if (s.routeTag === 'house') { s.at = 'house'; s.routeTag = null; } }
    else if (rt === null && s.routeTag === 'house' && s.route && s.route.length === 0) { s.mode = 'parked'; s.speed = 0; s.at = 'house'; s.routeTag = null; s.route = null; }
  }
  s.yawRate = wrapPi(s.heading - prevH) / Math.max(1e-4, dt); s.laneVel = (s.laneCur - prevLane) / Math.max(1e-4, dt);
  return s;
}
/** which record the trike's point is on (hysteresis is the drive's own plateId; this is the plain radius test used by tests / tap picking) */
export const plateAt = (x: number, z: number, plates: readonly Plate[], pad = 0): Plate | null => { for (const p of plates) if (Math.hypot(x - p.cx, z - p.cz) <= p.R + pad) return p; return null; };
