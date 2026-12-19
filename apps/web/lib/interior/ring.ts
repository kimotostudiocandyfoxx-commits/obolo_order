/**
 * The carousel's pose math (pure; mirrored by the frame vertex shader in components/interior/roomScene.ts, tested in model.test.ts).
 * A floor shows its n works in one of two layouts, so it never looks cluttered and frames keep one readable size:
 *   'ring'   (n <= RING_MAX): the closed carousel ring round the lantern; S = max(n, 6) places (a small floor is a partial arc)
 *   'window' (n > RING_MAX):  a cover-flow window: only the ~7 works round the front are shown on the arc (the rest hidden), wrapping
 *                             round the n works; a scrubber jumps anywhere
 * The ring turns by `rot` (in works). Work k sits d = wrap(k - rot) places from the front; the front frame is ~15 % bigger, the ones
 * toward the back smaller and softly faded.
 */
export const RING_MAX = 12;
export const RING_MIN_PLACES = 6;
/** the window shows the works with |d| <= WIN (+ the fading edge) */
export const WIN = 3;
/** the window's arc step (rad per work) */
export const WIN_STEP = (Math.PI * 2) / 10;
export const RING_R = 2.05;
export const FLOOR_H = 3.1;

export type Layout = { n: number; mode: 'ring' | 'window'; S: number; step: number; win: number };
export function layoutFor(n: number): Layout {
  if (n <= RING_MAX) {
    const S = Math.max(n, RING_MIN_PLACES);
    return { n, mode: 'ring', S, step: (Math.PI * 2) / S, win: 99 };
  }
  return { n, mode: 'window', S: n, step: WIN_STEP, win: WIN };
}

export const wrap = (v: number, n: number) => ((v % n) + n) % n;
/** the shortest signed difference a - b on a loop of n */
export const ringDelta = (a: number, b: number, n: number) => {
  let d = wrap(a - b, n);
  if (d > n / 2) d -= n;
  return d;
};
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export type SlotPose = { d: number; x: number; z: number; theta: number; scale: number; fade: number; yaw: number; show: number };
export function slotPose(k: number, rot: number, L: Layout): SlotPose {
  const d = ringDelta(k, rot, L.S);
  const theta = d * L.step;
  const c = Math.cos(theta);
  const front = smooth(0.8, 1, c);
  const show = L.mode === 'window' ? smooth(L.win + 0.75, L.win - 0.25, Math.abs(d)) : 1;
  const scale = (1 + 0.15 * front) * (0.8 + 0.2 * (c * 0.5 + 0.5)) * (0.55 + 0.45 * show);
  return { d, x: Math.sin(theta) * RING_R, z: Math.cos(theta) * RING_R, theta, scale, fade: Math.min(1, (1 - c) * 0.3 + (1 - show) * 0.6), yaw: theta * 0.55, show };
}

export const frontIndex = (rot: number, L: Layout) => wrap(Math.round(rot), L.S);

/** the works to draw for a rotation: all of a ring; the window's front +- (WIN + 1) */
export function visibleIndices(rot: number, L: Layout): number[] {
  if (L.mode === 'ring') return Array.from({ length: L.n }, (_, i) => i);
  const c = Math.round(rot), out: number[] = [];
  for (let j = -(WIN + 1); j <= WIN + 1; j++) {
    const k = wrap(c + j, L.n);
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

/**
 * where the ring rests after a drag: the nearest work after a short throw (velocity in works/s), never an empty place of a partial
 * ring. Returns an unwrapped target close to `rot` (the turn eases the short way).
 */
export function snapRot(rot: number, vel: number, L: Layout): number {
  if (L.n <= 0) return Math.round(rot) + 0;
  const want = Math.round(rot + Math.max(-3, Math.min(3, vel * 0.22)));
  let s = wrap(want, L.S);
  if (s >= L.n) s = wrap(want - (L.n - 1), L.S) <= wrap(-want, L.S) ? L.n - 1 : 0;
  return Math.round(rot + ringDelta(s, rot, L.S)) + 0;
}
/** an unwrapped target for work k (the short way round) */
export const turnTarget = (rot: number, k: number, L: Layout) => Math.round(rot + ringDelta(k, rot, L.S)) + 0;
/** the scrubber: a position 0..1 along the bar -> the work index */
export const scrubIndex = (t: number, n: number) => Math.max(0, Math.min(n - 1, Math.round(Math.max(0, Math.min(1, t)) * (n - 1))));

/** the floor after a vertical drag, page snap; dy < 0 = the next floor up (the room passes -dy: there a finger moving DOWN goes up) */
export function snapFloor(cur: number, dyPx: number, velPx: number, floors: number): number {
  const flick = Math.abs(velPx) > 0.5;
  let f = cur;
  if (dyPx < -70 || (flick && velPx < 0 && dyPx < -16)) f = cur + 1;
  else if (dyPx > 70 || (flick && velPx > 0 && dyPx > 16)) f = cur - 1;
  return Math.max(0, Math.min(floors - 1, f));
}
/** pushing up past the lowest floor farther than this leaves the room by the door */
export const EXIT_PULL_PX = 120;

/** the flyers' sweep round the far side of the room (radians either side of straight behind the column) */
export const FLY_ARC = 1.3;
/**
 * where a room flyer (a small winged fresh post) is on the floor plane, for its wander phase a and radius r: always BEHIND the ring
 * (owner 12/19: a small flyer in front of the larger ring frames read as "far but drawn on top"), never inside it.
 */
export function flyerXZ(a: number, r: number): [number, number] {
  const rr = Math.min(4.4, Math.max(RING_R + 0.7, r));
  const th = Math.PI + FLY_ARC * Math.sin(a);
  return [Math.sin(th) * rr, Math.cos(th) * rr * 0.85];
}
