// Chat stage: the 2D chat's stickers drive the 3D avatars. ONE table: sticker id (the old pack ids, the 8 emotion slots, or a mood found from the text) -> a 3D "look":
// a body reaction (the 2D motion tags of lib/moonchat/motion + head pitch / yaw / hop height), a mouth style (loudness scale + held mouth states), a speed / intensity and flat
// mark sprites by the head (sweat, hearts ...; no emoji, no glow). Used by the sender (self avatar, camera-turn preview) and by the receiver (partner avatar while the text appears).
// Pure functions of time, tested. The art of the stickers (2D thumbnails in the picker) is the old pack's.
import type { Expr, MarkKind, Motion } from '@/lib/moonchat/adapter';
import { renderPlan } from '@/lib/moonchat/adapter';
import { isSlot } from '@/lib/moonchat/stickers';
import { motionAt } from '@/lib/moonchat/motion';
import { REST3, nod3, type Pose3 } from '@/lib/chat3d/motion3d';
import type { MouthState } from '@/lib/chat3d/mouth';
import { LEGACY_SLEEVE_SKIN } from './boneDance';

/** the body reaction: a 2D motion tag, or one of the 3D-only ones */
export type Move = Motion | 'bigHop' | 'spin' | 'think' | 'wave' | 'burst';
export type Hold = { from: number; to: number; state: MouthState };
export type Look = {
  id: string; ja: string;
  /** the old chat's feeling this sticker answers (adapter Expr) */
  expr: Expr;
  move: Move;
  /** 0..~1.5: pose amplitude */
  intensity: number;
  /** time scale (1 = as the 2D tag) */
  speed: number;
  /** extra head pitch (rad, + = down) held through the reaction */
  pitch?: number;
  /** extra head roll (rad) */
  roll?: number;
  mouth: { /** scale of the speech loudness the mouth follows */ amp: number; /** mouth states held for a time (s from the start) */ hold?: Hold[] };
  marks: MarkKind[];
  /** how long the reaction plays (s); the speech may be longer (the idle continues after) */
  dur: number;
};

const L = (id: string, ja: string, expr: Expr, move: Move, o: Partial<Look> & { mouth: Look['mouth']; marks: MarkKind[]; dur: number }): Look => ({ id, ja, expr, move, intensity: 1, speed: 1, ...o });

/** by emotion slot (the 8 slots of lib/moonchat/stickers) */
export const EMOTION_LOOKS: Record<Expr, Look> = {
  neutral: L('neutral', 'ふつう', 'neutral', 'nod', { mouth: { amp: 1 }, marks: [], dur: 0.9 }),
  happy: L('happy', 'うれしい', 'happy', 'hop', { intensity: 1.1, mouth: { amp: 1.1, hold: [{ from: 1.0, to: 1.8, state: 'smile' }] }, marks: ['sparkle'], dur: 1.6 }),
  laugh: L('laugh', 'わらい', 'laugh', 'shake', { intensity: 1.2, speed: 1.1, pitch: -0.05, mouth: { amp: 1.3, hold: [{ from: 0, to: 0.5, state: 'wide' }, { from: 0.9, to: 1.3, state: 'wide' }] }, marks: ['sparkle'], dur: 1.5 }),
  surprised: L('surprised', 'おどろき', 'surprised', 'jolt', { intensity: 1.2, pitch: -0.1, mouth: { amp: 1.2, hold: [{ from: 0, to: 0.9, state: 'wide' }] }, marks: ['lines'], dur: 1.4 }),
  sad: L('sad', 'かなしい', 'sad', 'droop', { pitch: 0.12, mouth: { amp: 0.6 }, marks: ['sweat'], dur: 2.0 }),
  angry: L('angry', 'おこり', 'angry', 'tremble', { intensity: 1.3, pitch: 0.06, mouth: { amp: 1.1 }, marks: ['anger'], dur: 1.6 }),
  shy: L('shy', 'はずかしい', 'shy', 'shrink', { roll: 0.06, pitch: 0.08, mouth: { amp: 0.7, hold: [{ from: 0, to: 0.6, state: 'small' }] }, marks: ['blush', 'sweat'], dur: 2.0 }),
  thinking: L('thinking', 'うーん', 'thinking', 'think', { mouth: { amp: 0.8, hold: [{ from: 0.4, to: 1.5, state: 'small' }] }, marks: [], dur: 2.0 }),
};
/** the old pack's own ids (lib/moonchat/labPack: talk / happy-talk / surprised-talk + the user-style samples) */
export const PACK_LOOKS: Record<string, Look> = {
  talk: { ...EMOTION_LOOKS.neutral, id: 'talk', ja: 'ふつうに話す' },
  'happy-talk': { ...EMOTION_LOOKS.happy, id: 'happy-talk', ja: 'うれしく話す' },
  'surprised-talk': { ...EMOTION_LOOKS.surprised, id: 'surprised-talk', ja: 'おどろいて話す' },
  banzai: L('banzai', 'ばんざい', 'happy', 'bigHop', { intensity: 1.2, mouth: { amp: 1.2, hold: [{ from: 0.2, to: 1.4, state: 'wide' }, { from: 1.4, to: 2.0, state: 'smile' }] }, marks: ['sparkle', 'heart'], dur: 2.0 }),
  jump: L('jump', 'とびあがり', 'surprised', 'jolt', { intensity: 1.5, pitch: -0.14, mouth: { amp: 1.3, hold: [{ from: 0, to: 1.0, state: 'wide' }] }, marks: ['lines', 'sweat'], dur: 1.6 }),
  'bounce-burst': L('bounce-burst', 'はじける', 'happy', 'burst', { intensity: 1.3, speed: 1.2, mouth: { amp: 1.2, hold: [{ from: 0, to: 1.2, state: 'smile' }] }, marks: ['sparkle'], dur: 1.8 }),
  'spin-pop': L('spin-pop', 'くるりん', 'happy', 'spin', { intensity: 1.2, mouth: { amp: 1.1, hold: [{ from: 0.2, to: 1.0, state: 'smile' }] }, marks: ['sparkle', 'heart'], dur: 1.8 }),
};
/** every id the table answers directly (picker order of the pack first) */
export const STICKER_IDS: readonly string[] = [...Object.keys(PACK_LOOKS), ...Object.keys(EMOTION_LOOKS)];

/** the look for a sticker id: the pack id, else an emotion name, else the line's own feeling (`hint`), else neutral. Never null. */
export function lookOf(id: string | undefined | null, hint?: Expr): Look {
  if (id && PACK_LOOKS[id]) return PACK_LOOKS[id];
  if (id && isSlot(id)) return EMOTION_LOOKS[id];
  return EMOTION_LOOKS[hint ?? 'neutral'];
}
/** a line with no sticker (a partner's scripted line, or an old message): the 2D mood rules pick the feeling, the marks of the mood add to the look */
export function lookOfText(text: string, id?: string | null): { look: Look; marks: MarkKind[] } {
  const p = renderPlan({ text, speaker: { id: 'x' } });
  const look = lookOf(id, p.expr);
  return { look, marks: id ? look.marks : [...new Set([...look.marks, ...p.marks])].slice(0, 2) };
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const bump = (t: number, a: number, d: number) => (t < 0 || t > a + d ? 0 : t < a ? ease(t / a) : 1 - ease((t - a) / d));
const scale3 = (p: Pose3, k: number): Pose3 => ({ x: p.x * k, y: p.y * k, rot: p.rot * k, sx: 1 + (p.sx - 1) * k, sy: 1 + (p.sy - 1) * k, pitch: p.pitch * k, yaw: p.yaw * k });

/** the body pose of a look `t` seconds after it began, in the 3D `extra` convention of Stage3d (y up; rot as the 2D chat). REST3 outside [0, dur]. `reduced`: a quarter of the motion, no spin. */
export function reactionAt(look: Look, t: number, reduced = false): Pose3 {
  const tt = t * look.speed; if (t < 0 || t > look.dur) return REST3;
  const fade = 1 - ease((t - (look.dur - 0.3)) / 0.3); // last 0.3 s: back to rest
  let p: Pose3 = REST3;
  switch (look.move) {
    case 'nod': p = nod3(tt, 1); break;
    case 'think': { const e = bump(tt, 0.35, look.dur - 0.7); p = { ...REST3, rot: 0.1 * e, yaw: -0.2 * e, pitch: -0.06 * e }; break; }
    case 'bigHop': { const b = Math.abs(Math.sin((Math.PI * tt) / 0.5)) * Math.exp(-tt * 0.7); p = { ...REST3, y: 0.16 * b, sy: 1 + 0.04 * b, rot: 0.08 * Math.sin(tt * 9) * Math.exp(-tt * 0.8), pitch: -0.08 * b }; break; }
    case 'burst': { const b = Math.abs(Math.sin((Math.PI * tt) / 0.36)) * Math.exp(-tt * 1.2); p = { ...REST3, y: 0.11 * b, sx: 1 + 0.05 * Math.sin(tt * 14) * b, sy: 1 + 0.04 * b, rot: 0.06 * Math.sin(tt * 12) * b }; break; }
    case 'spin': { const k = ease(Math.min(1, tt / 1.0)); p = { ...REST3, y: 0.07 * Math.sin(Math.PI * Math.min(1, tt / 1.0)), yaw: reduced ? 0 : Math.PI * 2 * k }; break; }
    case 'wave': p = { ...REST3, rot: 0.1 * Math.sin(tt * 8) * bump(tt, 0.2, look.dur - 0.4) }; break;
    default: { const m = motionAt(look.move as Motion, tt); p = { x: m.x, y: -m.y, rot: m.rot, sx: m.sx, sy: m.sy, pitch: 0, yaw: 0 }; }
  }
  // the 2D reactions carry no head motion: a held pitch / roll through the middle, and a head dip on a hop
  const hold = bump(t, 0.25, Math.max(0.1, look.dur - 0.55));
  p = { ...p, pitch: p.pitch + (look.pitch ?? 0) * hold, rot: p.rot + (look.roll ?? 0) * hold, yaw: look.move === 'spin' ? p.yaw : p.yaw };
  return scale3(p, look.intensity * (reduced ? 0.25 : 1) * fade);
}
/** the mouth state a look holds at `t` (null = the voice decides), and the loudness scale */
export function mouthAt(look: Look, t: number): { state: MouthState | null; amp: number } {
  const h = look.mouth.hold?.find((x) => t >= x.from && t < x.to);
  return { state: h?.state ?? null, amp: look.mouth.amp };
}
/** the marks of a look visible at `t`: each pops in (staggered 0.12 s), stays, and leaves 0.3 s before the look ends; k = 0..1 grow. `extraHold` keeps them while the line is still shown. */
export function marksAt(marks: MarkKind[], dur: number, t: number): { kind: MarkKind; k: number; i: number }[] {
  const out: { kind: MarkKind; k: number; i: number }[] = [];
  marks.forEach((kind, i) => { const a = 0.08 + i * 0.12; if (t < a || t > dur) return; const grow = Math.min(1, (t - a) / 0.18); const k = (1 + 0.25 * Math.sin(Math.min(1, grow) * Math.PI)) * Math.min(1, grow * 1.2) * (1 - ease((t - (dur - 0.3)) / 0.3)); out.push({ kind, k, i }); });
  return out;
}
/** the spec table as rows (docs + a test that every pack id and every emotion has a look) */
export function lookTable(): { id: string; ja: string; expr: Expr; move: Move; intensity: number; speed: number; amp: number; holds: number; marks: MarkKind[] }[] {
  return [...Object.values(PACK_LOOKS), ...Object.values(EMOTION_LOOKS)].map((l) => ({ id: l.id, ja: l.ja, expr: l.expr, move: l.move, intensity: l.intensity, speed: l.speed, amp: l.mouth.amp, holds: l.mouth.hold?.length ?? 0, marks: l.marks }));
}

/** the skeleton's one-shot emote clip (lib/animal3d-rig: nod / bounce / wave) that goes with a look's body move, or null (the body transforms of reactionAt carry the rest). The rig's `wave` emote raises the arm up and a little out (x -0.8, z 0.45) with the forearm waving: since the sleeve / armpit skin pass the sleeve follows the arm like a wing on every free-arm animal (it used to be a pure side raise to 2.5 rad = a flat cape, hence `bounce`); the sheep's arms are clasped in the mesh, it still bounces. */
export function rigEmoteOf(move: Move, animal = ''): 'nod' | 'bounce' | 'wave' | null {
  switch (move) {
    case 'nod': return 'nod';
    case 'hop': case 'bigHop': case 'burst': case 'jolt': return 'bounce';
    case 'wave': return animal === 'sheep' || LEGACY_SLEEVE_SKIN.includes(animal) ? 'bounce' : 'wave';
    default: return null;
  }
}
