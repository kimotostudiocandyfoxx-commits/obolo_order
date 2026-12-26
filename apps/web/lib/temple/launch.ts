import { COVER_S, coverProgress } from '@/lib/moon3d/brushCover';
import { ANTI, PUFFS } from '@/lib/moon3d/rocketLaunch';

/**
 * THE HALL'S ROCKET LAUNCH (the Temple's cinematic; the Moon's launch, lib/moon3d/rocketLaunch.ts, is its model and shares its pieces: the anticipation, the puffs, the squash / wobble / flame, the brush cover
 * and its hand-over seam). The member walks up to the rocket on its dais, presses 「のる」; the rocket straight up, it BREAKS the glass roof above the dais, and flies off into the sky; the brush cover paints the
 * screen and the seam (onLaunchComplete) hands over to the planet chooser. Pure timeline + camera here (tested in launch.test.ts); the look is components/temple/hallLaunch.ts.
 *
 * Times in seconds from the press (t); `gap` = how far the rocket's tip has to rise to touch the glass (the hall's ceiling height minus the tip's height at rest, measured by the world):
 *   0 .. ANTI              anticipation: the hero boards (BOARD_S), a little squash, a soft wobble, cloud puffs round the base (PUFFS), the flame starts
 *   ANTI .. +LIFT_S        lift: straight up, accelerating, the camera tilts up with it (the glass roof and the rocket both in view)
 *   .. +HANG_S             impact: the tip touches the glass (a crack picture grows over the roof, a small hole is punched), the rocket slows; then the glass BURSTS (the hole opens, shards fly, the sky's light comes in)
 *   .. +COVER_AFTER        exit: the rocket climbs away through the hole, accelerating; the camera dollies under the hole and looks straight up after it
 *   .. +COVER_S            the brush cover paints the screen while the rocket is still flying (cover 0..1); at the end the seam hands over
 * Reduced motion = the Moon's short cross-fade only (the rocket stays, the glass stays whole).
 */
export const LIFT_S = 2.2;
export const HANG_S = 0.3;
export const COVER_AFTER = 1.2;
export const BOARD_S = 0.55;
/** the times the launch's events happen (s from the press) */
export const T_IGNITE = ANTI;
export const T_TOUCH = ANTI + LIFT_S;
export const T_BURST = T_TOUCH + HANG_S;
export const T_COVER = T_BURST + COVER_AFTER;
export const LAUNCH_TOTAL = T_COVER + COVER_S;
export { PUFFS, ANTI };
/** the roof hole: the nose punches a small one at the touch, the burst opens the full one (world units, radius) */
export const HOLE_NOSE = 0.42, HOLE_FULL = 2.2, HOLE_OPEN_S = 0.2;
/** the reduced-motion cross-fade, as the Moon's */
export const REDUCED_S = 0.7;
/** what the hall is (its dais, the roof, the dome's height) in world units; the world reads these too */
export const HALL_CEIL = 10.4;
export const LAUNCH_AT = { x: 0, z: -9.7 };

export type HallLaunchSample = {
  phase: 'anti' | 'lift' | 'impact' | 'exit' | 'cover' | 'gone';
  /** the hero going aboard 0..1 (the hero shrinks into the hull; hidden at 1) */
  board: number;
  squash: number; wobble: number; flame: number;
  /** how far the rocket has risen above its place (world units) */
  rise: number;
  /** the crack picture's growth 0..1 (0 before the touch) */
  crack: number;
  /** the hole's radius (world units; 0 = the glass is whole) */
  hole: number;
  /** seconds since the burst (0 before it): the shards' clock */
  burstT: number;
  /** the sky's light through the hole 0..1 */
  light: number;
  /** camera shake amplitude 0..1 */
  shake: number;
  /** the brush cover's progress 0..1 (with reduced motion it is the cross-fade's) */
  cover: number;
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sm = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;

/** the rise (world units) at `tau` seconds after the end of the anticipation: eased in to the touch at `gap` (end speed 1.5x the average), slowed by the glass, then accelerating through the hole */
export function riseAt(tau: number, gap: number): number {
  if (tau <= 0) return 0;
  if (tau < LIFT_S) { const u = tau / LIFT_S; return gap * (1.5 * u * u - 0.5 * u * u * u); }
  const vEnd = (gap / LIFT_S) * 1.5; // speed at the touch
  const e = tau - LIFT_S;
  if (e < HANG_S) { const k = (vEnd * 0.64) / HANG_S; return gap + vEnd * e - 0.5 * k * e * e; } // resisted: slows to 0.36 of its speed
  const rb = gap + vEnd * HANG_S - 0.5 * ((vEnd * 0.64) / HANG_S) * HANG_S * HANG_S, vb = vEnd * 0.36, e2 = e - HANG_S;
  return rb + vb * e2 + 9 * e2 * e2;
}

export function launchSample(t: number, gap: number, reduced = false): HallLaunchSample {
  if (reduced) { const c = sm(0, REDUCED_S, t); return { phase: t < REDUCED_S ? 'cover' : 'gone', board: 0, squash: 0, wobble: 0, flame: 0, rise: 0, crack: 0, hole: 0, burstT: 0, light: 0, shake: 0, cover: c }; }
  const phase = t < ANTI ? 'anti' : t < T_TOUCH ? 'lift' : t < T_BURST + 0.45 ? 'impact' : t < T_COVER ? 'exit' : t < LAUNCH_TOTAL ? 'cover' : 'gone';
  const tau = t - ANTI;
  const a = clamp01(t / ANTI);
  const board = sm(0.05, BOARD_S, t);
  const out = {
    phase, board, rise: riseAt(tau, gap),
    crack: easeOut((t - T_TOUCH) / 0.28),
    hole: t < T_TOUCH ? 0 : t < T_BURST ? HOLE_NOSE : HOLE_NOSE + (HOLE_FULL - HOLE_NOSE) * easeOut((t - T_BURST) / HOLE_OPEN_S),
    burstT: Math.max(0, t - T_BURST),
    light: sm(T_BURST, T_BURST + 0.9, t),
    shake: t < T_TOUCH ? 0 : t < T_BURST ? 0.35 + 0.65 * ((t - T_TOUCH) / HANG_S) : Math.max(0, 1 - (t - T_BURST) / 0.7),
    cover: t < T_COVER ? 0 : coverProgress(t - T_COVER),
  } as const;
  if (t < ANTI) {
    return { ...out, squash: Math.sin(Math.min(1, a * 1.15) * Math.PI) * 0.6 * (a < 0.85 ? 1 : ((1 - a) / 0.15) * 0.4 + 0.6), wobble: 0.03 * Math.sin(t * 17) * a, flame: sm(0.55, 1, a) * 0.5 };
  }
  return { ...out, squash: tau < 0.35 ? -0.7 * Math.sin((tau / 0.35) * Math.PI * 0.5) : -0.7 * Math.max(0, 1 - (tau - 0.35) / 0.6), wobble: 0.02 * Math.sin(t * 9) * Math.max(0, 1 - tau / 2), flame: 1 };
}

/** after a launch that is not handed over (the picker closed, or ?arrive=0): the glass is whole and the rocket back by the time the cover has lifted; a short hold under the full cover first (the Moon's HOLD) */
export { HOLD, RETURN_TOTAL, returnSample } from '@/lib/moon3d/rocketLaunch';

// ---- the camera (world coordinates: x right, y up, z toward the entrance) ----
export type V3 = { x: number; y: number; z: number };
export type Cam = { pos: V3; look: V3 };
/** the framing from the entrance side: a little below the roof's level of interest, far enough that the rocket (about 4.7 tall) and the glass roof 10.4 up are both in a portrait phone's view */
export const CAM_BACK = { dz: 12.2, y: 3.3, lookY: 4.4 };
/** the dolly under the hole during the exit: how far in front of the rocket the camera ends, and how high */
export const CAM_UNDER = { dz: 1.2, y: 3.0 };
const lerp3 = (a: V3, b: V3, k: number): V3 => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
/**
 * The launch camera for a sample: `base` is the walking camera at the moment of the press (the framing eases from it in the first moments), `tip0` the height of the rocket's tip at rest.
 * Phase 1 stands back at the entrance side, tilts up with the rocket (the roof stays in view above it); the impact shakes it a little; after the burst it dollies forward under the hole and tilts
 * up to follow the rocket into the sky. `seed` is the shake's time (any increasing number).
 */
export function launchCamera(s: HallLaunchSample, t: number, base: Cam, tip0: number, reduced = false): Cam {
  if (reduced) return base;
  const R = LAUNCH_AT;
  const tipY = tip0 + s.rise;
  // the dolly under the hole starts just before the touch: from the back of the hall the roof hides the rocket as soon as its tip is through (the sight line to a rocket high above the dais crosses the roof
  // outside the hole), so the camera has to be under the hole by the time the rocket is a few metres above it
  const dolly = sm(T_TOUCH - 0.1, T_BURST + 0.9, t);
  const follow = sm(T_TOUCH - 0.2, T_BURST + 0.5, t);
  const pos: V3 = { x: 0, y: CAM_BACK.y + 0.1 * s.rise, z: R.z + CAM_BACK.dz };
  // the look point: up with the rocket's body (a fraction of the rise) until the touch, then on the rocket (up its axis, through the hole)
  const lookBefore = CAM_BACK.lookY + 0.62 * s.rise;
  const look: V3 = { x: 0, y: lookBefore + (Math.max(lookBefore, Math.min(tipY, 45) - 2.3) - lookBefore) * follow, z: R.z };
  pos.z += (CAM_UNDER.dz - CAM_BACK.dz) * dolly;
  pos.y += (CAM_UNDER.y - pos.y) * dolly;
  // a handheld shake at the impact
  const sh = s.shake;
  pos.x += Math.sin(t * 47) * 0.07 * sh; pos.y += Math.sin(t * 61 + 1) * 0.06 * sh; look.y += Math.sin(t * 53 + 2) * 0.05 * sh;
  const k0 = sm(0, 0.9, t); // from the walking view into the framing
  return { pos: lerp3(base.pos, pos, k0), look: lerp3(base.look, look, k0) };
}
