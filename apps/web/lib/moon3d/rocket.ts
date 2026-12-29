import { HERO_H } from './feel';

/**
 * THE MOON ROCKET (owner's concept 1, the chubby pastel rocket on its quilted launch pad with three cloud puffs): a decoration in the plaza at the LEFT of the sofa as the default first-view camera
 * sees it (the summon pad is diagonally right). A solid (the hero walks round it), it idles with a tiny wobble; a tap on it walks the hero in through the back door (?rocketenter=0 turns that off, ?rocketlaunch=1 adds the lift-off prototype). ?rocket=0 turns it off.
 * The model (public/lab/moon/rocket_door.glb, scripts/moonassets/rocket-door-process.mjs) is 1.0 tall with its origin at the centre of the pad's bottom; the plaza scales it by `h`.
 * Pure helpers here (tested); the look and the loading are components/moon3d/rocketModel.ts.
 */
/** ?rocket=0 = off; default on */
export const rocketOn = (q: string | null) => q !== '0';
/**
 * where it stands (avatar heights; +x is the camera's right, +z toward the camera) and how tall it is (avatar heights, pad included).
 * WIDE screens (landscape, tablets): well LEFT of the sofa, outside the cloud ring, about 1.9 times the hero: a landmark that does not take the sofa's place.
 * PORTRAIT (a phone sees only about 2 heights across, panned right for the summon pad, so anything left of the sofa is off screen): the same left side but pulled in to the front-left corner
 * of the ring, so its right half shows at the screen's left edge, below the sofa's bed (the sofa itself stays clear), a little smaller (1.6).
 */
export type RocketPlace = { x: number; z: number; h: number };
/**
 * The places (owner 12/22: size 2 = 1.9x the first version; owner on a phone, later 12/22: it stood too far in FRONT of the sofa, so it now stands at angle about 308 degrees round the sofa, in the
 * gap between the placement spots s7 (285.5 deg) and s8 (330.5 deg) on their ring of radius 6.1, between the sofa's cloud ring (2.3) and that ring): one per screen class, each the point of the free
 * region (gap >= 0.43 to the cloud ring, the pad, the hero's start and lanes and both spots) that is farthest to the right = nearest to the first view. A phone shows only about 2 heights across the
 * middle, so the rocket is off screen in the first view (its right edge is at about x = -2.2) and comes into view when the hero walks left or the camera follows. 
 * a tablet held upright sees more; a landscape screen shows it whole, clearly left of the sofa. All are outside the sofa ring, the summon pad's collider and the hero's start (tested).
 */
export const ROCKET_PLACES: Record<ScreenClass, RocketPlace> = {
  phone: { x: -3.25, z: 2.8, h: 3.04 },
  tablet: { x: -2.95, z: 2.9, h: 2.7 },
  wide: { x: -3.1, z: 2.85, h: 2.9 },
};
export type ScreenClass = 'phone' | 'tablet' | 'wide';
export const screenClass = (w: number, h: number): ScreenClass => (w < h * 0.62 ? 'phone' : w < h * 0.8 ? 'tablet' : 'wide');
export const ROCKET = {
  /** the pad + clouds footprint radius, in model units (the model is 1.0 tall) */
  footR: 0.44,
  /** the angle (rad) the porthole is off the model's +z axis (it faces +z, 9 degrees toward +x) */
  portholeRad: 0.156,
  /** the model's pad top (model units): the wobble pivots here, so the feet never leave the pad */
  padTopY: 0.17,
};
/** ?rocketat=x,z[,h] overrides the place for every screen (a test / tuning hook); null = the screen's own */
export function rocketOverrideFrom(q: string | null): RocketPlace | null {
  const n = (q ?? '').split(',').map(Number);
  if (n.length >= 2 && n.slice(0, 2).every(Number.isFinite)) return { x: n[0], z: n[1], h: Number.isFinite(n[2]) && n[2] > 0 ? n[2] : ROCKET_PLACES.wide.h };
  return null;
}
export const rocketPlaceFor = (cls: ScreenClass, override: RocketPlace | null = null): RocketPlace => override ?? ROCKET_PLACES[cls];
/** the walk collider radius round the rocket's centre (avatar heights): the pad's footprint plus the walker's own radius */
export const rocketColliderR = (p: RocketPlace, walkerR: number) => p.h * ROCKET.footR * 0.92 + walkerR;
/** the collider in Jupiter units, the shape walk.ts / the chat camera read (lib/meadow/world.ts Solid) */
export const rocketSolid = (p: RocketPlace, walkerR: number) => ({ x: p.x * HERO_H, z: p.z * HERO_H, yaw: 0, half: 0, r: rocketColliderR(p, walkerR) * HERO_H });
/** the yaw (about +y) that turns the porthole toward a point (the default first-view camera): the model's porthole sits `portholeRad` off its +z axis */
export const rocketYawToward = (p: RocketPlace, tx: number, tz: number) => Math.atan2(tx - p.x, tz - p.z) - ROCKET.portholeRad;
/** the default first view's camera position (avatar heights): a portrait screen is panned right (PORTRAIT_PAN), the camera stands 30 Jupiter units back at pitch 33 degrees */
export const DEFAULT_CAM_XZ = { x: 0.9, z: 10.8 };
/** a friend's anchor (Jupiter units, circle radius rad) pushed out of the rocket's footprint plus a margin; `hero` = HERO_H */
export function avoidRocket(ax: number, az: number, rad: number, hero: number, p: RocketPlace, margin = 0.9): { ax: number; az: number } {
  const cx = p.x * hero, cz = p.z * hero, need = p.h * ROCKET.footR * hero + rad + margin;
  const dx = ax - cx, dz = az - cz, d = Math.hypot(dx, dz);
  if (d >= need) return { ax, az };
  const l = d || 1;
  return { ax: cx + (d ? dx / l : 1) * need, az: cz + (d ? dz / l : 0) * need };
}
/**
 * The idle: a very slow, tiny rocking of the rocket on its pad (about 0.5 degree) and a hair of breathing. `t` seconds. Returns the tilt about x / z (rad) and the lift (model units).
 * Two incommensurate slow sines, so it never reads as a loop; reduced motion = 0.
 */
export function rocketIdle(t: number, reduced = false): { rx: number; rz: number; dy: number } {
  if (reduced) return { rx: 0, rz: 0, dy: 0 };
  return { rx: 0.009 * Math.sin(t * 0.9), rz: 0.011 * Math.sin(t * 0.63 + 1.3), dy: 0.0015 * (1 + Math.sin(t * 1.1 + 0.4)) };
}

/**
 * A walking path (the sit walk, which ignores the solids) bent round the rocket's collider: any leg that passes within `c.r` of the centre gets a waypoint on the circle's side the leg grazes.
 * Pure, tested. `from` is where the walk starts.
 */
export function detourPath(from: { x: number; z: number }, path: { x: number; z: number }[], c: { x: number; z: number; r: number }): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  let a = from;
  for (const b of path) {
    for (let guard = 0; guard < 3; guard++) {
      const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
      const t = L2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / L2));
      const qx = a.x + dx * t, qz = a.z + dz * t, d = Math.hypot(qx - c.x, qz - c.z);
      if (d >= c.r * 0.999) break;
      let nx = qx - c.x, nz = qz - c.z; const nl = Math.hypot(nx, nz);
      if (nl < 1e-6) { nx = -dz; nz = dx; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; } else { nx /= nl; nz /= nl; }
      const w = { x: c.x + nx * (c.r * 1.12 + 0.1), z: c.z + nz * (c.r * 1.12 + 0.1) };
      out.push(w); a = w;
    }
    out.push(b); a = b;
  }
  return out;
}

// ---- the door (?rocketdoor=1: rocket_door.glb has a 'door' node whose pivot is its hinge) -----------------------------------------------------------------------------------------------------------
/** how far the leaf swings open (rad about its vertical hinge; negative = outward) */
/** the door model is turned this far (rad, toward the hero side) so that its back door faces left-and-away from the sofa and the camera can swing round to it; the porthole stays in view, three-quarters on */
export const DOOR_YAW = 0.85; // (no longer used by the model: see rocketDoorYaw)
/**
 * Which way the rocket faces (owner 12/22): diagonally to the RIGHT-FRONT as the first-view camera sees it: its porthole points ROCKET_FACING_DEG degrees from +z (toward the camera) toward +x (the screen's right).
 * The back door is then on the opposite, back-left side: it looks toward -x, -z, away from the sofa, the pad and the spots s1..s5; the nearest spot ring to the hero's stand spot there is s7 (more than 1.0 clear, tested).
 */
export const ROCKET_FACING_DEG = 40;
/** the rocket's turn about +y: the porthole (which sits `portholeRad` off the model's +z axis) points ROCKET_FACING_DEG from +z toward +x */
export const rocketDoorYaw = (_p?: { x: number; z: number }) => (ROCKET_FACING_DEG * Math.PI) / 180 - ROCKET.portholeRad;
export const DOOR_OPEN_RAD = -100 * (Math.PI / 180);
/** opening: an ease-out with a tiny overshoot (about 3 %), 0.75 s; closing: a plain ease in-out, 0.6 s */
export const DOOR_OPEN_S = 0.75, DOOR_CLOSE_S = 0.6;
export const doorOpenCurve = (u: number) => { const x = Math.min(1, Math.max(0, u)), c1 = 1.1, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
export const doorCloseCurve = (u: number) => { const x = Math.min(1, Math.max(0, u)); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
/** the door's tween: `to` 1 = open, 0 = shut; returns its openness (0..~1.03) at time `t` after the start from openness `from` */
export type DoorTween = { from: number; to: 0 | 1; t: number };
export const doorTweenValue = (d: DoorTween): number => {
  const dur = d.to === 1 ? DOOR_OPEN_S : DOOR_CLOSE_S, u = Math.min(1, d.t / dur);
  return d.to === 1 ? d.from + (1 - d.from) * doorOpenCurve(u) : d.from * (1 - doorCloseCurve(u));
};
export const doorTweenDone = (d: DoorTween) => d.t >= (d.to === 1 ? DOOR_OPEN_S : DOOR_CLOSE_S);

// ---- the enter prototype (?rocketenter=1): walk round to the door at the back, it opens, walk in (hidden), it closes; a second tap reverses it ----------------------------------------------------------
export type Enter2 = { x: number; z: number };
export type Circle = { x: number; z: number; r: number };
/** the door plane (a point on it, its outward normal), for clipping the hero: what is behind it is inside the rocket */
export type EnterGeo = { doorR: number; plane: { nx: number; nz: number; c: number }; door: Enter2; stand: Enter2; inside: Enter2; dir: Enter2; collider: Circle; /** every other collider the hero's walk must go round (scene units, already padded) */ others: Circle[] };
export type EnterStage = 'idle' | 'walkTo' | 'opening' | 'goIn' | 'closing' | 'inside' | 'openingOut' | 'goOut' | 'closingOut';
export type EnterState = { stage: EnterStage; t: number };
export const enterIdle = (): EnterState => ({ stage: 'idle', t: 0 });
/** which way the door faces in the plaza: the model's door is on its -z side, the group is yawed by `yaw` */
export const doorDir = (yaw: number): Enter2 => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
/**
 * The door's place in the model (measured on rocket_door.glb along the door's axis, model units, the model being 1.0 tall): the door plane is DOOR_R from the centre, the doorway's back wall BACK_R (the hero is clipped there:
 * it walks into the recess, visible, and goes through the back wall into the dark), the hero's resting place inside INSIDE_R (behind the wall).
 * The ground under the door is not flat: the pad's edge (0.36), the pad top (about 0.09), the lavender step (0.34 up, from 0.25 in) and the doorway floor (0.355): DOOR_PROFILE is the walking surface's height along the axis.
 */
export const DOOR_R = 0.235, BACK_R = 0.032, INSIDE_R = -0.08;
export const DOOR_PROFILE: [number, number][] = [[0.4, 0], [0.37, 0.02], [0.345, 0.078], [0.3, 0.092], [0.27, 0.095], [0.245, 0.3], [0.23, 0.345], [0.1, 0.355], [0, 0.355]];
/** the height (model units) of the surface the hero stands on at distance r (model units) from the rocket's middle along the door's axis (piecewise linear, flat outside the pad) */
export function doorLift(r: number): number {
  const P = DOOR_PROFILE;
  if (r >= P[0][0]) return 0;
  for (let i = 1; i < P.length; i++) if (r >= P[i][0]) { const [r0, y0] = P[i - 1], [r1, y1] = P[i], t = (r0 - r) / (r0 - r1); return y0 + (y1 - y0) * t * t * (3 - 2 * t); }
  return P[P.length - 1][1];
}
/** the hero shrinks a little as it goes into the doorway (1 outside, about 0.9 at the back) */
export const doorHeroScale = (rWorld: number, h: number) => 1 - 0.1 * Math.min(1, Math.max(0, (0.34 * h - rWorld) / (0.2 * h)));
export function enterGeo(p: RocketPlace, yaw: number, walkerR: number, others: Circle[] = []): EnterGeo {
  const dir = doorDir(yaw), dr = DOOR_R * p.h, sr = dr + 1.0, ir = INSIDE_R * p.h;
  const door = { x: p.x + dir.x * dr, z: p.z + dir.z * dr }, back = { x: p.x + dir.x * BACK_R * p.h, z: p.z + dir.z * BACK_R * p.h };
  return {
    doorR: dr, dir, door, stand: { x: p.x + dir.x * sr, z: p.z + dir.z * sr }, inside: { x: p.x + dir.x * ir, z: p.z + dir.z * ir },
    plane: { nx: dir.x, nz: dir.z, c: -(dir.x * back.x + dir.z * back.z) }, collider: { x: p.x, z: p.z, r: Math.min(rocketColliderR(p, walkerR), sr - 0.15) }, others, // (a big rocket, as on Jupiter: the stand spot is 1.0 outside the door whatever its size, so the walk collider never swallows it)
  };
}
export const enterBusy = (s: EnterState) => s.stage !== 'idle' && s.stage !== 'inside';
/** the camera of the entrance: behind the rocket, looking at the door (scene units) */
export function enterCam(p: RocketPlace, g: EnterGeo, wide?: { /** extra distance (scene units) */ back: number; /** camera height (x the rocket's height, plus 0.7) */ posY: number; /** look height (x the rocket's height) */ lookY: number }): { pos: { x: number; y: number; z: number }; look: { x: number; y: number; z: number } } {
  const d = 3.6 + 0.5 * p.h + (wide?.back ?? 0);
  return { pos: { x: g.door.x + g.dir.x * d, y: (wide?.posY ?? 0.55) * p.h + 0.7, z: g.door.z + g.dir.z * d }, look: { x: g.door.x - g.dir.x * 0.2, y: (wide?.lookY ?? 0.5) * p.h, z: g.door.z - g.dir.z * 0.2 } };
}
/** the ARRIVAL's door view (lib/moon3d/arrival.ts): a little farther and lower than the entrance's, so the door AND the animal that walks out of it (feet on the pad) are in the picture */
export const ARRIVAL_DOOR_VIEW = { back: 1.1, posY: 0.42, lookY: 0.33 };
export type EnterOut = { s: EnterState; /** steer toward this point (scene units), null = stand */ steer: Enter2 | null; /** door command */ door: 'open' | 'close' | null; /** how hidden the hero is, 0..1 */ hide: number; /** the camera swing target 0..1 */ cam: number; /** the hero is held at `inside` */ hold: boolean; /** the rocket's collider is off */ ghost: boolean; face: Enter2 | null };
const near = (a: Enter2, b: Enter2, r: number) => Math.hypot(a.x - b.x, a.z - b.z) < r;
/** one step; `hero` in scene units, `doorK` the door's openness now. A tap starts it (stage idle -> walkTo, inside -> openingOut): see `enterTap`. */
export function enterStep(s: EnterState, dt: number, hero: Enter2, g: EnterGeo, doorK: number): EnterOut {
  const t = s.t + dt; const go = (stage: EnterStage): EnterState => ({ stage, t: 0 });
  const o = (st: EnterState, p: Partial<EnterOut>): EnterOut => ({ s: st, steer: null, door: null, hide: 0, cam: 1, hold: false, ghost: false, face: null, ...p });
  switch (s.stage) {
    case 'idle': return o(s, { cam: 0 });
    case 'walkTo': {
      const via = routeAround(hero, g.stand, [{ ...g.collider, r: g.collider.r + 0.05 }, ...g.others]);
      if (near(hero, g.stand, 0.18)) return o(go('opening'), { door: 'open', face: g.door });
      return o({ stage: 'walkTo', t }, { steer: via[0] });
    }
    case 'opening': return doorK > 0.95 && t > 0.5 ? o(go('goIn'), { ghost: true, face: g.door }) : o({ stage: 'opening', t }, { face: g.door, door: doorK < 0.95 ? 'open' : null });
    case 'goIn': {
      const d = Math.hypot(hero.x - g.inside.x, hero.z - g.inside.z);
      if (d < 0.18) return o(go('closing'), { door: 'close', hide: 1, ghost: true, hold: true });
      const along = (hero.x - g.collider.x) * g.dir.x + (hero.z - g.collider.z) * g.dir.z; // how far out along the door's axis the hero is (0 = the rocket's middle)
      // the door starts to shut as soon as the hero is through it (it is hidden by the doorway's back wall plane, not by shrinking into the ground)
      return o({ stage: 'goIn', t }, { steer: g.inside, ghost: true, door: along < g.doorR - 0.25 ? 'close' : null });
    }
    case 'closing': return doorK < 0.02 && t > 0.4 ? o(go('inside'), { cam: 0, hide: 1, hold: true, ghost: true }) : o({ stage: 'closing', t }, { hide: 1, hold: true, ghost: true });
    case 'inside': return o(s, { cam: 0, hide: 1, hold: true, ghost: true });
    case 'openingOut': return doorK > 0.95 && t > 0.5 ? o(go('goOut'), { ghost: true, hide: 1 }) : o({ stage: 'openingOut', t }, { door: doorK < 0.95 ? 'open' : null, hide: 1, hold: true, ghost: true });
    case 'goOut': {
      const d = Math.hypot(hero.x - g.stand.x, hero.z - g.stand.z);
      if (d < 0.2) return o(go('closingOut'), { door: 'close', ghost: true });
      return o({ stage: 'goOut', t }, { steer: g.stand, ghost: true });
    }
    case 'closingOut': return doorK < 0.02 && t > 0.4 ? o(go('idle'), { cam: 0 }) : o({ stage: 'closingOut', t }, { ghost: true });
  }
}
export const enterTap = (s: EnterState): EnterState => (s.stage === 'idle' ? { stage: 'walkTo', t: 0 } : s.stage === 'inside' ? { stage: 'openingOut', t: 0 } : s);

// ---- routes and the entrance camera --------------------------------------------------------------------------------------------------------------------------------------------------------------
/** the walk-blocking solids (lib/meadow/world.ts Solid, Jupiter units) as circles in scene units: a capsule (half > 0) becomes a row of circles along its axis */
export function solidCircles(solids: { x: number; z: number; yaw: number; half: number; r: number }[], U: number): Circle[] {
  const out: Circle[] = [];
  for (const c of solids) {
    if (c.half <= 0.01) { out.push({ x: c.x * U, z: c.z * U, r: c.r * U }); continue; }
    const n = Math.max(2, Math.ceil((c.half * 2) / Math.max(0.2, c.r)) + 1), ax = Math.cos(c.yaw), az = -Math.sin(c.yaw);
    for (let i = 0; i < n; i++) { const t = (i / (n - 1) - 0.5) * 2 * c.half; out.push({ x: (c.x + ax * t) * U, z: (c.z + az * t) * U, r: c.r * U }); }
  }
  return out;
}
/** the waypoints from `from` to `to` that go round every circle (a few passes of detourPath; the first leg is what a walker steers at) */
export function routeAround(from: Enter2, to: Enter2, circles: Circle[]): Enter2[] {
  let path: Enter2[] = [to];
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const c of circles) { const next = detourPath(from, path, c); if (next.length !== path.length) { path = next; changed = true; } }
    if (!changed) break;
  }
  return path;
}
/** push a point out of every circle (radius + margin), a few passes */
export function clearOfCircles(p: { x: number; z: number }, circles: Circle[], margin: number): { x: number; z: number } {
  let x = p.x, z = p.z;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const c of circles) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), need = c.r + margin; if (d < need) { const l = d < 1e-6 ? 1 : d; x = c.x + (d < 1e-6 ? need : (dx / l) * need); z = c.z + (d < 1e-6 ? 0 : (dz / l) * need); moved = true; } }
    if (!moved) break;
  }
  return { x, z };
}
export type V3 = { x: number; y: number; z: number };
/**
 * The entrance camera's way: from the plaza camera `start` to `end` along an ARC round the rocket's middle `centre` (the shorter way, or the other one when that clips), the radius and the height eased, and every
 * sample pushed out of `circles` (+ margin) so the camera never enters a collider. `dir` = +1 / -1 is the arc's direction; `arcPlan` picks it by the least pushing.
 */
export function arcCamera(start: V3, end: V3, centre: Enter2, circles: Circle[], k: number, dir: 1 | -1, margin = 0.7): V3 {
  const a0 = Math.atan2(start.x - centre.x, start.z - centre.z), a1 = Math.atan2(end.x - centre.x, end.z - centre.z);
  let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  if (dir > 0 && da < 0) da += 2 * Math.PI; else if (dir < 0 && da > 0) da -= 2 * Math.PI;
  const r0 = Math.hypot(start.x - centre.x, start.z - centre.z), r1 = Math.hypot(end.x - centre.x, end.z - centre.z);
  const e = k * k * (3 - 2 * k), a = a0 + da * e, r = r0 + (r1 - r0) * e;
  const q = clearOfCircles({ x: centre.x + Math.sin(a) * r, z: centre.z + Math.cos(a) * r }, circles, margin);
  return { x: q.x, y: start.y + (end.y - start.y) * e, z: q.z };
}
export function arcPlan(start: V3, end: V3, centre: Enter2, circles: Circle[], margin = 0.7): 1 | -1 {
  const cost = (dir: 1 | -1) => { let c = 0; for (let i = 0; i <= 40; i++) { const k = i / 40, raw = arcCamera(start, end, centre, [], k, dir), safe = arcCamera(start, end, centre, circles, k, dir, margin); c += Math.hypot(raw.x - safe.x, raw.z - safe.z); } return c; };
  const cp = cost(1), cn = cost(-1);
  if (Math.abs(cp - cn) > 1e-6) return cp < cn ? 1 : -1;
  const a0 = Math.atan2(start.x - centre.x, start.z - centre.z), a1 = Math.atan2(end.x - centre.x, end.z - centre.z); let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  return da >= 0 ? 1 : -1; // equal cost: the shorter way
}
