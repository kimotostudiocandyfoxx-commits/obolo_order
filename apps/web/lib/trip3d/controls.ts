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

// ---------------------------------------------------------------------------------------------------------------------------------
// Steering schemes (client 2026-12-17: "pressing beside the player makes them go diagonally forward — I cannot turn sideways")
// ---------------------------------------------------------------------------------------------------------------------------------
/**
 * `legacy`: the old scheme — constant forward speed while held, the finger's side sets a turn rate (a finger beside you = a diagonal).
 * `a` TURN-THEN-GO: the finger's angle from your forward direction (straight up on screen = ahead). Within ~35° you go forward and
 *    steer gently toward it; further round (the side and the back) you PIVOT in place (fast yaw toward the finger, almost no forward
 *    motion) until aligned, then move. The zones blend smoothly, nothing snaps.
 * `b` STICK-LIKE: the heading turns at a rate proportional to the finger's horizontal offset (far to the side = fast turn), the
 *    forward speed is set by how far above / below you the finger is (below = hover and turn back).
 * `c` (default, R107) GENTLE: a finger anywhere ahead (a diagonal included) just takes you that way along a soft curve (like the old
 *    constant-forward scheme, no spinning). Only a finger well to the side or behind (beyond ~75 deg) pivots you in place, slowly
 *    (0.5 rad/s rising to 1.0 behind you); the engine ramps the yaw rate in and limits angular acceleration.
 * `slow` = `c` at about two thirds of the turn rates.
 */
export type CtlScheme = 'legacy' | 'a' | 'b' | 'c' | 'slow';
/** the gentle schemes (c = default, slow = the same at ~0.65 speed) share one steering law and the engine's angular-acceleration limits */
export const isGentle = (s: CtlScheme | undefined) => s === 'c' || s === 'slow';
export type SteerCmd = {
  /** turn rate, rad/s, right +. */
  turnRight: number;
  /** forward speed factor 0..1 */
  go: number;
  /** climb 0..1 (the finger well above you) */
  climb: number;
  /** 0..1 how much it is a pivot in place (for the camera / cursor) */
  pivot: number;
  /** remembered side for a finger exactly behind you (so it does not flip between left and right) */
  sign: number;
};

const sstep = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const clampN = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/**
 * The steering command for a finger at (fx, up) — its offset from your figure on screen, in units of the reach (right +, up +).
 * `tm` is the planet's normal turn rate (rad/s; calm mode already scaled). Pure and deterministic.
 */
export function steerCommand(scheme: Exclude<CtlScheme, 'legacy'>, fx: number, up: number, tm: number, prevSign = 1): SteerCmd {
  const r = Math.hypot(fx, up);
  if (r < 0.14) return { turnRight: 0, go: 0, climb: 0, pivot: 0, sign: prevSign };
  if (scheme === 'c' || scheme === 'slow') {
    const k = scheme === 'slow' ? 0.65 : 1;
    const phi = Math.atan2(fx, up);
    const aphi = Math.abs(phi);
    const sign = aphi > 2.9 ? prevSign : phi >= 0 ? 1 : -1;
    const w = sstep(1.3, 1.75, aphi); // 0 up to ~75 deg, 1 from ~100 deg: the pivot only takes over beside / behind you
    const fwdRate = tm * 0.9 * k * Math.sin(clampN(phi, -1.45, 1.45)) * (1 - w);
    const pivotRate = sign * k * (0.62 + 0.4 * sstep(1.5, 2.9, aphi)) * w;
    const go = (1 - sstep(1.15, 1.95, aphi)) * (0.4 + 0.6 * sstep(0.14, 0.5, r));
    return { turnRight: fwdRate + pivotRate, go, climb: up > 0.55 && aphi < 0.75 ? clampN((up - 0.55) / 0.45, 0, 1) : 0, pivot: w, sign };
  }
  if (scheme === 'b') {
    const ax = Math.abs(fx);
    const sign = fx === 0 ? prevSign : Math.sign(fx);
    const back = sstep(0, -0.5, up); // 0..1 below you
    const rate = sign * tm * 2.6 * Math.pow(clampN((ax - 0.08) / 0.92, 0, 1.2), 1.15) * (1 + 0.3 * back);
    const go = sstep(-0.55, 0.35, up);
    return { turnRight: rate, go, climb: up > 0.6 ? clampN((up - 0.6) / 0.4, 0, 1) : 0, pivot: back, sign };
  }
  // a / c: the angle from straight ahead (0 = up on screen, ±π = behind)
  const phi = Math.atan2(fx, up);
  const aphi = Math.abs(phi);
  const sign = aphi > 2.9 ? prevSign : phi >= 0 ? 1 : -1;
  const w = sstep(0.5, 0.95, aphi); // 0 in the forward zone (≲30°), 1 in the pivot zone (≳54°)
  const fwdRate = tm * 1.25 * clampN(phi / 0.61, -1, 1);
  const pivotRate = clampN(3.6 * (aphi > 2.9 ? sign * aphi : phi), -tm * 2.4, tm * 2.4);
  const go = (1 - sstep(0.62, 1.15, aphi)) * (0.35 + 0.65 * sstep(0.14, 0.5, r));
  return { turnRight: (1 - w) * fwdRate + w * pivotRate, go, climb: up > 0.55 && aphi < 0.75 ? clampN((up - 0.55) / 0.45, 0, 1) : 0, pivot: w, sign };
}
