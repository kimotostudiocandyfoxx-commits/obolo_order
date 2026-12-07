/**
 * Tilt steering, shared by the Saturn record race and any later show that flies or drives (client 2026-12-07:
 * 「傾けると逆に曲がる」, then on an iPad 「ずっと左に寄ってしまう」).
 *
 * Why the earlier versions failed: they read the Euler angle gamma (portrait) or beta (landscape) straight. Euler angles
 * lock up near an upright hold — an iPad held up in front of you is close to beta 90°, where a small turn of the screen
 * shows up as gamma jumping towards ±90° (and flipping sign once the top leans past vertical). So the same hand move read
 * as a huge, wrong-signed tilt, and the neutral taken from the first readings was off too: the kart pinned to one side.
 *
 * What this does instead: it turns (beta, gamma) into the gravity vector in the device's frame — that has no lock-up —
 * and takes gravity's share along the SCREEN's x axis (whichever way the device is held). That share is "how far the
 * screen's right edge is down", the same for a phone held flat, held upright like a wheel, or sideways.
 *
 * W3C DeviceOrientation: the device frame is x right, y up (towards the top edge), z out of the screen; R = Rz(α)Rx(β)Ry(γ)
 * maps device to earth, so gravity (earth −z) in the device frame is G = [cosβ·sinγ, −sinβ, −cosβ·cosγ]. A positive gamma
 * means the right edge is DOWN (gravity leans to +x).
 */

/** the screen's x axis (screen right) in the device frame, by the screen's rotation angle */
function screenRightInDevice(angle: number): [number, number] {
  const a = normAngle(angle);
  if (a === 0) return [1, 0]; // portrait
  if (a === 90) return [0, -1]; // landscape, top to the left: the screen's right is the device's bottom
  if (a === 180) return [-1, 0]; // upside down
  return [0, 1]; // 270: landscape, top to the right
}

/** the screen angle rounded to 0 / 90 / 180 / 270 (iOS window.orientation says −90 for 270) */
export function normAngle(angle: number): number {
  return (((Math.round(angle / 90) * 90) % 360) + 360) % 360;
}

const RAD = Math.PI / 180;

/**
 * Degrees the screen's right edge is tipped down (negative = left edge down), from gravity — never jumps near an upright
 * hold. −90 … 90.
 */
export function screenTilt(beta: number, gamma: number, angle: number): number {
  const cb = Math.cos(beta * RAD);
  const gx = cb * Math.sin(gamma * RAD);
  const gy = -Math.sin(beta * RAD);
  const [sx, sy] = screenRightInDevice(angle);
  const lateral = Math.max(-1, Math.min(1, gx * sx + gy * sy));
  return Math.asin(lateral) / RAD;
}

/**
 * Degrees the screen's TOP edge is tipped down (negative = tipped back towards you), from gravity — the second axis for
 * shows that fly up and down too (client 2026-12-07, Jupiter ショータイム A). The screen's up axis is its right axis turned
 * a quarter (device frame): (x, y) → (−y, x). Same rule as the roll: the side that goes down is where you go.
 */
export function screenPitch(beta: number, gamma: number, angle: number): number {
  const cb = Math.cos(beta * RAD);
  const gx = cb * Math.sin(gamma * RAD);
  const gy = -Math.sin(beta * RAD);
  const [sx, sy] = screenRightInDevice(angle);
  const along = gx * -sy + gy * sx;
  // atan2 against the screen-normal component: smooth through an upright hold and past it (asin folds back there)
  const gz = -cb * Math.cos(gamma * RAD);
  return Math.atan2(along, -gz) / RAD;
}

/** degrees for a full turn, and the dead zone (a share of a full turn) */
export const TILT_FULL = 20;
export const TILT_DEAD = 0.08;

/** −1 … 1 from degrees off neutral: a dead zone, then a gentle curve (small moves fine, full turn at TILT_FULL) */
export function tiltCurve(deg: number): number {
  const v = deg / TILT_FULL;
  const m = Math.abs(v);
  if (m < TILT_DEAD) return 0;
  const s = Math.min(1, (m - TILT_DEAD) / (1 - TILT_DEAD));
  return Math.sign(v) * Math.pow(s, 1.25);
}

/** how long real readings are averaged for the neutral hold, after the start / a rotation / 「まっすぐにする」 */
export const CALIBRATE_S = 0.4;
/** the neutral slowly follows the long-run hold (a high-pass), so a constant offset can never steer for ever */
export const NEUTRAL_TAU_S = 6;
/** the output's smoothing */
const SMOOTH_TAU_S = 0.08;

/**
 * The tilt steering state: feed it every deviceorientation reading (with its time in seconds) and read `value`
 * (−1 … 1, right positive). Pure, so it can be tested with simulated readings.
 */
export class TiltSteer {
  value = 0;
  /** the last raw degrees off neutral (for the on-screen indicator) */
  offset = 0;
  invert = false;
  private neutral: number | null = null;
  private samples: { t: number; v: number }[] = [];
  private angle = NaN;
  private lastT = NaN;

  /** 'roll' (default): left/right from the screen's right edge; 'pitch': up/down from its top edge (up positive) */
  constructor(private axis: 'roll' | 'pitch' = 'roll') {}

  /** start over: the next CALIBRATE_S of readings set the neutral hold */
  recalibrate(): void {
    this.neutral = null;
    this.samples = [];
    this.value = 0;
    this.offset = 0;
  }

  get calibrated(): boolean {
    return this.neutral != null;
  }

  feed(t: number, beta: number | null | undefined, gamma: number | null | undefined, angle: number): number {
    if (beta == null || gamma == null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return this.value;
    const a = normAngle(angle);
    if (a !== this.angle) {
      this.angle = a;
      this.recalibrate();
    }
    const deg = this.axis === 'pitch' ? screenPitch(beta, gamma, a) : screenTilt(beta, gamma, a);
    const dt = Number.isFinite(this.lastT) ? Math.max(0, Math.min(0.25, t - this.lastT)) : 0;
    this.lastT = t;
    if (this.neutral == null) {
      this.samples.push({ t, v: deg });
      if (t - this.samples[0].t < CALIBRATE_S) return this.value;
      this.neutral = this.samples.reduce((p, q) => p + q.v, 0) / this.samples.length;
      this.samples = [];
    }
    const off = deg - this.neutral;
    // the neutral drifts towards the hold: slower while the player is turning hard, so a held turn is not undone
    const rate = Math.abs(off) > TILT_FULL * 0.5 ? 0.3 : 1;
    this.neutral += off * Math.min(1, (dt / NEUTRAL_TAU_S) * rate);
    this.offset = off;
    const target = tiltCurve(off) * (this.invert ? -1 : 1);
    this.value += (target - this.value) * (dt > 0 ? 1 - Math.exp(-dt / SMOOTH_TAU_S) : 1);
    return this.value;
  }
}

/** the screen's rotation right now: screen.orientation, then iOS's window.orientation, then the window's shape */
export function screenAngleNow(): number {
  if (typeof window === 'undefined') return 0;
  const a = typeof screen !== 'undefined' ? screen.orientation?.angle : undefined;
  if (typeof a === 'number') return a;
  const w = (window as unknown as { orientation?: number }).orientation;
  if (typeof w === 'number') return w;
  return window.innerWidth > window.innerHeight ? 90 : 0;
}
