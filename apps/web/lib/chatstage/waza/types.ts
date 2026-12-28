// Chat stage: the わざ (special action) script format, version 1. A わざ is a compact, declarative JSON document: keyframe tracks for the whole body (position, squash / stretch, roll, spin, forward pitch)
// and for the head (pitch / yaw / roll), mouth windows, mark sprites, sound cues and an optional camera hint. It is DATA, so new わざ can be mass-produced from a text description by code generation and
// accepted only when `validateWaza` (validate.ts) passes. The runtime (sample.ts) is a pure function  sample(script, t) -> pose.
// Units: positions are fractions of the figure's height (1.0 = the avatar's own height, so animals and humans use the same numbers), angles are radians, times are seconds.
import type { Pose3 } from '@/lib/chat3d/motion3d';
import type { MouthState } from '@/lib/chat3d/mouth';

export const WAZA_VERSION = 1;
export type Ease = 'linear' | 'in' | 'out' | 'inOut' | 'backOut' | 'backIn' | 'bounceOut' | 'step';
export const EASES: readonly Ease[] = ['linear', 'in', 'out', 'inOut', 'backOut', 'backIn', 'bounceOut', 'step'];
/** a keyframe: [time, value] or [time, value, easing used from this key to the next] (default 'inOut') */
export type Key = [number, number] | [number, number, Ease];

/** the channels. x / y: figure heights (y up, feet = 0); sx / sy: squash and stretch about the feet (1 = rest); lean: roll of the whole figure about the neck (clockwise +);
 *  spin: turn about the vertical axis; bodyPitch / bodyRoll: tip forward / sideways about the FEET (a bow, a fall); headPitch (down +) / headYaw / headRoll: the head only. */
export const CHANNELS = ['x', 'y', 'sx', 'sy', 'lean', 'spin', 'bodyPitch', 'bodyRoll', 'headPitch', 'headYaw', 'headRoll'] as const;
export type Channel = (typeof CHANNELS)[number];
export const REST: Record<Channel, number> = { x: 0, y: 0, sx: 1, sy: 1, lean: 0, spin: 0, bodyPitch: 0, bodyRoll: 0, headPitch: 0, headYaw: 0, headRoll: 0 };

/** the props: the old chat's marks (flat sprites, no glow) + three わざ-only ones */
export type WazaMarkKind = 'heart' | 'sweat' | 'lines' | 'anger' | 'sparkle' | 'tears' | 'blush' | 'dust' | 'zzz' | 'star';
export const WAZA_MARKS: readonly WazaMarkKind[] = ['heart', 'sweat', 'lines', 'anger', 'sparkle', 'tears', 'blush', 'dust', 'zzz', 'star'];
/** WebAudio synth cue ids (lib/chatstage/audio.ts `StageSound.sfx`); silent when the app's sound setting is off */
export const SFX_IDS = ['whoosh', 'thud', 'boing', 'sparkle', 'pop', 'sad', 'ding', 'slide', 'tada', 'snore', 'gasp', 'flutter'] as const;
export type SfxId = (typeof SFX_IDS)[number];
export const MOUTH_STATES: readonly MouthState[] = ['closed', 'small', 'wide', 'smile'];

export type WazaMark = { k: WazaMarkKind; at: number; dur: number; /** which side of the head / feet (+1 right on screen, -1 left); default alternates */ side?: 1 | -1; size?: number };
export type WazaScript = {
  v: 1;
  /** a-z 0-9 - , 2..32 characters; the id a message stores */
  id: string;
  /** the name in the picker: hiragana / katakana, <= 8 characters */
  ja: string;
  /** seconds, 0.4 .. 4 */
  dur: number;
  tracks: Partial<Record<Channel, Key[]>>;
  /** mouth states held in windows: [from, to, state] */
  mouth?: [number, number, MouthState][];
  marks?: WazaMark[];
  sfx?: [number, SfxId, number?][];
  /** camera hint (only for the figure the camera is turned to): follow = how much of the jump the camera follows (0..1); zoom = dolly-out keys (1 = normal); orbit = keys of an extra swing round the figure in radians (0 = the normal front shot; a bow reads better from the side) */
  cam?: { follow?: number; zoom?: Key[]; orbit?: Key[] };
  /** loopable: may repeat on the beat while singing (the player stretches it to `beats` beats when that is within 0.6x .. 1.7x) */
  loop?: { beats: number };
  /** may be played again as a FINISH at the end of a song (default false: intro only) */
  finish?: boolean;
  /** the old chat's feeling it answers (the mouth / marks fall back to it for an old client) */
  expr?: 'neutral' | 'happy' | 'laugh' | 'surprised' | 'sad' | 'angry' | 'shy' | 'thinking';
  tags?: string[];
};

/** the extra pose of a figure: Pose3 (x, y, rot = lean, sx, sy, pitch (neck, whole figure), yaw = spin) + the body tip about the feet + the head only (the head rotates in the vertex shader, style.ts) */
export type Head = { pitch: number; yaw: number; roll: number };
export type ExtraPose = Pose3 & { bodyPitch?: number; bodyRoll?: number; head?: Head };
export type WazaFrame = { pose: ExtraPose; mouth: MouthState | null; marks: { kind: WazaMarkKind; k: number; i: number; side: 1 | -1; size: number }[]; /** camera hint at this time */ cam: { follow: number; zoom: number; orbit: number } };

/** the limits every script must stay inside (the validator and the runtime clamp use the same table) */
export const BOUNDS: Record<Channel, [number, number]> = {
  x: [-0.45, 0.45], y: [0, 1.1], sx: [0.4, 1.5], sy: [0.4, 1.5], lean: [-0.8, 0.8], spin: [-8 * Math.PI, 8 * Math.PI], bodyPitch: [-1.6, 1.6], bodyRoll: [-1.6, 1.6], headPitch: [-0.9, 0.9], headYaw: [-0.9, 0.9], headRoll: [-0.9, 0.9],
};
/** the fastest a channel may change (units per second): catches teleports and impossible spins */
export const MAX_RATE: Record<Channel, number> = { x: 3.2, y: 7, sx: 9, sy: 9, lean: 14, spin: 26, bodyPitch: 14, bodyRoll: 14, headPitch: 14, headYaw: 14, headRoll: 14 };
export const LIMITS = { minDur: 0.4, maxDur: 4, maxKeysPerChannel: 40, maxKeys: 160, maxMarks: 8, maxSfx: 8, maxMouth: 6, restTol: 0.03, groundTol: 0.02, zoom: [0.8, 1.6] as [number, number], orbit: [-1.2, 1.2] as [number, number], loopBeats: [2, 8] as [number, number] };
