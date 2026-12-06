import { HOME_MAX, clamp, type AllowedArea } from './layout';
import { harbourScale } from './mercury';
import { makeBody, type FigureMotion } from './motion';

/**
 * Client 2026-12-06 (火星を GPT で): eight riders float in the open sky of the new home (design/cast/mars4 home: a low,
 * wide, cinematic angle over the red-violet crystal city, the upper two thirds open sky). Each rider is a person standing
 * on a thin glowing disc (a 2:3 picture, the disc at its bottom). Three rows for depth: three small and high (far), three
 * at mid height, two big and low (near, in front of the city) — sized for a phone so none overlaps another. Each hovers
 * on its spot — a slow bob, a little sideways drift and tilt, every one on its own clock — and they fly in from the
 * nearer side.
 *
 * [x, y, size, row]: the rider's centre (fractions of the screen), its size (× MARS_RIDER_PX), its row (depth)
 */
export type MarsSpot = readonly [x: number, y: number, size: number, row: 0 | 1 | 2];
export const MARS_SPOTS: readonly MarsSpot[] = [
  [0.18, 0.25, 0.55, 0],
  [0.5, 0.22, 0.55, 0],
  [0.82, 0.26, 0.55, 0],
  [0.17, 0.46, 0.75, 1],
  [0.5, 0.43, 0.75, 1],
  [0.83, 0.47, 0.75, 1],
  [0.28, 0.69, 0.95, 2],
  [0.72, 0.7, 0.95, 2],
];
/** a rider's width at size 1 (px on a 390×844 phone); its picture is 2:3 */
export const MARS_RIDER_PX = 120;
export const MARS_RIDER_ASPECT = 1.5;
/** how far a rider bobs (px) and drifts (px) */
export const MARS_BOB_PX = 7;
export const MARS_DRIFT_PX = 8;

/** in landscape the sky is wide and low: four far ones in a row high up, two at mid height, two near and low */
export const MARS_SPOTS_LAND: readonly MarsSpot[] = [
  [0.14, 0.3, 0.55, 0],
  [0.38, 0.26, 0.55, 0],
  [0.62, 0.3, 0.55, 0],
  [0.86, 0.26, 0.55, 0],
  [0.26, 0.56, 0.75, 1],
  [0.74, 0.56, 0.75, 1],
  [0.11, 0.74, 0.95, 2],
  [0.89, 0.74, 0.95, 2],
];
/** a rider's scale on this screen: a phone's (harbourScale) in portrait; in landscape by the height (a phone turned: ≈ 0.8) */
export const riderScale = (W: number, H: number): number => (W > H ? clamp(H / 480, 0.6, 1.25) : harbourScale(W, H));

const spot = (slot: number, W = 390, H = 844) => {
  const all = W > H ? MARS_SPOTS_LAND : MARS_SPOTS;
  return all[((slot % all.length) + all.length) % all.length];
};

/** the home's figure box (px, PlanetTemplate .fig): the rider's disc stands on its bottom, its name under it */
const FIG_H = 120;
const NAME_H = 18;

/** a rider's box at a spot (fractions of the screen; the picture and its name under it), for the no-overlap test */
export function marsSpotBox(slot: number, W: number, H: number): { l: number; r: number; t: number; b: number } {
  const [x, y, size] = spot(slot, W, H);
  const k = size * riderScale(W, H);
  const w = (MARS_RIDER_PX * k) / W;
  const bottom = y + ((FIG_H / 2) * k) / H;
  const h = (MARS_RIDER_PX * MARS_RIDER_ASPECT * k) / H;
  return { l: x - w / 2, r: x + w / 2, t: bottom - h, b: bottom + (NAME_H * k) / H };
}

/** a rider stays in the sky over the home — never above the top bar or under the screen */
export const marsSky: AllowedArea = (x, y) => ({ x: clamp(x, 0.1, 0.9), y: clamp(y, 0.2, 0.8) });

const rowOf = (y: number): 0 | 1 | 2 => (y < 0.35 ? 0 : y < 0.58 ? 1 : 2);
/** smaller and higher = farther */
const sizeOf = (y: number) => clamp(0.55 + (y - 0.24) * 0.9, 0.5, 1);

export function marsSkyMotion(): FigureMotion {
  return {
    kind: 'drift',
    max: Math.min(HOME_MAX, MARS_SPOTS.length),
    slotRow: (slot) => spot(slot)[3],
    slotSize: (slot) => spot(slot)[2],
    spawn(slot, n, W, H) {
      const [x, y, size, row] = spot(slot, W, H);
      // they fly in from the nearer side, a little higher than their spot
      const b = makeBody({ cx: x, cy: y, size: size * riderScale(W, H), row, x: W * (x < 0.5 ? -0.2 : 1.2), y: H * (y - 0.06), i: n });
      return Object.assign(b, { slot, land: W > H, moved: false });
    },
    step(b, dt, W, H, pace = 1) {
      if (b.drag) return;
      // the screen turned (or was first measured after the spawn): back to its spot of this orientation, unless moved by hand
      const m = b as typeof b & { slot?: number; land?: boolean; moved?: boolean };
      if (m.slot !== undefined && !m.moved && m.land !== W > H) {
        const [x, y, size, row] = spot(m.slot, W, H);
        Object.assign(m, { cx: x, cy: y, size: size * riderScale(W, H), row, land: W > H });
      }
      b.t += dt * pace;
      const tx = b.cx * W + Math.sin(b.t * 0.33 + b.i * 1.9) * MARS_DRIFT_PX;
      const ty = b.cy * H + Math.sin(b.t * 1.1 + b.i * 2.3) * MARS_BOB_PX;
      const k = Math.min(1, dt * 2.6);
      b.x += (tx - b.x) * k;
      b.y += (ty - b.y) * k;
      b.rot = Math.sin(b.t * 0.8 + b.i) * 1.8;
      b.flip = false;
    },
    drop(b, W, H, allowed = marsSky) {
      (b as typeof b & { moved?: boolean }).moved = true;
      const r = allowed(b.x / W, b.y / H);
      b.cx = r.x;
      b.cy = r.y;
      b.x = r.x * W;
      b.y = r.y * H;
      b.size = sizeOf(r.y) * riderScale(W, H);
      b.row = rowOf(r.y);
    },
  };
}
