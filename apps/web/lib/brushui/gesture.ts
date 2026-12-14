/**
 * The brush UI kit's one way to read a finger (client 2026-12-14: 火星の旅「スワイプに対応していない、タップの反応が悪い」 —
 * the same for every planet from now on). Pointer events only (mouse, pen and touch alike), read as:
 *  - tap: lifted soon and near where it went down
 *  - swipe: a quick flick or a long enough drag, along its main axis (left / right / up / down)
 *  - hold: kept down, still, long enough
 * The pure part (classify) is tested; useInkGesture wires it to an element with `touch-action` set so the browser does not
 * scroll, zoom or wait 300 ms for a double tap. The press is answered at once (onPress on pointerdown): the screen moves
 * under the finger before the finger lifts — the feel of a game, not of a web page.
 */
export type SwipeDir = 'left' | 'right' | 'up' | 'down';
export type Gesture = { kind: 'tap'; x: number; y: number } | { kind: 'swipe'; dir: SwipeDir; dx: number; dy: number; speed: number } | { kind: 'hold'; x: number; y: number } | { kind: 'none' };

export interface GestureRules {
  /** a tap moves less than this (px) */
  tapSlop: number;
  /** …and lifts within this (ms) */
  tapMs: number;
  /** a swipe travels at least this along its axis (px) … */
  swipeMin: number;
  /** … or at least swipeFlickMin at this speed (px/ms) */
  flickSpeed: number;
  swipeFlickMin: number;
  /** the main axis must be this many times the other (a diagonal scribble is no swipe) */
  axisRatio: number;
  /** a hold: still (within tapSlop) this long (ms) */
  holdMs: number;
}

/**
 * Tuned on phones (Apple's own feel): 10 px of slop, a swipe from 48 px or a 22 px flick at 0.35 px/ms — a small thumb flick
 * on an iPhone SE counts, a slow wobble while tapping does not.
 */
export const GESTURE_RULES: GestureRules = { tapSlop: 10, tapMs: 450, swipeMin: 48, flickSpeed: 0.35, swipeFlickMin: 22, axisRatio: 1.3, holdMs: 520 };

export interface Track {
  x0: number;
  y0: number;
  t0: number;
  x: number;
  y: number;
  t: number;
  /** a recent point (≈ 80 ms back), for the lift speed */
  xr: number;
  yr: number;
  tr: number;
}

export function startTrack(x: number, y: number, t: number): Track {
  return { x0: x, y0: y, t0: t, x, y, t, xr: x, yr: y, tr: t };
}

/** a move: the recent point trails ≈ 80 ms behind, so the lift speed is the flick's, not the whole drag's average */
export function moveTrack(k: Track, x: number, y: number, t: number): Track {
  const keep = t - k.tr > 80;
  return { ...k, x, y, t, xr: keep ? k.x : k.xr, yr: keep ? k.y : k.yr, tr: keep ? k.t : k.tr };
}

/** what the finger did, once lifted */
export function classify(k: Track, rules: GestureRules = GESTURE_RULES): Gesture {
  const dx = k.x - k.x0;
  const dy = k.y - k.y0;
  const dist = Math.hypot(dx, dy);
  const ms = k.t - k.t0;
  if (dist < rules.tapSlop) return ms <= rules.tapMs ? { kind: 'tap', x: k.x, y: k.y } : ms >= rules.holdMs ? { kind: 'hold', x: k.x, y: k.y } : { kind: 'none' };
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const horizontal = ax >= ay;
  const main = horizontal ? ax : ay;
  const other = horizontal ? ay : ax;
  if (main < other * rules.axisRatio) return { kind: 'none' };
  const rdt = Math.max(1, k.t - k.tr);
  const speed = Math.hypot(k.x - k.xr, k.y - k.yr) / rdt;
  const swiped = main >= rules.swipeMin || (main >= rules.swipeFlickMin && speed >= rules.flickSpeed);
  if (!swiped) return { kind: 'none' };
  const dir: SwipeDir = horizontal ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
  return { kind: 'swipe', dir, dx, dy, speed: Math.round(speed * 1000) / 1000 };
}

/**
 * While the finger is still down: is this already a swipe along an axis (so the screen can follow it live, e.g. a lane
 * pan)? Returns the axis once the drag is past the slop and clearly along one axis; null before.
 */
export function liveAxis(k: Track, rules: GestureRules = GESTURE_RULES): 'x' | 'y' | null {
  const ax = Math.abs(k.x - k.x0);
  const ay = Math.abs(k.y - k.y0);
  if (Math.max(ax, ay) < rules.tapSlop) return null;
  if (ax >= ay * rules.axisRatio) return 'x';
  if (ay >= ax * rules.axisRatio) return 'y';
  return null;
}

/** the CSS touch-action for what an area listens to: the browser keeps only the gestures the area does not use */
export function touchActionFor(o: { swipeX?: boolean; swipeY?: boolean }): string {
  if (o.swipeX && o.swipeY) return 'none';
  if (o.swipeX) return 'pan-y pinch-zoom';
  if (o.swipeY) return 'pan-x pinch-zoom';
  return 'manipulation';
}
