import { HOME_MAX, clamp, type AllowedArea } from './layout';
import { harbourScale } from './mercury';
import { makeBody, type FigureMotion } from './motion';

/**
 * Client 2026-12-06 (火星を GPT で): eight riders float in the open sky of the new home (design/cast/mars4 home: a low,
 * wide, cinematic angle over the red-violet crystal city, the upper two thirds open sky). Each rider is a person standing
 * on a thin glowing disc (a 2:3 picture, the disc at its bottom). Three rows for depth: three high (far), three at mid
 * height, two big and low (near, in front of the city). Client 2026-12-06: the riders are detailed — shown BIG (the near
 * ones about half the phone's width), with a strong depth step (far 0.78 · mid 1.06 · near 1.45); a nearer rider may
 * overlap a farther one's disc, but never its face or its name, and the nearer is always drawn in front. Each hovers
 * on its spot — a slow bob, a little sideways drift and tilt, every one on its own clock — and they fly in from the
 * nearer side.
 *
 * [x, y, size, row]: the rider's centre (fractions of the screen), its size (× MARS_RIDER_PX), its row (depth)
 */
export type MarsSpot = readonly [x: number, y: number, size: number, row: 0 | 1 | 2];
export const MARS_SPOTS: readonly MarsSpot[] = [
  [0.18, 0.22, 0.78, 0],
  [0.5, 0.205, 0.78, 0],
  [0.82, 0.22, 0.78, 0],
  [0.17, 0.447, 1.06, 1],
  [0.5, 0.44, 1.06, 1],
  [0.83, 0.447, 1.06, 1],
  [0.27, 0.757, 1.45, 2],
  [0.73, 0.757, 1.45, 2],
];
/** a rider's width at size 1 (px on a 390×844 phone); its picture is 2:3 */
export const MARS_RIDER_PX = 120;
export const MARS_RIDER_ASPECT = 1.5;
/** how far a rider bobs (px) and drifts (px) */
export const MARS_BOB_PX = 7;
export const MARS_DRIFT_PX = 8;

/** in landscape the sky is wide and low: three columns of a far one over a mid one (left, middle, right), the two near ones between them */
// client 2026-12-06 (every phone shape): the far row a little lower and smaller, its faces clear of the 火星 logo and the
// マイシアター pill (both grow with the screen now), the middle row a little lower so it still never covers their names
export const MARS_SPOTS_LAND: readonly MarsSpot[] = [
  [0.15, 0.335, 0.72, 0],
  [0.5, 0.315, 0.72, 0],
  [0.85, 0.335, 0.72, 0],
  [0.15, 0.735, 1.1, 1],
  [0.5, 0.72, 1.1, 1],
  [0.85, 0.735, 1.1, 1],
  [0.31, 0.69, 1.5, 2],
  [0.69, 0.69, 1.5, 2],
];
/** a rider's scale on this screen: a phone's (harbourScale) in portrait; in landscape by the height (a phone turned: ≈ 0.8) */
export const riderScale = (W: number, H: number): number => (W > H ? clamp(Math.min(H / 480, W / 1000), 0.6, 1.9) : harbourScale(W, H));

const spot = (slot: number, W = 390, H = 844) => {
  const all = W > H ? MARS_SPOTS_LAND : MARS_SPOTS;
  return all[((slot % all.length) + all.length) % all.length];
};

/** the home's figure box (px, PlanetTemplate .fig): the rider's disc stands on its bottom, its name under it */
const FIG_H = 120;
const NAME_H = 20;
/** the painted rider fills about this much of its picture's width (clear air at the sides) */
const RIDER_FILL = 0.82;

/**
 * a rider at a spot (fractions of the screen): the rider (`l r t b`), its face (the top 40%, the middle 60% across) and
 * its name under it — for the test that no nearer rider ever covers a farther one's face or name
 */
export function marsSpotBox(slot: number, W: number, H: number) {
  const [x, y, size, row] = spot(slot, W, H);
  const k = size * riderScale(W, H);
  const w = (MARS_RIDER_PX * RIDER_FILL * k) / W;
  const bottom = y + ((FIG_H / 2) * k) / H;
  const h = (MARS_RIDER_PX * MARS_RIDER_ASPECT * k) / H;
  const l = x - w / 2;
  const t = bottom - h;
  return { l, r: x + w / 2, t, b: bottom, row, face: { l: l + w * 0.2, r: l + w * 0.8, t, b: t + h * 0.4 }, name: { l, r: x + w / 2, t: bottom, b: bottom + (NAME_H * k) / H } };
}

/** a rider stays in the sky over the home — never above the top bar or under the screen */
export const marsSky: AllowedArea = (x, y) => ({ x: clamp(x, 0.1, 0.9), y: clamp(y, 0.2, 0.8) });

const rowOf = (y: number): 0 | 1 | 2 => (y < 0.33 ? 0 : y < 0.6 ? 1 : 2);
/** smaller and higher = farther (the rows' sizes: 0.78 high up, 1.06 in the middle, 1.45 low and near) */
const sizeOf = (y: number) => clamp(0.78 + (y - 0.22) * 1.25, 0.7, 1.5);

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
      // client 2026-12-06 (every phone shape): also when the screen's size changes its scale (first measured on an iPad)
      if (m.slot !== undefined && !m.moved && (m.land !== W > H || Math.abs(spot(m.slot, W, H)[2] * riderScale(W, H) - b.size) > 0.001)) {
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
