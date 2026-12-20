import type { Motion } from './adapter';

/**
 * Code motion for the flat chibi (no rig): the pose of the whole picture, from its feet, at `t` seconds after a line began.
 * Offsets are fractions of the figure's height; `rot` is radians; `sx`/`sy` are squash and stretch. Pure and bounded
 * (the tests keep it so): the figure applies it as one CSS transform.
 */
export type Pose = { x: number; y: number; rot: number; sx: number; sy: number };
export const REST: Pose = { x: 0, y: 0, rot: 0, sx: 1, sy: 1 };

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const env = (t: number, a: number, b: number) => ease(t / a) * (1 - ease((t - b) / 1.2));

/** breathing: always on (a slow swell of the chest and a tiny sway) */
export function idleAt(t: number): Pose {
  return { x: 0, y: 0, rot: 0.004 * Math.sin((2 * Math.PI * t) / 5.1), sx: 1 - 0.002 * Math.sin((2 * Math.PI * t) / 3.4), sy: 1 + 0.007 * Math.sin((2 * Math.PI * t) / 3.4) };
}

/** the line's reaction (hop / jolt / sway ...) at `t` s after it began */
export function motionAt(kind: Motion, t: number): Pose {
  if (t < 0) return REST;
  switch (kind) {
    case 'hop': {
      if (t > 1.3) return REST;
      const b = Math.abs(Math.sin((Math.PI * t) / 0.46)) * Math.exp(-t * 1.7);
      return { x: 0, y: -0.045 * b, rot: 0, sx: 1 - 0.02 * (1 - b) * Math.exp(-t * 2), sy: 1 + 0.025 * b - 0.03 * (1 - b) * Math.exp(-t * 3) };
    }
    case 'jolt': {
      const e = Math.exp(-t * 3.2);
      return { x: 0.004 * Math.sin(t * 40) * Math.exp(-t * 7), y: -0.035 * Math.exp(-t * 9), rot: -0.05 * e * Math.cos(t * 5), sx: 1 - 0.02 * e, sy: 1 + 0.045 * Math.exp(-t * 8) };
    }
    case 'sway': {
      const e = env(t, 0.4, 2.6);
      return { x: 0, y: 0, rot: 0.03 * e * Math.sin((2 * Math.PI * t) / 1.7), sx: 1, sy: 1 };
    }
    case 'shake': {
      const e = env(t, 0.1, 1.1);
      return { x: 0, y: -0.01 * e * Math.abs(Math.sin(t * 13)), rot: 0.028 * e * Math.sin(t * 26), sx: 1, sy: 1 + 0.01 * e * Math.sin(t * 26) };
    }
    case 'tremble': {
      const e = env(t, 0.1, 1.2);
      return { x: 0.004 * e * Math.sin(t * 58), y: 0, rot: 0.006 * e * Math.sin(t * 47), sx: 1, sy: 1 };
    }
    case 'droop': {
      const e = env(t, 0.5, 2.0);
      return { x: 0, y: 0, rot: -0.03 * e, sx: 1 + 0.012 * e, sy: 1 - 0.05 * e };
    }
    case 'shrink': {
      const e = env(t, 0.3, 1.8);
      return { x: 0.006 * e, y: 0, rot: 0.03 * e, sx: 1 - 0.035 * e, sy: 1 - 0.035 * e };
    }
    default:
      return REST;
  }
}

/** talking: a small stretch with the mouth's opening and the phrase nods (rad); feet planted */
export function talkAt(open: number, nod: number): Pose {
  // the feet stay planted: the talk rhythm is a tiny stretch from the feet, never a lift
  return { x: 0, y: 0, rot: nod * 1.3, sx: 1, sy: 1 + 0.006 * open };
}

export const addPose = (a: Pose, b: Pose): Pose => ({ x: a.x + b.x, y: a.y + b.y, rot: a.rot + b.rot, sx: a.sx * b.sx, sy: a.sy * b.sy });

/** a blink: the next time (s) after `t`, seeded so a friend always blinks the same way */
export function nextBlink(t: number, seed: number): number {
  const r = Math.abs(Math.sin(seed * 12.9898 + t * 78.233) * 43758.5453) % 1;
  return t + 2.6 + r * 3;
}
export const BLINK_S = 0.14;

/** the camera's target scale: a quick push at the line's start, held, released after the words (a long line pushes slowly over the whole line) */
export function camTarget(push: number, slow: boolean, t: number, seconds: number): number {
  if (push <= 0) return 1;
  if (t > seconds + 1.1) return 1;
  return 1 + (slow ? push * Math.min(1, t / Math.max(1, seconds)) : push);
}

/** a pop-zoom at the line's start (a sticker swap lands with a small bump): scale >= 1, back to 1 within ~0.5 s */
export const popAt = (t: number, amount = 0.045): number => (t < 0 ? 1 : 1 + amount * Math.exp(-t * 9) * Math.min(1, t / 0.04));
