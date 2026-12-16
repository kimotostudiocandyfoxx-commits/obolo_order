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

/** the plaza's radius, the fountain's (not walkable), the main street's half width and length */
export const PLAZA_R = 7.2;
export const FOUNTAIN_R = 1.9;
export const STREET_HW = 2.0;
export const STREET_L = 30;
export const SHOP_X = 3.85;
export const SHOP_H = 5.6;
/** the camera: this far behind and above the walker, looking a little ahead of them */
export const CAM_BACK = 6.3;
export const CAM_UP = 3.05;

export interface TownScene {
  resize(W: number, H: number): void;
  /** the walker at (x, z) facing `facing`; t seconds; bob 0..1 of the step */
  draw(t: number, x: number, z: number, bob: number, flip: boolean): void;
  /** a screen point (CSS px) onto the ground (world x, z), or null */
  ground(sx: number, sy: number): [number, number] | null;
  /** a world point to the screen (CSS px) */
  screen(x: number, y: number, z: number): [number, number];
  /** which shop front is under this screen point */
  pickShop(sx: number, sy: number): number | null;
  /** the spot in front of shop i's door where the walker stands to go in, and the shop's centre on screen */
  door(i: number): { x: number; z: number };
  info(): string;
  dispose(): void;
}

export const shopSpots = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const side: -1 | 1 = i % 2 ? 1 : -1;
    const z = -PLAZA_R - 4.2 - Math.floor(i / 2) * 8.6;
    return { side, x: side * SHOP_X, z };
  });

const insideWalk = (x: number, z: number) => {
  const r = Math.hypot(x, z);
  if (r < FOUNTAIN_R) return false;
  if (r < PLAZA_R - 0.5) return true;
  return Math.abs(x) < STREET_HW && z < -PLAZA_R + 1.6 && z > -PLAZA_R - STREET_L;
};

/** in front of shop i's door, at the street's edge on that side (always walkable) */
export const doorOf = (n: number, i: number) => {
  const sp = shopSpots(n)[i];
  return { x: sp.side * (STREET_HW - 0.25), z: sp.z + 0.9 };
};

/** keep a walker step inside the walkable ground (slides along edges; round the fountain you are pushed out to its rim) */
export function walkable(x0: number, z0: number, x1: number, z1: number): [number, number] {
  const r = Math.hypot(x1, z1);
  if (r < FOUNTAIN_R) {
    const k = (FOUNTAIN_R + 0.01) / Math.max(r, 1e-4);
    x1 = r < 1e-4 ? FOUNTAIN_R : x1 * k;
    z1 *= r < 1e-4 ? 0 : k;
    // the push must not jump: never move further than the step asked for (plus the slide)
    if (Math.hypot(x1 - x0, z1 - z0) > 0.25) return [x0, z0];
  }
  if (insideWalk(x1, z1)) return [x1, z1];
  if (insideWalk(x1, z0)) return [x1, z0];
  if (insideWalk(x0, z1)) return [x0, z1];
  return [x0, z0];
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
