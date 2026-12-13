/**
 * client 2026-12-10 (round 2: 「ところどころ動きと動きが途切れてたり」) — the one camera of the speaker push.
 *
 * The push used to be CSS: each render set a new transform target with its own transition curve, and keyframes on an
 * inner layer added the arc, the blur and the drift. Moves broke where those met: a retarget restarted a curve from
 * zero speed, an arc keyframe began 8% to the side, the inner layer's origin jumped to the next speaker's face while
 * it was still scaled, and keyframes restarted on re-renders. Now one spring owns the frame. It always moves from
 * where the picture is now, keeps its speed when the target changes mid-move, and only a deliberate cut (a cutaway)
 * jumps, with a short blur so it reads as a cut. Pure (tests: camRig.test.ts); TalkScene drives it once per frame.
 *
 * The frame is `translate(x, y) scale(s)` about the stage's top-left corner (transform-origin 0 0), so a change of
 * speaker never moves an origin under a scaled picture.
 */

export interface Cam {
  x: number;
  y: number;
  s: number;
}
export interface CamState extends Cam {
  vx: number;
  vy: number;
  /** scale speed (per second) */
  vs: number;
  /** where the spring is pulled now: it follows the target through a short lag, so a move eases in (no kick on the
   * first frame — a bare spring pulls hardest at the very start) */
  aim?: Cam;
}
/** how a move feels: roughly how long it takes to settle, and how much it overshoots (0 = none, 0.4 = a lively bounce) */
export interface CamMotion {
  ms: number;
  bounce: number;
}

export const REST: Cam = { x: 0, y: 0, s: 1 };
export const restCam = (): CamState => ({ x: 0, y: 0, s: 1, vx: 0, vy: 0, vs: 0, aim: { ...REST } });
export const snapCam = (c: Cam): CamState => ({ x: c.x, y: c.y, s: c.s, vx: 0, vy: 0, vs: 0, aim: { x: c.x, y: c.y, s: c.s } });

/** the spring for a motion: angular frequency (rad/s) and damping ratio */
export function springOf(m: CamMotion): { w: number; z: number } {
  const z = Math.max(0.3, Math.min(1, 1 - m.bounce));
  const sec = Math.max(0.06, m.ms / 1000);
  // settle (to ~2%): critical ≈ 5.8/ω, underdamped ≈ 4/(ζω)
  const w = (z >= 0.999 ? 5.8 : 4 / z) / sec;
  return { w, z };
}

/**
 * one step of the camera toward `to`, from where it is and with the speed it has (semi-implicit Euler in ≤4 ms
 * substeps: stable for any frame time). A target that changes mid-move keeps the speed — no stop, no restart.
 */
export function stepCam(c: CamState, to: Cam, dtMs: number, m: CamMotion): CamState {
  const { w, z } = springOf(m);
  const k = w * w;
  const d = 2 * z * w;
  // the aim's lag: a tenth of the move's time (a whip still snaps; a calm push leans in)
  const tau = Math.max(0.012, (m.ms / 1000) * 0.1);
  let { x, y, s, vx, vy, vs } = c;
  const a = c.aim ? { ...c.aim } : { x, y, s };
  let left = Math.max(0, Math.min(100, dtMs)) / 1000;
  while (left > 1e-6) {
    const h = Math.min(0.004, left);
    left -= h;
    const f = 1 - Math.exp(-h / tau);
    a.x += (to.x - a.x) * f;
    a.y += (to.y - a.y) * f;
    a.s += (to.s - a.s) * f;
    vx += (k * (a.x - x) - d * vx) * h;
    vy += (k * (a.y - y) - d * vy) * h;
    vs += (k * (a.s - s) - d * vs) * h;
    x += vx * h;
    y += vy * h;
    s += vs * h;
  }
  return { x, y, s, vx, vy, vs, aim: a };
}

/** close enough to stop moving (half a pixel, a thousandth of scale, and slow) */
export function settled(c: CamState, to: Cam): boolean {
  return Math.abs(c.x - to.x) < 0.5 && Math.abs(c.y - to.y) < 0.5 && Math.abs(c.s - to.s) < 0.001 && Math.hypot(c.vx, c.vy) < 4 && Math.abs(c.vs) < 0.01;
}

/** how fast the picture is moving (px/s): the fastest corner of the stage box (pan plus the zoom's sweep) */
export function camSpeed(c: CamState, box: { w: number; h: number }): number {
  let v = 0;
  for (const [x, y] of [[0, 0], [box.w, 0], [0, box.h], [box.w, box.h]]) v = Math.max(v, Math.hypot(c.vx + c.vs * x, c.vy + c.vs * y));
  return v;
}

/** the motion blur (px) for a speed: none for a glide, up to `max` for a whip-fast push */
export function speedBlur(speed: number, max = 2.5): number {
  return Math.max(0, Math.min(max, ((speed - 1100) / 1800) * max));
}

/** zoom by `k` about a point of the stage (the face) keeping it where it is on the screen */
export function zoomAbout(c: Cam, at: { x: number; y: number }, k: number): Cam {
  return { x: c.x + c.s * at.x * (1 - k), y: c.y + c.s * at.y * (1 - k), s: c.s * k };
}

/** the slow drift while a line plays: 1 at its start, `drift` at its end (eased, so it starts and ends without a kick) */
export function driftK(drift: number, elapsedMs: number, durMs: number): number {
  const p = Math.max(0, Math.min(1, elapsedMs / Math.max(1, durMs)));
  const e = p * p * (3 - 2 * p);
  return 1 + (drift - 1) * e;
}

/** an arc push: the aim swings out to one side and back while it pushes (0 at the start and the end: never a jump) */
export function arcNudge(arc: number, elapsedMs: number, ms: number, w: number): number {
  if (!arc || elapsedMs <= 0 || elapsedMs >= ms) return 0;
  return arc * w * 0.05 * Math.sin((Math.PI * elapsedMs) / ms);
}

/** client 2026-12-13 (「カタカタ」): sub-pixel steps (0.01 px, 1e-5 scale) and a 3D translate, so a slow drift glides on
 *  the compositor instead of stepping a tenth of a pixel at a time */
export const camCss = (c: Cam) => `translate3d(${c.x.toFixed(2)}px, ${c.y.toFixed(2)}px, 0) scale(${c.s.toFixed(5)})`;
