import { HOME_MAX, clamp, type AllowedArea } from './layout';
import { harbourScale } from './mercury';
import { setsOn } from './setMode';
import { liftForBati, TOP_BAR_PX, uiScale } from './viewport';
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
// client 2026-12-08 (ホームの設計): the UFO and your ticket booth stand in the two top corners and the theater seats low on
// the left — two far riders between the corners, the middle three, one near rider right of the seats
export const MARS_SPOTS: readonly MarsSpot[] = [
  [0.4, 0.215, 0.78, 0],
  [0.6, 0.215, 0.78, 0],
  [0.17, 0.447, 1.06, 1],
  [0.5, 0.44, 1.06, 1],
  [0.83, 0.447, 1.06, 1],
  [0.62, 0.757, 1.45, 2],
];
/** client 2026-12-08 (ホームの設計): the repainted stage set — the UFO's pad top left, the ticket booth top right, the theatre
 * seat low on the left: the riders keep to the middle and the right (the same six places) */
export const MARS_SPOTS_SET: readonly MarsSpot[] = [
  [0.4, 0.215, 0.74, 0],
  [0.6, 0.215, 0.74, 0],
  [0.5, 0.52, 0.95, 1],
  [0.83, 0.68, 0.95, 1],
  [0.47, 0.75, 0.9, 1],
  [0.74, 0.93, 1.25, 2],
];
export const MARS_SPOTS_LAND_SET: readonly MarsSpot[] = [
  [0.49, 0.33, 0.7, 0],
  [0.6, 0.31, 0.7, 0],
  [0.62, 0.62, 0.9, 1],
  [0.86, 0.8, 0.9, 1],
  [0.47, 0.8, 1.25, 2],
  [0.7, 0.86, 1.25, 2],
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
  [0.26, 0.335, 0.72, 0],
  [0.5, 0.315, 0.72, 0],
  [0.74, 0.335, 0.72, 0],
  [0.255, 0.735, 1.1, 1],
  [0.38, 0.69, 1.5, 2],
  [0.62, 0.69, 1.5, 2],
];
/** a rider's scale on this screen: a phone's (harbourScale) in portrait; in landscape by the height (a phone turned: ≈ 0.8) */
export const riderScale = (W: number, H: number): number => (W > H ? clamp(Math.min(H / 480, W / 1000), 0.6, 1.9) : harbourScale(W, H));

const spot = (slot: number, W = 390, H = 844): MarsSpot => {
  const all = setsOn() ? (W > H ? MARS_SPOTS_LAND_SET : MARS_SPOTS_SET) : W > H ? MARS_SPOTS_LAND : MARS_SPOTS;
  const s = all[((slot % all.length) + all.length) % all.length];
  const { lift, near, nearSize, squeeze } = marsFit(all, W, H);
  const up = lift + (s[3] === 2 ? near : 0);
  return up || squeeze !== 1 || nearSize !== 1 ? [squeezeX(s[0], squeeze), s[1] - up / H, s[3] === 2 ? s[2] * nearSize : s[2], s[3]] : s;
};

/**
 * client 2026-12-07: the riders kept clear of the {bati} button's corner (viewport.ts batiBox) — all of them moved up
 * together (never a far face under the top bar); a small phone has no more room above, so the near row (in front, may
 * overlap the farther riders' discs) moves up the rest; only then the right part drawn in toward the middle
 */
const SQUEEZE_FROM = 0.4;
const squeezeX = (x: number, q: number) => (x <= SQUEEZE_FROM ? x : SQUEEZE_FROM + (x - SQUEEZE_FROM) * q);
type MarsFit = { lift: number; near: number; nearSize: number; squeeze: number };
const fitCache = new Map<string, MarsFit>();
function marsFit(all: readonly MarsSpot[], W: number, H: number): MarsFit {
  const key = `${W}x${H}${setsOn() ? 's' : ''}`;
  const hit = fitCache.get(key);
  if (hit) return hit;
  const boxOf = ([x0, y, size, row]: MarsSpot, lift: number, q: number, near = 0, nearSize = 1) => {
    const k = size * (row === 2 ? nearSize : 1) * riderScale(W, H);
    const cx = squeezeX(x0, q) * W;
    const half = (MARS_RIDER_PX * RIDER_FILL * k) / 2;
    const bottom = y * H - lift - (row === 2 ? near : 0) + (FIG_H / 2) * k;
    const top = bottom - MARS_RIDER_PX * MARS_RIDER_ASPECT * k;
    return { cx, half, l: cx - half - MARS_DRIFT_PX, r: cx + half + MARS_DRIFT_PX, bottom: bottom + NAME_H * k + MARS_BOB_PX, top };
  };
  // the top bar is the 火星 logo (left) and the pill (right); the top middle is open sky (matrix.test.ts)
  const ui = uiScale(W, H);
  const roomOf = (b: ReturnType<typeof boxOf>) => {
    const faceL = b.cx - b.half * 0.6;
    const faceR = b.cx + b.half * 0.6;
    return faceL < 150 * ui || faceR > W - 170 * ui ? b.top - MARS_BOB_PX - TOP_BAR_PX * 0.8 * ui : b.top - MARS_BOB_PX - 0.08 * H;
  };
  let need = 0;
  let room = Infinity;
  for (const s of all) {
    const b = boxOf(s, 0, 1);
    need = Math.max(need, liftForBati(b.l, b.r, b.bottom, W, H));
    room = Math.min(room, roomOf(b));
  }
  const lift = Math.max(0, Math.min(need, Math.floor(room)));
  // the near pair (in front: it may overlap a farther rider's disc) moves up the rest — never over a middle rider's
  // name; a small phone: the pair a little smaller too (still clearly bigger than the middle row)
  const nearFor = (ns: number) => {
    let up = 0;
    for (const s of all) if (s[3] === 2) { const b = boxOf(s, lift, 1, 0, ns); up = Math.max(up, liftForBati(b.l, b.r, b.bottom, W, H)); }
    for (const n of all)
      for (const m of all) {
        if (n[3] !== 2 || m[3] !== 1) continue;
        const a = boxOf(n, lift, 1, 0, ns);
        const b = boxOf(m, lift, 1);
        if (a.r - MARS_DRIFT_PX <= b.l + MARS_DRIFT_PX || b.r - MARS_DRIFT_PX <= a.l + MARS_DRIFT_PX) continue;
        up = Math.min(up, Math.max(0, Math.floor(a.top - b.bottom - 2)));
      }
    return up;
  };
  const clear = (q: number, up: number, ns: number) => all.every((s) => { const b = boxOf(s, lift, q, up, ns); return liftForBati(b.l, b.r, b.bottom, W, H) === 0; });
  let nearSize = 1;
  let near = nearFor(1);
  while (!clear(1, near, nearSize) && nearSize > 0.8) {
    nearSize -= 0.01;
    near = nearFor(nearSize);
  }
  let squeeze = 1;
  for (let i = 0; i < 80 && squeeze > 0.6 && !clear(squeeze, near, nearSize); i++) squeeze -= 0.005;
  const fit = { lift, near, nearSize, squeeze };
  if (fitCache.size > 64) fitCache.clear();
  fitCache.set(key, fit);
  return fit;
}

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
