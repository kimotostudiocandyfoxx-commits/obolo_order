/**
 * 天王星の街を自由に歩く (client 2026-12-14, /lab/uranus-town; design/spec/uranus-town.md).
 *
 * A floating sky town: a round plaza with a fountain at its heart, radial streets leaving it, shops along the street.
 * Everything you see is painted: shop fronts, fountain, lamps and planters are painted cards (front-facing pictures)
 * standing in a real 3D town, so walking gives true parallax while every surface stays the painting itself — unlit,
 * sRGB textures, no tone mapping, the output encoded once (the lessons of the Uranus home lab: the v2 there went dark from
 * a missing colour conversion and a shading pass). The camera keeps one direction (looking up the main street) and
 * follows the walker from behind and above, so "where the finger is" always means the same on screen.
 *
 * Walkable ground: the plaza disc (minus the fountain) and the main street's strip; the other streets' mouths are
 * dressed but closed with planters for this prototype. Moving into anything else slides along its edge.
 */
export interface TownLayout {
  sky: string;
  floor: string;
  haze: string;
  fountain: { src: string; aspect: number; sill?: number };
  lamp: { src: string; aspect: number };
  planter: { src: string; aspect: number };
  bunting: { src: string; aspect: number };
  /** shop fronts: the picture and where its door is on it (fractions x, y, w, h; y down) */
  shops: { src: string; aspect: number; door: [number, number, number, number]; sill?: number }[];
  minis: { src: string; aspect: number }[];
  clouds: { src: string; aspect: number }[];
}

export interface ShopInfo {
  id: string;
  name: string;
  maker: string;
  /** the shop's interior template */
  kind: string;
}

export type Quality = 'hi' | 'lo';
export type Facing = { view: 'back' | 'side' | 'q3' | 'front'; flip: boolean };

/** the plaza's radius, the fountain's (not walkable), a street's half width and length */
export const PLAZA_R = 7.2;
export const FOUNTAIN_R = 1.9;
export const STREET_HW = 2.6;
export const STREET_L = 30;
export const SHOP_X = 3.9;
export const SHOP_H = 5.6;
/** the camera: this far behind and above the walker, looking a little ahead of them */
export const CAM_BACK = 6.3;
export const CAM_UP = 3.05;

/**
 * v2 (client 2026-12-16): the town stands on a small planet. The town is laid out flat (x, z) — walking, doors and
 * streets are plain 2D maths — and every vertex is wrapped onto a sphere of radius BEND_R around the walker, so the
 * ground falls away on every side and only the nearest ~6–12 shops stand above the horizon (the rest is the painted sky).
 */
import { LENS_DEFAULT, lensRadius } from '@/lib/trip3d/lens';
/** the planet: its lens (the shared trip parameter, 0..1) and the radius that gives; set once per visit with setLens */
export const planet = { lens: LENS_DEFAULT, R: lensRadius(LENS_DEFAULT) };
export function setLens(l: number) {
  planet.lens = l;
  planet.R = lensRadius(l);
}
/** shops further than this (flat distance from the walker) are not drawn: they are under the horizon */
export const CULL_D = 27;
export const MAX_SHOPS_SHOWN = 12;

/** the open streets leave the plaza at these angles (0 = up the screen at the start, −z), clockwise */
export const STREETS = [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3];
/** the closed street mouths (dressed with planters) */
export const MOUTHS = [Math.PI / 3, Math.PI, -Math.PI / 3];
export const SHOPS_PER_STREET = 6;
/** a direction's unit vector along it (from the plaza out) and to its right */
export const along = (a: number): [number, number] => [Math.sin(a), -Math.cos(a)];
export const right = (a: number): [number, number] => [Math.cos(a), Math.sin(a)];

export interface TownScene {
  resize(W: number, H: number): void;
  /** the walker at (x, z) heading `yaw` (the STREETS angle) at `speed`; t seconds; bob 0..1 of the step */
  draw(t: number, x: number, z: number, bob: number, yaw: number, speed: number): void;
  /** the camera's current yaw (the STREETS angle it looks along) */
  camYaw(): number;
  /** stop drawing (inside a shop) */
  hold(on: boolean): void;
  /** a screen point (CSS px) onto the ground (world x, z), or null */
  ground(sx: number, sy: number): [number, number] | null;
  /** a flat-town point to the screen (CSS px), through the planet's bend */
  screen(x: number, y: number, z: number): [number, number];
  /** which shop front is under this screen point */
  pickShop(sx: number, sy: number): number | null;
  /** the spot in front of shop i's door where the walker stands to go in */
  door(i: number): { x: number; z: number };
  info(): string;
  dispose(): void;
}

export interface ShopSpot {
  street: number;
  side: -1 | 1;
  x: number;
  z: number;
  /** the shop front's yaw (its front faces the street, a little toward the plaza) */
  yaw: number;
  /** how far out along its street */
  out: number;
}

export const shopSpots = (n: number): ShopSpot[] =>
  Array.from({ length: n }, (_, i) => {
    const street = Math.floor(i / SHOPS_PER_STREET) % STREETS.length;
    const k = i % SHOPS_PER_STREET;
    const a = STREETS[street];
    const side: -1 | 1 = k % 2 ? 1 : -1;
    const out = PLAZA_R + 4.2 + Math.floor(k / 2) * 8.6;
    const [dx, dz] = along(a);
    const [rx, rz] = right(a);
    // the front's normal: toward the street's middle line, turned a little back toward the plaza
    const nx = -side * rx * 0.82 - dx * 0.57;
    const nz = -side * rz * 0.82 - dz * 0.57;
    return { street, side, x: dx * out + rx * side * SHOP_X, z: dz * out + rz * side * SHOP_X, yaw: Math.atan2(nx, nz), out };
  });

const insideWalk = (x: number, z: number) => {
  const r = Math.hypot(x, z);
  if (r < FOUNTAIN_R) return false;
  if (r < PLAZA_R - 0.5) return true;
  for (const a of STREETS) {
    const [dx, dz] = along(a);
    const [rx, rz] = right(a);
    const o = x * dx + z * dz;
    const c = x * rx + z * rz;
    if (Math.abs(c) < STREET_HW && o > PLAZA_R - 1.6 && o < PLAZA_R + STREET_L) return true;
  }
  return false;
};

/** in front of shop i's door, at the street's edge on that side (always walkable) */
export const doorOf = (n: number, i: number) => {
  const sp = shopSpots(n)[i];
  const [dx, dz] = along(STREETS[sp.street]);
  const [rx, rz] = right(STREETS[sp.street]);
  const o = sp.out - 0.9;
  const c = sp.side * (STREET_HW - 0.25);
  return { x: dx * o + rx * c, z: dz * o + rz * c };
};

/** keep a walker step inside the walkable ground (slides along edges; round the fountain you are pushed out to its rim) */
export function walkable(x0: number, z0: number, x1: number, z1: number): [number, number] {
  const r = Math.hypot(x1, z1);
  if (r < FOUNTAIN_R) {
    const k = (FOUNTAIN_R + 0.01) / Math.max(r, 1e-4);
    x1 = r < 1e-4 ? FOUNTAIN_R : x1 * k;
    z1 *= r < 1e-4 ? 0 : k;
    // walking dead-centre at the fountain: lean to one side so you slide round it instead of standing against it
    const r0 = Math.hypot(x0, z0) || 1;
    const tx = -z0 / r0;
    const tz = x0 / r0;
    const sgn = tx >= 0 ? 1 : -1;
    x1 += tx * sgn * 0.05;
    z1 += tz * sgn * 0.05;
    // the push must not jump: never move further than the step asked for (plus the slide)
    if (Math.hypot(x1 - x0, z1 - z0) > 0.25) return [x0, z0];
  }
  if (insideWalk(x1, z1)) return [x1, z1];
  if (insideWalk(x1, z0)) return [x1, z0];
  if (insideWalk(x0, z1)) return [x0, z1];
  return [x0, z0];
}

/**
 * The flat town point (x, y, z) wrapped onto the small planet whose top is the walker at (cx, cz): the same arc length
 * along the ground, heights along the sphere's normal. The GPU does the same in bend.ts (keep the two identical).
 */
export function bendPoint(cx: number, cz: number, x: number, y: number, z: number, R = planet.R): [number, number, number] {
  const rx = x - cx;
  const rz = z - cz;
  const d = Math.hypot(rx, rz);
  if (d < 1e-5) return [x, y, z];
  const a = d / R;
  const rr = R + y;
  const s = (rr * Math.sin(a)) / d;
  return [cx + rx * s, rr * Math.cos(a) - R, cz + rz * s];
}

/** a point on the planet's surface (bent space) back to the flat town (x, z) */
export function unbendGround(cx: number, cz: number, px: number, py: number, pz: number, R = planet.R): [number, number] {
  const nx = px - cx;
  const ny = py + R;
  const nz = pz - cz;
  const n = Math.hypot(nx, ny, nz) || 1;
  const a = Math.acos(Math.max(-1, Math.min(1, ny / n)));
  const h = Math.hypot(nx, nz);
  if (h < 1e-6) return [cx, cz];
  return [cx + (nx / h) * a * R, cz + (nz / h) * a * R];
}

/** the walker's heading in a camera frame: the camera looks along `camYaw` (the same angle as STREETS) */
export function toCamera(vx: number, vz: number, camYaw: number): [number, number] {
  const [fx, fz] = along(camYaw);
  const [rx, rz] = right(camYaw);
  // facingOf wants (dx, dz) with −z = away from the camera
  return [vx * rx + vz * rz, -(vx * fx + vz * fz)];
}

/**
 * which rig view (and mirror) shows a walker heading (dx, dz) to a camera that looks up −z: walking away → back, across →
 * side, toward the camera at a slant → 3/4, straight toward → front. `nativeRight`: which way the painted side/3/4 face.
 */
export function facingOf(dx: number, dz: number, prev: Facing, nativeRight = { side: true, q3: true }): Facing {
  const a = (Math.atan2(dx, -dz) * 180) / Math.PI; // 0 = away from the camera, ±180 = toward it
  const abs = Math.abs(a);
  // hysteresis: stay in the current view a few degrees past its edge
  const edges = { back: 50, side: 118, q3: 158 };
  const pad = 8;
  const inView = (v: Facing['view']) => {
    if (v === 'back') return abs < edges.back + pad;
    if (v === 'side') return abs > edges.back - pad && abs < edges.side + pad;
    if (v === 'q3') return abs > edges.side - pad && abs < edges.q3 + pad;
    return abs > edges.q3 - pad;
  };
  const right = a > 0;
  const flipFor = (v: Facing['view']) => (v === 'side' ? right !== nativeRight.side : v === 'q3' ? right !== nativeRight.q3 : false);
  if (inView(prev.view) && (prev.view === 'back' || prev.view === 'front' || prev.flip === flipFor(prev.view))) return prev;
  const view: Facing['view'] = abs < edges.back ? 'back' : abs < edges.side ? 'side' : abs < edges.q3 ? 'q3' : 'front';
  return { view, flip: flipFor(view) };
}
