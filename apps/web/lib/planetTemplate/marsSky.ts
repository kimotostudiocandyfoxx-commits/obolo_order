import { HOME_MAX, clamp, type AllowedArea } from './layout';
import { harbourScale } from './mercury';
import { makeBody, type FigureMotion } from './motion';

/**
 * Client 2026-12-05 (火星のホーム, phase 2): eight UFOs float in the open sky of the home (home candidate 1: the big
 * ringed planet upper left, three glowing ring stages at mid height, the crystal tower right of the middle, the city in
 * the lower third). Their spots keep clear of the painted ring stages and of each other: four small and far up in the sky,
 * two in front of the city, two big and near over the balcony rail. Each hovers on its spot — a slow bob, a little
 * sideways drift and tilt, every one on its own clock — and they fly in from the nearer side.
 *
 * [x, y, size, row]: the UFO's centre (fractions of the screen), its size against the home's figure slot, its row (depth)
 */
export type MarsSpot = readonly [x: number, y: number, size: number, row: 0 | 1 | 2];
export const MARS_SPOTS: readonly MarsSpot[] = [
  [0.8, 0.2, 0.6, 0],
  [0.48, 0.37, 0.6, 0],
  [0.15, 0.36, 0.6, 0],
  [0.87, 0.41, 0.6, 0],
  [0.22, 0.62, 0.78, 1],
  [0.7, 0.64, 0.78, 1],
  [0.25, 0.82, 0.98, 2],
  [0.72, 0.85, 0.98, 2],
];
/** the ring stages painted on the home (centre x, centre y, half width, half height, fractions): a UFO is never dropped on one */
export const MARS_RINGS: readonly (readonly [number, number, number, number])[] = [
  [0.15, 0.475, 0.14, 0.03],
  [0.47, 0.565, 0.07, 0.015],
  [0.925, 0.525, 0.05, 0.015],
];
/** a UFO's width at size 1 (px, the home's figure slot × 1.6, as Mercury's minis) */
export const MARS_UFO_PX = 104 * 1.6;
/** how far a UFO bobs (px) and drifts (px) */
export const MARS_BOB_PX = 7;
export const MARS_DRIFT_PX = 9;

const spot = (slot: number) => MARS_SPOTS[((slot % MARS_SPOTS.length) + MARS_SPOTS.length) % MARS_SPOTS.length];

/** a UFO's box at a spot (fractions of the screen, the picture square), for the no-overlap and ring tests */
export function marsSpotBox(slot: number, W: number, H: number): { l: number; r: number; t: number; b: number } {
  const [x, y, size] = spot(slot);
  const w = (MARS_UFO_PX * size * harbourScale(W, H)) / W;
  const h = (MARS_UFO_PX * size * harbourScale(W, H)) / H;
  return { l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 };
}

/** 3-2 Mars: a UFO stays in the sky over the home — never above the top bar or under the screen, never on a ring stage */
export const marsSky: AllowedArea = (x, y) => {
  let ny = clamp(y, 0.16, 0.9);
  for (const [cx, cy, hw, hh] of MARS_RINGS) if (Math.abs(x - cx) < hw && Math.abs(ny - cy) < hh + 0.05) ny = ny < cy ? cy - hh - 0.05 : cy + hh + 0.05;
  return { x: clamp(x, 0.08, 0.92), y: ny };
};

const rowOf = (y: number): 0 | 1 | 2 => (y < 0.5 ? 0 : y < 0.74 ? 1 : 2);
const sizeOf = (y: number) => clamp(0.6 + (y - 0.4) * 0.85, 0.55, 1);

export function marsSkyMotion(): FigureMotion {
  return {
    kind: 'drift',
    max: Math.min(HOME_MAX, MARS_SPOTS.length),
    slotRow: (slot) => spot(slot)[3],
    slotSize: (slot) => spot(slot)[2],
    spawn(slot, n, W, H) {
      const [x, y, size, row] = spot(slot);
      // they fly in from the nearer side, a little higher than their spot
      return makeBody({ cx: x, cy: y, size: size * harbourScale(W, H), row, x: W * (x < 0.5 ? -0.2 : 1.2), y: H * (y - 0.06), i: n });
    },
    step(b, dt, W, H, pace = 1) {
      if (b.drag) return;
      b.t += dt * pace;
      const tx = b.cx * W + Math.sin(b.t * 0.33 + b.i * 1.9) * MARS_DRIFT_PX;
      const ty = b.cy * H + Math.sin(b.t * 1.1 + b.i * 2.3) * MARS_BOB_PX;
      const k = Math.min(1, dt * 2.6);
      b.x += (tx - b.x) * k;
      b.y += (ty - b.y) * k;
      b.rot = Math.sin(b.t * 0.8 + b.i) * 2.2;
      b.flip = false;
    },
    drop(b, W, H, allowed = marsSky) {
      const r = allowed(b.x / W, b.y / H);
      b.cx = r.x;
      b.cy = r.y;
      b.x = r.x * W;
      b.y = r.y * H;
      b.size = sizeOf(r.y) * harbourScale(W, H);
      b.row = rowOf(r.y);
    },
  };
}
