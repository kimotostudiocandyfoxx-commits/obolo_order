/**
 * Free flight in the sky: the same hold-to-move control and feel as the home meadow (the camera never turns; hold = fly toward the
 * finger in screen space; the meadow's acceleration / stop / turn rates at its 2x speed), at a fixed high altitude, over the endless
 * island field (field.ts). The cruise speed is set by the renderer so the islands scroll across the screen as fast as the meadow does
 * (speed parity). Autopilot for 'fly to this island' (a tap on an island, an edge chip, a map pin) and the descent.
 * Pure (sky.test.ts); the renderer only reads it.
 */
import { HOME_ISLAND, SKY_SPEED } from './islands';
import { createField, type Field } from './field';
import { skyOf } from '../planet/current';

export type SkyInput = { hold: boolean; dx: number; dz: number; amt: number };
export type SkyState = {
  t: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** facing (rad, 0 = north, + = east), like the meadow */
  face: number;
  /** the island instance id (or 'home') under the player */
  over: string | null;
  /** fly-to: target and what to do on arrival */
  auto: { to: string; land: boolean } | null;
  /** the descent (0..1 progress) once 降りる is tapped */
  descend: { to: string; k: number; x0: number; z0: number } | null;
  /** (kept for the HUD; the field has no edge) */
  edge: boolean;
  /** how far north of the flier the island plane point that shows UNDER the flier on the screen is (the high camera looks down at a
   *  slant; set by the renderer): 'over an island', the fly-to target and the descent all use that point, so what you see is what lands */
  look: number;
  /** the user's field seed and the cruise speed (units/s) */
  seed: number;
  speed: number;
};

export const DESCEND_S = 1.3;
/** the meadow's feel at its default 2x speed: rates of speeding up / stopping / turning */
const K = Math.SQRT2;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));

const fields = new Map<string, Field>();
/** the endless field of the current planet's islands (Jupiter: its 4 categories, exactly as before) */
export function fieldFor(seed: number): Field {
  const ids = skyOf().islands, key = `${ids.join(',')}:${seed}`;
  let f = fields.get(key);
  if (!f) fields.set(key, (f = ids.join(',') === 'ramen,kpop,game,cat' ? createField(seed) : createField(seed, ids.map((id) => ({ id, w: 1 })))));
  return f;
}
/** a place: home, an island instance, or (legacy / search) a bare identity = its nearest instance to home */
export function placeOf(id: string, seed: number): { x: number; z: number; r: number } | null {
  if (id === 'home') return HOME_ISLAND;
  const f = fieldFor(seed);
  if (id.includes('@')) return f.byId(id);
  return f.nearestOf(id, 0, 0);
}
/** the island (instance id) or 'home' under a point */
export function islandUnder(x: number, z: number, seed: number, margin = 6): string | null {
  if (Math.hypot(x - HOME_ISLAND.x, z - HOME_ISLAND.z) < HOME_ISLAND.r + margin) return 'home';
  const n = fieldFor(seed).near(x, z, 60)[0];
  return n && n.d < n.r + margin ? n.id : null;
}

/**
 * where the player appears in the sky. Home with `dir` (the angle it left the rim at: 0 = east, pi/2 = south): above that rim point,
 * a little out, facing outward. Otherwise just past the south rim of the island it rose from (in view ahead, not under you).
 */
export function startSky(at: string, look = 0, opts: { seed?: number; speed?: number; dir?: number } = {}): SkyState {
  const seed = opts.seed ?? 1;
  const p = placeOf(at, seed) ?? HOME_ISLAND;
  const base = { t: 0, vx: 0, vz: 0, over: null, auto: null, descend: null, edge: false, look, seed, speed: opts.speed ?? SKY_SPEED };
  if (at === 'home' && opts.dir != null && Number.isFinite(opts.dir)) {
    const ux = Math.cos(opts.dir), uz = Math.sin(opts.dir), d = p.r + 22;
    return { ...base, x: p.x + ux * d, z: p.z + uz * d + look, face: Math.atan2(ux, -uz) };
  }
  return { ...base, x: p.x, z: p.z + look + p.r + 14, face: 0 };
}

function turnToward(a: number, b: number, dt: number, rate: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * ease(rate, dt);
}

export function flyTo(st: SkyState, to: string, land = false): boolean {
  if (!placeOf(to, st.seed) || st.descend) return false;
  st.auto = { to, land };
  return true;
}
export function startDescend(st: SkyState, to: string): boolean {
  const p = placeOf(to, st.seed);
  if (!p || st.descend) return false;
  st.auto = null;
  st.descend = { to, k: 0, x0: st.x, z0: st.z };
  return true;
}

/** one step; returns 'landed' once a descent has finished */
export function stepSky(st: SkyState, inp: SkyInput, dt: number): 'landed' | null {
  dt = Math.min(Math.max(dt, 0), 0.1);
  st.t += dt;
  st.edge = false;
  if (st.descend) {
    const d = st.descend, p = placeOf(d.to, st.seed)!;
    d.k = Math.min(1, d.k + dt / DESCEND_S);
    const e = d.k < 0.5 ? 2 * d.k * d.k : 1 - Math.pow(-2 * d.k + 2, 2) / 2;
    const nx = d.x0 + (p.x - d.x0) * e, nz = d.z0 + (p.z + 4 - d.z0) * e;
    st.vx = (nx - st.x) / Math.max(dt, 1e-3);
    st.vz = (nz - st.z) / Math.max(dt, 1e-3);
    st.x = nx;
    st.z = nz;
    if (Math.hypot(p.x - d.x0, p.z - d.z0) > 1) st.face = turnToward(st.face, Math.atan2(p.x - d.x0, -(p.z - d.z0)), dt, 6);
    return d.k >= 1 ? 'landed' : null;
  }
  // a finger on the screen takes over from the autopilot
  if (inp.hold && st.auto) st.auto = null;
  let tx = 0, tz = 0;
  if (st.auto) {
    const p = placeOf(st.auto.to, st.seed);
    if (!p) st.auto = null;
    else {
      const dx = p.x - st.x, dz = p.z + st.look - st.z, l = Math.hypot(dx, dz);
      // full speed, slowing over the last stretch (about a second out); arrive over the island's middle
      const sp = st.speed * 1.1 * Math.min(1, l / Math.max(30, st.speed * 0.9));
      if (l < 2.5) {
        const land = st.auto.land, to = st.auto.to;
        st.auto = null;
        if (land) startDescend(st, to);
      } else (tx = (dx / l) * sp), (tz = (dz / l) * sp);
      if (l > 1) st.face = turnToward(st.face, Math.atan2(dx, -dz), dt, 9 * K);
    }
  } else if (inp.hold) {
    // the meadow's rule: speed grows with how far the finger is from the figure (35 % .. 100 %)
    const want = st.speed * Math.min(1, Math.max(0.35, inp.amt));
    tx = inp.dx * want;
    tz = inp.dz * want;
    if (inp.dx || inp.dz) st.face = turnToward(st.face, Math.atan2(inp.dx, -inp.dz), dt, 9 * K);
  }
  // the meadow's get-up-to-speed / stop rates (7 / 5, scaled with its 2x speed)
  const rate = (inp.hold || st.auto ? 7 : 5) * K;
  st.vx += (tx - st.vx) * ease(rate, dt);
  st.vz += (tz - st.vz) * ease(rate, dt);
  st.x += st.vx * dt;
  st.z += st.vz * dt;
  st.over = islandUnder(st.x, st.z - st.look, st.seed);
  return null;
}
