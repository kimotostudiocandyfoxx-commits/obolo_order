/**
 * Free flight in the sky (phase 1): the same hold-to-move control as the home meadow (the camera never turns; hold = fly toward the
 * finger in screen space), at a fixed high altitude. Autopilot for 'fly to this island' (a tap on an island or a map pin) and the descent.
 * Pure (sky.test.ts); the renderer only reads it.
 */
import { HOME_ISLAND, ISLAND_BY_ID, SKY_EDGE, SKY_SPEED, islandUnder } from './islands';

export type SkyInput = { hold: boolean; dx: number; dz: number; amt: number };
export type SkyState = {
  t: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** facing (rad, 0 = north, + = east), like the meadow */
  face: number;
  /** the island (or 'home') under the player */
  over: string | null;
  /** fly-to: target and what to do on arrival */
  auto: { to: string; land: boolean } | null;
  /** the descent (0..1 progress) once 降りる is tapped */
  descend: { to: string; k: number; x0: number; z0: number } | null;
  /** pushed back by the sky's edge this frame */
  edge: boolean;
  /** how far north of the flier the island plane point that shows UNDER the flier on the screen is (the high camera looks down at a
   *  slant; set by the renderer): 'over an island', the fly-to target and the descent all use that point, so what you see is what lands */
  look: number;
};

export const DESCEND_S = 1.3;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));
const placeOf = (id: string) => (id === 'home' ? HOME_ISLAND : ISLAND_BY_ID.get(id) ?? null);

/** where the player appears in the sky: just past the south rim of the island it rose from (the island in view ahead, not under you) */
export function startSky(at: string, look = 0): SkyState {
  const p = placeOf(at) ?? HOME_ISLAND;
  return { t: 0, x: p.x, z: p.z + look + p.r + 14, vx: 0, vz: 0, face: 0, over: null, auto: null, descend: null, edge: false, look };
}

function turnToward(a: number, b: number, dt: number, rate: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * ease(rate, dt);
}

export function flyTo(st: SkyState, to: string, land = false): boolean {
  if (!placeOf(to) || st.descend) return false;
  st.auto = { to, land };
  return true;
}
export function startDescend(st: SkyState, to: string): boolean {
  const p = placeOf(to);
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
    const d = st.descend, p = placeOf(d.to)!;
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
    const p = placeOf(st.auto.to)!;
    const dx = p.x - st.x, dz = p.z + st.look - st.z, l = Math.hypot(dx, dz);
    // slow down over the last stretch; arrive over the island's middle
    const sp = SKY_SPEED * 1.15 * Math.min(1, l / 30);
    if (l < 2.5) {
      const land = st.auto.land, to = st.auto.to;
      st.auto = null;
      if (land) startDescend(st, to);
    } else (tx = (dx / l) * sp), (tz = (dz / l) * sp);
    if (l > 1) st.face = turnToward(st.face, Math.atan2(dx, -dz), dt, 5);
  } else if (inp.hold) {
    const want = SKY_SPEED * Math.min(1, Math.max(0.35, inp.amt));
    tx = inp.dx * want;
    tz = inp.dz * want;
    if (inp.dx || inp.dz) st.face = turnToward(st.face, Math.atan2(inp.dx, -inp.dz), dt, 7);
  }
  // a gentle glide: a little slower to start and stop than on the ground (a big sky)
  const rate = inp.hold || st.auto ? 4 : 2.2;
  st.vx += (tx - st.vx) * ease(rate, dt);
  st.vz += (tz - st.vz) * ease(rate, dt);
  st.x += st.vx * dt;
  st.z += st.vz * dt;
  // the soft edge of the sky: past SKY_EDGE the player is eased back (no hard wall)
  const r = Math.hypot(st.x, st.z);
  if (r > SKY_EDGE) {
    const k = SKY_EDGE / r;
    st.x *= k;
    st.z *= k;
    const ux = st.x / SKY_EDGE, uz = st.z / SKY_EDGE, out = st.vx * ux + st.vz * uz;
    if (out > 0) (st.vx -= out * ux), (st.vz -= out * uz);
    st.edge = true;
  }
  st.over = islandUnder(st.x, st.z - st.look);
  return null;
}
