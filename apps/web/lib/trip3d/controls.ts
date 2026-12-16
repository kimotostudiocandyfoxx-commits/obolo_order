/**
 * The one control scheme for every planet's trip (client 2026-12-16):
 * - portrait: press-and-hold anywhere → you move forward and steer toward the finger (relative to your figure on screen);
 *   release → you ease to a stop; a quick TAP on an item collects it into Bluena.
 * - landscape: left half = a virtual stick (born where the thumb lands), right half = the collect button
 *   (tapping an item directly still works).
 * Pure helpers only; TripLab wires them to pointer events.
 */

/** a touch that ends this fast and this still is a tap, not a hold */
export const TAP_MS = 220;
export const TAP_PX = 12;
export const isTap = (ms: number, movedPx: number) => ms <= TAP_MS && movedPx <= TAP_PX;
/** a touch becomes a hold (starts moving you) after this long or this much travel */
export const HOLD_MS = 160;

/**
 * Portrait steering: the finger's offset from your figure on screen → (dx, dy) in [−1, 1] (right +, up +).
 * `reach` is how many pixels count as full deflection; a dead zone around the figure keeps a thumb resting on it calm.
 */
export function steerFromFinger(fx: number, fy: number, ax: number, ay: number, reach: number, dead = 0.12): { dx: number; dy: number } {
  const ox = (fx - ax) / reach;
  const oy = (ay - fy) / reach;
  const len = Math.hypot(ox, oy);
  if (len < dead) return { dx: 0, dy: 0 };
  const k = Math.min(1, (len - dead) / (1 - dead)) / len;
  return { dx: ox * k, dy: oy * k };
}

/** Landscape stick: thumb position relative to where it landed, clamped to the stick's radius → [−1, 1] */
export function stickVector(ox: number, oy: number, cx: number, cy: number, radius: number, dead = 0.1): { dx: number; dy: number; knobX: number; knobY: number } {
  let vx = (cx - ox) / radius;
  let vy = (oy - cy) / radius;
  const len = Math.hypot(vx, vy);
  if (len > 1) (vx /= len), (vy /= len);
  const knobX = ox + vx * radius;
  const knobY = oy - vy * radius;
  if (Math.min(len, 1) < dead) return { dx: 0, dy: 0, knobX, knobY };
  return { dx: vx, dy: vy, knobX, knobY };
}

/** landscape split: which half a touch belongs to */
export const landscapeSide = (x: number, width: number): 'stick' | 'button' => (x < width / 2 ? 'stick' : 'button');
