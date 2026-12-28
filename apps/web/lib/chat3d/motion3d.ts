// Chat 3D spike: cheap, bone-less head / body motion for the chat avatar. All pure functions of time -> Pose3 (group transforms, no skinning, no vertex work).
// Conventions follow the 2D chat (lib/moonchat/motion.ts): offsets are fractions of the figure height, rot = radians about the feet-to-head axis (roll), sx / sy squash and stretch; 3D adds pitch (nod, about the neck) and yaw (turn).
// The existing 2D reactions (hop / jolt / sway / shake / tremble / droop / shrink) are reused as they are and only extended with pitch / yaw, so a message's `motion` tag means the same in 2D and 3D.
import { idleAt, motionAt, type Pose } from '@/lib/moonchat/motion';
import type { Motion } from '@/lib/moonchat/adapter';
import type { MouthState } from './mouth';

export type Pose3 = Pose & { pitch: number; yaw: number };
export const REST3: Pose3 = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, pitch: 0, yaw: 0 };
export const add3 = (a: Pose3, b: Pose3): Pose3 => ({ x: a.x + b.x, y: a.y + b.y, rot: a.rot + b.rot, sx: a.sx * b.sx, sy: a.sy * b.sy, pitch: a.pitch + b.pitch, yaw: a.yaw + b.yaw });
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const bump = (t: number, a: number, d: number) => (t < 0 || t > a + d ? 0 : t < a ? ease(t / a) : 1 - ease((t - a) / d));

/** always on: breathing (from 2D idleAt) + a small bounce (a slow 1.7 s hop of 0.4 % of the height) + a tiny yaw drift */
export function idle3(t: number, phase = 0, bounce = true): Pose3 {
  const p = idleAt(t + phase);
  // `bounce` false (a skinned avatar): no manual hop, the skeleton's idle clip does the breathing / shifting; the head drift stays (it goes to the head bone)
  return { ...p, y: bounce ? p.y - 0.004 * (0.5 + 0.5 * Math.sin((2 * Math.PI * (t + phase)) / 1.7)) : p.y, pitch: 0.006 * Math.sin((2 * Math.PI * (t + phase)) / 4.3), yaw: 0.02 * Math.sin((2 * Math.PI * (t + phase)) / 7.1) };
}
/** talking sway: follows the smoothed voice level (0..1) and the mouth: a small roll sway, a pitch bob on each open, a stretch from the feet */
export function talk3(t: number, level: number): Pose3 {
  return { x: 0, y: -0.004 * level, rot: 0.02 * level * Math.sin(t * 5.2), sx: 1, sy: 1 + 0.008 * level, pitch: 0.035 * level * Math.sin(t * 9.5 + 0.6), yaw: 0.04 * level * Math.sin(t * 3.1) };
}
/** one nod ("うん"): head pitch down and back, 0.45 s; two for `count` 2 */
export function nod3(t: number, count = 1): Pose3 { const e = bump(t % 0.45, 0.14, 0.31) * (t < 0.45 * count ? 1 : 0); return { ...REST3, pitch: 0.16 * e, y: 0.004 * e }; }
/** a head tilt held for `hold` s (curious / "hmm") */
export function tilt3(t: number, dir = 1, hold = 1.2): Pose3 { const k = t < 0.25 ? ease(t / 0.25) : t < 0.25 + hold ? 1 : Math.max(0, 1 - ease((t - 0.25 - hold) / 0.4)); return { ...REST3, rot: 0.13 * dir * k }; }

export type Emote = 'happy' | 'surprised' | 'thinking' | 'nod' | 'tilt';
export const EMOTES: Emote[] = ['happy', 'surprised', 'thinking', 'nod', 'tilt'];
export type EmoteFrame = { pose: Pose3; /** forced mouth state (null = the voice decides) */ mouth: MouthState | null; /** emote duration in s */ dur: number };
const DUR: Record<Emote, number> = { happy: 1.5, surprised: 1.2, thinking: 2.2, nod: 0.5, tilt: 1.7 };
/** an emote = existing 2D reaction + pitch / yaw + a mouth state held for part of it (eyes are hidden by the sunglasses, so the mouth + head carry the expression) */
export function emote3(kind: Emote, t: number): EmoteFrame {
  const dur = DUR[kind]; if (t < 0 || t > dur) return { pose: REST3, mouth: null, dur };
  switch (kind) {
    case 'happy': { const p = motionAt('hop' as Motion, t); return { pose: { ...p, pitch: -0.05 * bump(t, 0.15, 0.6), yaw: 0.07 * Math.sin(t * 8) * bump(t, 0.1, 1.1) }, mouth: t < 1.2 ? 'smile' : null, dur }; }
    case 'surprised': { const p = motionAt('jolt' as Motion, t); return { pose: { ...p, pitch: -0.12 * Math.exp(-t * 2.4) * ease(t / 0.05), yaw: 0 }, mouth: t < 0.9 ? 'wide' : t < 1.05 ? 'small' : null, dur }; }
    case 'thinking': { const e = bump(t, 0.35, 0.6); return { pose: { ...REST3, rot: 0.1 * e, yaw: -0.2 * e, pitch: -0.06 * e + 0.01 * Math.sin(t * 2.2) * e }, mouth: t > 0.3 && t < 1.7 ? 'small' : null, dur }; }
    case 'nod': return { pose: nod3(t, 1), mouth: null, dur };
    case 'tilt': return { pose: tilt3(t, 1, 1.0), mouth: null, dur };
  }
}
