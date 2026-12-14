/**
 * The painted rig's motions (client 2026-12-14): small, calm clips that return a bone pose plus the extras (cloth sway,
 * breathing, blink, mouth) for a time t. Motion is kept subtle on purpose: big swings make a painting look like a puppet.
 * Bone ids the clips know: root, body, chest, head, arm_l, fore_l, hand_l, arm_r, fore_r, hand_r, cloak (missing bones
 * are simply not moved).
 */
import type { Pose } from './rig';

export type Clip = 'idle' | 'talk' | 'wave' | 'point' | 'walk' | 'fly' | 'tilt';

export interface Frame {
  pose: Pose;
  sway: number;
  breath: number;
  wind: number;
  /** 0 open … 1 closed */
  blink: number;
  /** 0 shut … 1 open */
  mouth: number;
}

const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));

/** blink: a quick close every 3–5 s (seeded per figure), sometimes twice */
export function blinkAt(t: number, seed = 0): number {
  const period = 3.6 + (seed % 7) * 0.23;
  const k = (t + seed * 1.37) % period;
  const one = (s: number) => (k > s && k < s + 0.16 ? Math.sin(((k - s) / 0.16) * Math.PI) : 0);
  return Math.max(one(0), seed % 3 === 0 ? one(0.3) : 0);
}

/** side: 'l' = the figure's own left (the viewer's right in a front view) */
export function frameAt(clip: Clip, t: number, o: { seed?: number; level?: number; side?: 'l' | 'r'; flip?: boolean } = {}): Frame {
  const seed = o.seed ?? 0;
  const br = Math.sin((t + seed) * 1.6);
  const pose: Pose = {
    chest: { sy: 1 + 0.006 * br, dy: -0.6 * br },
    head: { rot: 0.012 * Math.sin((t + seed) * 0.7), dy: -0.5 * br },
    arm_l: { rot: 0.015 * Math.sin((t + seed) * 1.1) },
    arm_r: { rot: -0.015 * Math.sin((t + seed) * 1.1 + 0.6) },
  };
  const f: Frame = { pose, sway: 1, breath: br, wind: 0, blink: blinkAt(t, seed), mouth: 0 };
  const s = o.side ?? 'r';
  const arm = `arm_${s}`;
  const fore = `fore_${s}`;
  const hand = `hand_${s}`;
  const dir = s === 'r' ? 1 : -1; // which way "out" rotates for that arm in a front view (y down: + is clockwise)
  switch (clip) {
    case 'talk': {
      const lv = o.level ?? 0.5 + 0.5 * Math.abs(Math.sin(t * 9.1) * Math.sin(t * 3.7));
      f.mouth = Math.max(0, Math.min(1, lv));
      pose.head = { rot: 0.03 * Math.sin(t * 1.9), dy: -0.5 * br - 1.2 * f.mouth };
      break;
    }
    case 'tilt': {
      const k = ease((t % 4) / 0.6) * (1 - ease(((t % 4) - 2.6) / 0.6));
      pose.head = { rot: 0.14 * k, dy: -0.5 * br };
      pose.chest = { rot: 0.02 * k };
      break;
    }
    case 'wave': {
      const up = ease(t / 0.5);
      // the upper arm out and up, the forearm bent back so the hand stands by the head (a bell sleeve held straight
      // up reads as a tube); the hand sways from the elbow
      pose[arm] = { rot: dir * 1.75 * up };
      pose[fore] = { rot: dir * (0.55 + 0.22 * Math.sin(t * 6.5)) * up, sy: 1 - 0.12 * up };
      pose[hand] = { rot: dir * 0.25 * Math.sin(t * 6.5 + 0.6) * up };
      pose.head = { rot: -dir * 0.05 * up, dy: -0.5 * br };
      f.sway = 1.4;
      break;
    }
    case 'point': {
      const up = ease(t / 0.45);
      pose[arm] = { rot: dir * 1.35 * up };
      pose[fore] = { rot: dir * 0.15 * up };
      pose.head = { rot: -dir * 0.07 * up, dy: -0.5 * br };
      pose.chest = { rot: -dir * 0.03 * up };
      break;
    }
    case 'walk': {
      const c = t * 5.2;
      const bob = Math.abs(Math.sin(c));
      pose.root = { dy: -6 * bob };
      pose.body = { rot: 0.03 * Math.sin(c) };
      pose.arm_l = { rot: 0.18 * Math.sin(c) };
      pose.arm_r = { rot: 0.18 * Math.sin(c) };
      pose.head = { rot: -0.02 * Math.sin(c), dy: 1.5 * bob };
      f.sway = 1.6;
      f.wind = -6;
      break;
    }
    case 'fly': {
      const c = t * 1.3;
      pose.root = { dy: -14 * Math.sin(c), rot: 0.04 * Math.sin(c * 0.7) };
      pose.arm_l = { rot: -0.55 - 0.06 * Math.sin(c * 1.4) };
      pose.arm_r = { rot: 0.55 + 0.06 * Math.sin(c * 1.4 + 0.4) };
      f.sway = 2.2;
      f.wind = 10 * (0.6 + 0.4 * Math.sin(c * 0.9));
      break;
    }
    default:
      break;
  }
  // animal ears on the hood (the likeness lab, client 2026-12-14): a soft sway with the head, and now and then one quick
  // twitch (seeded, each ear on its own beat) — figures without ear bones simply ignore these
  const twitch = (k: number) => {
    const p = 4.3 + (seed % 5) * 0.4 + k * 1.1;
    const u = (t + seed * 0.9 + k * 1.7) % p;
    return u < 0.22 ? Math.sin((u / 0.22) * Math.PI) : 0;
  };
  pose.ear_l = { rot: 0.035 * Math.sin((t + seed) * 1.3) + 0.16 * twitch(0) };
  pose.ear_r = { rot: -0.035 * Math.sin((t + seed) * 1.3 + 0.5) - 0.16 * twitch(1) };
  if (o.flip) f.wind = -f.wind;
  return f;
}
