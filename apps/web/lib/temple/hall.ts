/**
 * The Temple on Earth (地球の神殿), the hall: pure layout + walking logic (tested in hall.test.ts). World units are AVATAR HEIGHTS like the Moon plaza's drawn units
 * (the hero is ~1.26 tall, see lib/moon3d/scale.ts); +z is the entrance (south), the rocket stands at the far (north, -z) end. Nothing here touches three.js or the DOM.
 *
 * Adding a second area later (the meadow / the gate / the exterior): write another `Area` next to HALL (its own bounds, solids, spots) and register it in lib/temple/areas.ts;
 * the world, the walking step and the station triggers below only ever read an Area.
 */
import { U, SPEED, CAM_J, HERO_H } from '@/lib/moon3d/feel';

export type Solid = { x: number; z: number; r: number };
export type StationId = 'invite' | 'mana' | 'rules';
export type Spot = { x: number; z: number };
export type Station = Spot & { id: StationId; /** the walking-up spot in front of it (where the hero stops) */ stand: Spot; label: string };
export type AreaExit = { x0: number; x1: number; z0: number; z1: number; /** the area id the walker goes to when it stands inside this rectangle */ to: string };
export type Area = {
  id: string;
  /** doors to other areas (the host fades to the next scene) */
  exits?: AreaExit[];
  /** where the walker appears when it comes from another area: by the area id it came from (default: `start`) */
  arrive?: Record<string, Spot & { face?: number }>;
  /** the walkable rectangle (before the walker's own radius): inside the walls, short of the entrance so the follow camera never has the room's edge in view */
  bounds: { x0: number; x1: number; z0: number; z1: number };
  /** the room's walls (the visual shell); the follow camera stands up to ~6.4 behind the walker, so the shell reaches well past the walkable south edge */
  hall: { x0: number; x1: number; z0: number; z1: number };
  /** the walker may start here */
  start: Spot;
  /** round obstacles (columns, the dais, the desks); the walker's radius is added by `stepWalk` */
  solids: Solid[];
  stations: Station[];
  monban?: Spot & { r: number };
  rocket?: Spot & { r: number };
};

/** the walker's own radius (avatar heights): the standing Moon body is ~0.31 wide at the default scale */
export const WALKER_R = 0.32;
/** a station answers a tap at once when the hero is within this of its centre; farther, the hero walks up first */
export const STATION_NEAR = 1.9;
/** a tap this close (world units) to the hit circle is a hit; the screen test in the world is in pixels, this one is the pure fallback for tests / keyboards */
export const MONBAN_NEAR = 2.3;

const COL_X = 3.6;
const COL_Z = [12.4, 8.8, 5.2, 1.6, -2.0, -5.6];
const columns: Solid[] = COL_Z.flatMap((z) => [{ x: -COL_X, z, r: 0.56 }, { x: COL_X, z, r: 0.56 }]);
const DAIS = { x: 0, z: -9.7, r: 3.9 };
const stations: Station[] = [
  { id: 'invite', x: -1.9, z: 0.8, stand: { x: -1.2, z: 2.1 }, label: 'ともだちを よぶ' },
  { id: 'mana', x: 1.9, z: 0.8, stand: { x: 1.2, z: 2.1 }, label: 'マナ' },
  { id: 'rules', x: 0, z: -2.9, stand: { x: 0, z: -1.5 }, label: 'しつもん・きまり' },
];
const monban = { x: 1.55, z: 4.9, r: 0.5 };

export const HALL: Area = {
  id: 'hall',
  bounds: { x0: -2.75, x1: 2.75, z0: -12.5, z1: 10.4 },
  hall: { x0: -5.6, x1: 5.6, z0: -13, z1: 14 },
  start: { x: 0, z: 7.0 },
  solids: [...columns, { x: DAIS.x, z: DAIS.z, r: DAIS.r + 0.35 }, ...stations.map((s) => ({ x: s.x, z: s.z, r: 0.62 })), { x: monban.x, z: monban.z, r: monban.r }],
  stations,
  monban,
  rocket: { x: DAIS.x, z: DAIS.z, r: 1.3 },
  exits: [{ x0: -1.8, x1: 1.8, z0: 9.9, z1: 14, to: 'gate' }],
  arrive: { gate: { x: 0, z: 8.9, face: Math.PI } },
};
export const HALL_DAIS = DAIS;
export const HALL_COLUMNS = columns;

/** push a point out of every solid (and back inside the bounds); returns the settled point */
export function settle(a: Area, x: number, z: number, walkerR = WALKER_R): Spot {
  const b = a.bounds;
  x = Math.min(b.x1 - walkerR, Math.max(b.x0 + walkerR, x));
  z = Math.min(b.z1 - walkerR, Math.max(b.z0 + walkerR, z));
  for (let i = 0; i < 2; i++) {
    for (const s of a.solids) {
      const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), rr = s.r + walkerR;
      if (d < rr) { if (d < 1e-4) { x = s.x; z = s.z + rr; } else { x = s.x + (dx / d) * rr; z = s.z + (dz / d) * rr; } }
    }
    x = Math.min(b.x1 - walkerR, Math.max(b.x0 + walkerR, x));
    z = Math.min(b.z1 - walkerR, Math.max(b.z0 + walkerR, z));
  }
  return { x, z };
}
export const isWalkable = (a: Area, x: number, z: number, walkerR = WALKER_R): boolean => { const p = settle(a, x, z, walkerR); return Math.hypot(p.x - x, p.z - z) < 1e-6; };

export type WalkState = { x: number; z: number; vx: number; vz: number; /** facing, rad: 0 = toward -z (north), + = turning east, as the Moon plaza's MeadowState.face */ face: number; t: number };
export type WalkInput = { hold: boolean; dx: number; dz: number; /** 0..1 how far the finger is */ amt: number };
export const newWalk = (a: Area): WalkState => ({ x: a.start.x, z: a.start.z, vx: 0, vz: 0, face: Math.PI, t: 0 });

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));
export function turnToward(a: number, b: number, dt: number, rate: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * ease(rate, dt);
}

/**
 * One step of walking: the Moon plaza's own dynamics (lib/meadow/world.ts stepMeadow: the same ease rates, turning rate and 0.35-unit sub-steps, so it feels the same) in avatar-height
 * units. `speedU` = the wanted ground speed in units/s (the plaza's steer.ts speedAt * U); the area's bounds and solids slide the walker.
 */
export function stepWalk(a: Area, st: WalkState, inp: WalkInput, dt: number, speedU: number, /** the speed the Moon plaza would run at for this input (before the temple's screen factor): sets the ease rates, so the ease-in time is the Moon's own */ easeU: number = speedU): WalkState {
  dt = clamp(dt, 0, 0.1);
  st.t += dt;
  const k = Math.max(0.2, easeU / (SPEED * U));
  const want = inp.hold ? speedU * clamp(inp.amt, 0.35, 1) : 0;
  const tx = inp.hold ? inp.dx * want : 0, tz = inp.hold ? inp.dz * want : 0;
  st.vx += (tx - st.vx) * ease((inp.hold ? 7 : 5) * Math.sqrt(k), dt);
  st.vz += (tz - st.vz) * ease((inp.hold ? 7 : 5) * Math.sqrt(k), dt);
  if (inp.hold && (inp.dx || inp.dz)) st.face = turnToward(st.face, Math.atan2(inp.dx, -inp.dz), dt, 9 * Math.sqrt(k));
  const len = Math.hypot(st.vx, st.vz) * dt;
  const nSub = Math.max(1, Math.ceil(len / 0.12));
  for (let i = 0; i < nSub; i++) {
    const nx = st.x + (st.vx * dt) / nSub, nz = st.z + (st.vz * dt) / nSub;
    const p = settle(a, nx, nz);
    // a wall or a column that stops the move eats the speed along it (the Moon's "slide along the edge": settle already slides; this only damps what was pushed back)
    if (Math.abs(p.x - nx) > 1e-6) st.vx *= 0.5;
    if (Math.abs(p.z - nz) > 1e-6) st.vz *= 0.5;
    st.x = p.x; st.z = p.z;
  }
  return st;
}

/** the station whose centre is within `near` of the point (the nearest one), or null */
export function stationNear(a: Area, x: number, z: number, near = STATION_NEAR): Station | null {
  let best: Station | null = null, bd = near;
  for (const s of a.stations) { const d = Math.hypot(s.x - x, s.z - z); if (d <= bd) { best = s; bd = d; } }
  return best;
}
/** the hero's stopping spot for a station: its authored stand spot moved to the nearest walkable point */
export const standSpot = (a: Area, s: Station): Spot => settle(a, s.stand.x, s.stand.z);
export const monbanNear = (a: Area, x: number, z: number, near = MONBAN_NEAR): boolean => !!a.monban && Math.hypot(a.monban.x - x, a.monban.z - z) <= near;
/** the exit the point stands in, or null */
export const exitAt = (a: Area, x: number, z: number): AreaExit | null => a.exits?.find((e) => x >= e.x0 && x <= e.x1 && z >= e.z0 && z <= e.z1) ?? null;

/** a tap on a thing: the walk-up plan. 'open' = the hero is already there; otherwise the spot to walk to, then open on arrival */
export type TapPlan = { type: 'open' } | { type: 'walk'; to: Spot };
export function planStationTap(a: Area, hero: Spot, id: StationId): TapPlan {
  const s = a.stations.find((q) => q.id === id)!;
  if (Math.hypot(s.x - hero.x, s.z - hero.z) <= STATION_NEAR) return { type: 'open' };
  return { type: 'walk', to: standSpot(a, s) };
}

/** the steering vector toward a goal (unit; 0 when there) and whether it has arrived */
export function steerTo(hero: Spot, goal: Spot, arriveR = 0.35): { dx: number; dz: number; arrived: boolean; dist: number } {
  const dx = goal.x - hero.x, dz = goal.z - hero.z, d = Math.hypot(dx, dz);
  if (d <= arriveR) return { dx: 0, dz: 0, arrived: true, dist: d };
  return { dx: dx / d, dz: dz / d, arrived: false, dist: d };
}

export const MOON_CAM_HEIGHTS = CAM_J.dist / HERO_H;
/**
 * The temple's walking speed, matched to the Moon plaza ON SCREEN (owner, twice: the gate felt slow). Measured, not derived (scripts/e2e/speed-compare.mjs: both worlds, the same scripted
 * input, 390x844, ground point under the hero's feet, in simulated seconds): the Moon plaza's walk scrolls its ground at 184 px/s (run 277), 1.74 heights/s. The first fix (K 1.5, the ratio of
 * the visible ground per screen height) was still 0.67 of that (124 px/s walking), because the temple cameras are lower and wider: a point on the ground under the hero moves f * sin(pitch) / (dist * tan(fov/2))
 * pixels per world unit of travel (f the focal length in px; the hero sits near the optical axis), a smaller number for the temple than for the Moon (pitch 33, dist 30/2.9 heights, fov 38):
 *   Moon 0.153   gate (pitch 21, dist 10.5, fov 56) 0.0641   hall (pitch 27, dist 10.5, fov 54) 0.0849   ->  analytic K gate 2.39, hall 1.80 (the measured factor is within 7 %)
 * The shipped values are the measured ones, a hair above the Moon (ground px/s 1.03x). Ease-in uses the Moon's own rates (stepWalk easeU), so the speed ramp takes the same 0.4 s.
 */
export const MOON_GROUND_FLOW = Math.sin((CAM_J.pitchDeg * Math.PI) / 180) / (MOON_CAM_HEIGHTS * Math.tan((CAM_J.fov * Math.PI) / 360));
/** ground pixels per world unit under the hero for a camera (pitch deg, dist in heights, fov deg), up to the focal factor: the pure analytic form of the above */
export const groundFlow = (c: { pitch: number; dist: number; fov: number }) => Math.sin((c.pitch * Math.PI) / 180) / (c.dist * Math.tan((c.fov * Math.PI) / 360));
export const analyticSpeedK = (c: { pitch: number; dist: number; fov: number }) => MOON_GROUND_FLOW / groundFlow(c);
/** kept for the old hall test's name: ratio of the visible ground per screen height only (superseded by analyticSpeedK) */
export const screenSpeedK = (fov: number, dist: number) => (Math.tan((fov * Math.PI) / 360) / Math.tan((CAM_J.fov * Math.PI) / 360)) * (dist / MOON_CAM_HEIGHTS);
export const GATE_SPEED_K = 2.36;
export const HALL_SPEED_K = 1.8;
/** the factor of an area (gate front or hall) */
export const speedKOf = (areaId: string) => (areaId === 'gate' ? GATE_SPEED_K : HALL_SPEED_K);
/** the cameras (pitch deg, distance in avatar heights, vertical fov deg); here so the speed factor and its test stay pure */
export const HALL_CAM = { pitch: 27, dist: 10.5, fov: 54 } as const;
export const GATE_CAM = { pitch: 21, dist: 10.5, fov: 56 } as const;
