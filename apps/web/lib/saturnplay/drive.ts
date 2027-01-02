// The Bati-trike's rails controller (SATURN-DESIGN b1/b2/b8, Drive.ts): parked on the sand -> drive onto a record (radius test with 0.5 u hysteresis) -> auto-run round its groove lanes (3 lanes, eased lane change) -> leave over the rim.
// Pure and deterministic: update(dt) only. Position is world x/z, heading is a yaw with forward = (sin h, cos h). No three.js.
import { ALL_PLATES, MY_PLATE, PLAY, SEAT_ROUTE, START_POS, bridgeAt, bridgeZoneOf, doorRoute, halfWAt, BRIDGES, inZoneOf, type Plate } from './config';
import { RING_R } from './paths';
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
  /** a way of waypoints to follow (the entrance road): the trike runs its centre line, so it can never leave the road */ route: { x: number; z: number }[] | null; routeTag: string | null; /** set when the route ended: the plate id of the door the trike stands at ('house' for My Record): the enter hook */ at: string | null;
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
export const exitClear = (plateId: string, theta: number): boolean => { const k = 0.9 * (plateId === 'my' ? 1 : 0.6); for (const f of [0, 0.25, 0.5, 0.75, 1, 1.25]) if (inZoneOf(plateId, theta + f * k, 0.2)) return false; return true; };
const distTo = (s: DriveState, p: Plate) => Math.hypot(s.x - p.cx, s.z - p.cz);

/** waypoints from (x, z) to `to`, going round every record's rim (+ a margin) that the straight line would cut over (up to a few detours) */
export function routeAround(from: { x: number; z: number }, to: { x: number; z: number }, plates: readonly Plate[] = ALL_PLATES, extra = 4, depth = 0): { x: number; z: number }[] {
  const dx = to.x - from.x, dz = to.z - from.z, L2 = dx * dx + dz * dz; let hit: { p: Plate; t: number } | null = null;
  if (L2 > 1e-6 && depth < 4) for (const p of plates) { const rad = p.id === 'my' ? RING_R - 3 : p.R + extra; const t = Math.max(0, Math.min(1, ((p.cx - from.x) * dx + (p.cz - from.z) * dz) / L2)); if (Math.hypot(from.x + dx * t - p.cx, from.z + dz * t - p.cz) < rad && Math.hypot(from.x - p.cx, from.z - p.cz) > rad - 0.5 && Math.hypot(to.x - p.cx, to.z - p.cz) > rad - 0.5 && (!hit || t < hit.t)) hit = { p, t }; }
  if (!hit) return [to];
  const c = hit.p, my = c.id === 'my', rad = my ? RING_R : c.R + extra + 1, a1 = Math.atan2(from.z - c.cz, from.x - c.cx), a2 = Math.atan2(to.z - c.cz, to.x - c.cx), da = wrapPi(a2 - a1); const w: { x: number; z: number }[] = [];
  const n = my ? Math.max(2, Math.ceil(Math.abs(da) / 0.3)) : 3; /* round My Record = along the ring road */ for (let i = 1; i < n; i++) { const k = i / n; w.push({ x: c.cx + Math.cos(a1 + da * k) * rad, z: c.cz + Math.sin(a1 + da * k) * rad }); }
  const out: { x: number; z: number }[] = []; let prev = from; for (const q of [...w, to]) { out.push(...routeAround(prev, q, plates.filter((x) => x !== c), extra, depth + 1)); prev = q; } return out;
}
/** go in through a record's front door (My Record's house, or a favourite record's cottage): leave the record if on it, round the rims to the ramp foot, then straight up the bridge to the door (the route is followed exactly) */
/** the full way to a record's door from a point: round the rims to a point 9 u beyond the ramp foot on the centre line (unless already out on the centre line), then in along the centre line */
export function buildDoorRoute(from: { x: number; z: number }, plateId: string): { x: number; z: number }[] {
  if (plateId === 'seat') return [...routeAround(from, SEAT_ROUTE[0]), ...SEAT_ROUTE]; /* the listening seat (Showtime): at = 'seat' on arrival */
  const p = ALL_PLATES.find((q) => q.id === plateId)!, b = BRIDGES[plateId], dr = doorRoute(plateId); const near = from.z - p.cz > b.zFoot + 3 && Math.abs(from.x - p.cx) < halfWAt(b, b.zFoot) + 2;
  if (near) return [dr[0], dr[1]]; const far = { x: p.cx, z: p.cz + b.zFoot + 9 }; /* the two records behind My Record: their bridges end on the ring road, a point further out would lie on My Record */ const out = p.id === 'my' || Math.hypot(far.x, far.z) > RING_R;
  /* just off this record's own rim (or beside its ramp): round the rim on the side you are on to a point beside the foot, never across the record, its cottage or the ramp */
  const lx = from.x - p.cx, lz = from.z - p.cz; let pre: { x: number; z: number }[] = []; if (Math.hypot(lx, lz) < b.zFoot + 2 && lz < b.zFoot + 1) { const sd = lx >= 0 ? 1 : -1, rr = p.id === 'my' ? RING_R : p.R + 3.6, a0 = Math.atan2(lz, lx), side = { x: p.cx + sd * (halfWAt(b, b.zFoot) + 3.6), z: p.cz + b.zFoot + 3.5 }, a1 = Math.atan2(b.zFoot - 5, sd * 7), da = wrapPi(a1 - a0), n = Math.ceil(Math.abs(da) / 0.45); if (Math.abs(da) > 0.3) for (let i = 1; i <= n; i++) { const a = a0 + (da * i) / n; pre.push({ x: p.cx + Math.cos(a) * rr, z: p.cz + Math.sin(a) * rr }); } pre = [...pre, side]; }
  const line = out ? { x: p.cx, z: p.cz + b.zFoot + (pre.length ? 6.5 : 9) } : { x: p.cx, z: p.cz + b.zFoot + 4.8 }; /* onto the centre line well before the foot */
  return [...pre, ...(pre.length ? [line] : routeAround(from, line)), dr[0], dr[1]];
}
export function driveToDoor(s: DriveState, p: Plate = MY_PLATE) {
  s.at = null; s.goalPlate = null; s.goal = null; s.routeTag = p.id; s.leaveReq = false;
  if (s.mode === 'plate') { s.leaveReq = true; s.route = []; return; }
  s.mode = 'roam'; s.route = buildDoorRoute({ x: s.x, z: s.z }, p.id);
}
export const driveToHouse = (s: DriveState) => driveToDoor(s, MY_PLATE);
/** dash to a voice that drifts round a favourite record: to the sand beside its bridge (at = 'orb' on arrival) */
export function driveBeside(s: DriveState, p: Plate) {
  if (s.mode === 'plate') return; const sd = s.x >= p.cx ? 1 : -1, to = { x: p.cx + sd * 3.8, z: p.cz + p.R + 6 }; const on = bridgeAt(s.x, s.z, 0.3);
  s.at = null; s.goalPlate = null; s.goal = null; s.leaveReq = false; s.routeTag = 'orb'; s.mode = 'roam'; const pre = on ? [{ x: on.b.plate.cx, z: on.b.plate.cz + on.b.zFoot + 2.2 }] : []; s.route = [...pre, ...routeAround(pre[0] ?? { x: s.x, z: s.z }, to)];
}
/** おうち: back to the start of the road, facing My Record */
export function driveHome(s: DriveState) { const on = bridgeAt(s.x, s.z, 0.3); s.at = null; s.goalPlate = null; s.goal = null; s.leaveReq = false; s.routeTag = 'home'; s.mode = 'roam'; const pre = on ? [{ x: on.b.plate.cx, z: on.b.plate.cz + on.b.zFoot + 2.2 }] : []; s.route = [...pre, ...routeAround(pre[0] ?? { x: s.x, z: s.z }, { x: START_POS.x, z: START_POS.z + 3 }), { ...START_POS }]; }
/** ride to the listening seat on the sand at the right of the bridge foot and park there (at = 'seat') */
export function driveToSeat(s: DriveState) {
  s.at = null; s.goalPlate = null; s.goal = null; s.routeTag = 'seat'; s.leaveReq = false;
  if (s.mode === 'plate') { s.leaveReq = true; s.route = []; return; }
  s.mode = 'roam'; s.route = buildDoorRoute({ x: s.x, z: s.z }, 'seat');
}
/** ask the trike to drive onto a record (the "はしる" button, or tapping a favourite record) */
export function driveTo(s: DriveState, p: Plate) { if (s.plateId === p.id && !s.leaving) return; s.route = null; s.routeTag = null; s.at = null; s.leaveReq = false; s.goalPlate = p.id; s.goal = null; if (s.mode === 'parked') s.mode = 'roam'; if (s.mode === 'plate') s.leaveReq = true; else s.route = routeOnto(s, p); }
/** the way onto a record's lanes from where the trike stands: off a bridge first (never over its rails), round the other records, then in beside this record's own ramp. null = a straight run */
export function routeOnto(s: { x: number; z: number }, p: Plate): { x: number; z: number }[] | null {
  const on = bridgeAt(s.x, s.z, 0.3); const pre = on ? [{ x: on.b.plate.cx, z: on.b.plate.cz + on.b.zFoot + 2.2 }] : []; const from = pre[0] ?? { x: s.x, z: s.z }; const b = BRIDGES[p.id], zn = bridgeZoneOf(p.id); let a = Math.atan2(from.z - p.cz, from.x - p.cx);
  const inZone = inZoneOf(p.id, a, 0.3); let aside: { x: number; z: number }[] = [];
  if (inZone) { const back = p.cz < -25 && from.z > p.cz + p.R; /* behind My Record: in on the outer side, so the ring road never has to cross this record's own ramp */ const sd = back ? (p.cx < 0 ? 1 : -1) : from.x >= p.cx ? -1 : 1; a = zn.center + sd * (zn.half + 0.55); if (from.z - p.cz > b.zRampTop - 1 && Math.abs(from.x - p.cx) < halfWAt(b, from.z - p.cz) + 1.5) aside = [{ x: p.cx - sd * (halfWAt(b, from.z - p.cz) + 4), z: from.z }]; }
  const entry = { x: p.cx + Math.cos(a) * (p.R + 5), z: p.cz + Math.sin(a) * (p.R + 5) }; const way = p.id === 'my' ? [entry] : routeAround(aside[0] ?? from, entry, ALL_PLATES.filter((q) => q.id !== p.id));
  return pre.length || inZone || way.length > 1 ? [...pre, ...aside, ...way] : null;
}
/** leave the record you are on (the "おりる" button): out over the rim, then park */
export function leave(s: DriveState) { s.route = null; s.routeTag = null; if (s.mode === 'plate') { s.leaveReq = true; s.goalPlate = null; } else { s.goalPlate = null; s.goal = { x: s.x, z: s.z }; } }
/** swipe up: a fixed auto-landing arc (only while running on a record; never on the road, never twice at once). The speed is not touched. */
export function jump(s: DriveState, reduced = false): boolean { if (s.mode !== 'plate' || s.leaving || s.leaveReq || s.jt >= 0) return false;
  if (s.plateId) { const arc = (s.speed * (reduced ? PLAY.jump.secsReduced : PLAY.jump.secs)) / Math.max(1, s.r); for (const f of [0, 0.25, 0.5, 0.75, 1]) if (inZoneOf(s.plateId, s.theta + arc * f, 0.1)) return false; } /* no jump that would be in the air under the bridge */ s.jt = 0; s.jDur = reduced ? PLAY.jump.secsReduced : PLAY.jump.secs; s.jH = reduced ? PLAY.jump.heightReduced : PLAY.jump.height; return true; }
export function nudgeLane(s: DriveState, step: -1 | 0 | 1) { if (!step || s.mode !== 'plate') return; s.lane = clampLane(s.lane + step); }
export function setLane(s: DriveState, u: Lane) { if (s.mode === 'plate') s.lane = u; }

export function updateDrive(s: DriveState, dt: number, plates: readonly Plate[], ctl: DriveCtl = {}): DriveState {
  const byId = (id: string | null) => (id ? plates.find((p) => p.id === id) ?? null : null);
  const prevH = s.heading; const prevLane = s.laneCur;
  if (s.jt >= 0) { s.jt += dt; const u = s.jt / s.jDur; if (u >= 1 || s.mode !== 'plate' || s.leaving) { s.jt = -1; s.jy = 0; } else s.jy = s.jH * 4 * u * (1 - u); }
  if (s.mode === 'plate') {
    const p = byId(s.plateId)!;
    s.enterT += dt; if (s.leaveReq && exitClear(p.id, s.theta)) { s.leaving = true; s.leaveReq = false; }
    if (s.jt >= 0 && inZoneOf(p.id, s.theta, 0.05)) s.jy = Math.min(s.jy, 0.3); // never into the deck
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
      if (s.routeTag) s.route = buildDoorRoute({ x: s.x, z: s.z }, s.routeTag);
      else if (s.goalPlate) { const g = byId(s.goalPlate); s.route = g ? routeOnto(s, g) : null; }
      else { const a = Math.atan2(s.z - p.cz, s.x - p.cx); s.goal = { x: p.cx + Math.cos(a + 0.35) * (p.R + 12), z: p.cz + Math.sin(a + 0.35) * (p.R + 12) }; }
    }
  } else if (s.mode === 'roam') {
    let tx = s.x, tz = s.z; let arrived = false;
    const gp = byId(s.goalPlate); const rt = s.route && s.route.length ? s.route[0] : null; const lastLeg = !!rt && s.route!.length === 1;
    if (rt) { tx = rt.x; tz = rt.z; arrived = Math.hypot(tx - s.x, tz - s.z) < (lastLeg ? 0.32 : 2.4); if (arrived) { s.route!.shift(); if (s.route!.length) arrived = false; }
      else if (lastLeg && s.routeTag && byId(s.routeTag) && s.z > tz + 3) { tz = s.z - 3; /* up the bridge: steer to the centre line 3 u ahead, so the trike is on it before the rails begin */ } }
    else if (gp) { // a straight run at the record's centre side: radial entry at the nearest rim point
      const d = distTo(s, gp); const k = d < 1e-3 ? 0 : 1 / d; const rr = Math.max(0, laneRadius(gp, -1));
      tx = gp.cx + (s.x - gp.cx) * k * rr; tz = gp.cz + (s.z - gp.cz) * k * rr;
    } else if (s.goal) { tx = s.goal.x; tz = s.goal.z; const dd = Math.hypot(tx - s.x, tz - s.z); arrived = dd < 0.6; }
    const dx = tx - s.x, dz = tz - s.z, dd = Math.hypot(dx, dz);
    const onRoad = !!rt && !!bridgeAt(s.x, s.z, 0.5); // on the road itself: gentle speed (the road is short and walled)
    const want = !arrived && dd > 0.3 ? (onRoad ? 5.5 : PLAY.roam) * (gp || rt ? 1 : Math.min(1, 0.25 + dd / 10)) * (lastLeg ? Math.min(1, 0.15 + dd / 3) : 1) * (Math.abs(wrapPi(headingOf(dx, dz) - s.heading)) > 1.0 ? 0.35 : 1) : 0;
    s.speed = approach(s.speed, want, PLAY.accel * 2.5 * dt);
    if (dd > 0.3) s.heading = turnTo(s.heading, headingOf(dx, dz), 3 * dt);
    s.x += Math.sin(s.heading) * s.speed * dt; s.z += Math.cos(s.heading) * s.speed * dt;
    if (gp && distTo(s, gp) < gp.R - PLAY.hysteresis) { // on the record: race mode begins
      s.mode = 'plate'; s.plateId = gp.id; s.goalPlate = null; s.leaving = false; s.enterT = 0;
      s.theta = wrap2Pi(Math.atan2(s.z - gp.cz, s.x - gp.cx)); s.r = distTo(s, gp); s.vr = -Math.min(s.speed, 6) * 0.6; s.speed = PLAY.enterSpeed; s.lane = -1; s.laneCur = (gp.rMid - s.r) / gp.laneW;
    } else if (!gp && !rt && arrived && s.speed < 0.2) { s.mode = 'parked'; s.goal = null; s.speed = 0; if (s.routeTag) { s.at = s.routeTag === 'my' ? 'house' : s.routeTag; s.routeTag = null; } }
    else if (rt === null && s.routeTag && s.route && s.route.length === 0) { s.mode = 'parked'; s.speed = 0; s.at = s.routeTag === 'my' ? 'house' : s.routeTag; s.routeTag = null; s.route = null; }
  }
  s.yawRate = wrapPi(s.heading - prevH) / Math.max(1e-4, dt); s.laneVel = (s.laneCur - prevLane) / Math.max(1e-4, dt);
  return s;
}
/** which record the trike's point is on (hysteresis is the drive's own plateId; this is the plain radius test used by tests / tap picking) */
export const plateAt = (x: number, z: number, plates: readonly Plate[], pad = 0): Plate | null => { for (const p of plates) if (Math.hypot(x - p.cx, z - p.cz) <= p.R + pad) return p; return null; };
