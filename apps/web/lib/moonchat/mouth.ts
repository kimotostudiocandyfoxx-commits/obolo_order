import { mouthAt, track, type LipTrack, type MouthPose, type Viseme } from '@/lib/rig/lipsync';

/**
 * The vector mouth's geometry for the flat chibi: lib/rig/lipsync gives the 8 viseme blend over time; this turns one pose into
 * a width and a height (both as a fraction of the painted smile's width) and an opening 0..1. Pure: the figure draws it, the tests check it.
 */
export type MouthShape = { w: number; h: number; open: number };
/** [width, height] of each viseme as a fraction of the painted smile's width */
export const VISEME_GEO: Record<Viseme, [number, number]> = {
  rest: [0.8, 0], m: [0.8, 0], i: [0.58, 0.1], e: [0.52, 0.19], a: [0.5, 0.36], o: [0.3, 0.34], u: [0.22, 0.22], wide: [0.74, 0.2],
};
const MAX_H = 0.36;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function shapeOf(p: MouthPose): MouthShape {
  const [wa, ha] = VISEME_GEO[p.a];
  const [wb, hb] = VISEME_GEO[p.b];
  const h = lerp(ha, hb, p.k) * p.amp;
  return { w: lerp(wa, wb, p.k), h, open: Math.max(0, Math.min(1, h / MAX_H)) };
}

/** a held shape (surprise keeps its 「お」 a moment after the words) */
export type MouthHold = { v: Viseme; amp: number; s: number };

export const CLOSED: MouthShape = { w: 0.8, h: 0, open: 0 };

/** the mouth at `t` seconds after the line began: the words' track, then the hold (if any), then closed */
export function mouthAtTime(tr: LipTrack | null, t: number, hold?: MouthHold | null): MouthShape {
  if (!tr || t < 0) return CLOSED;
  if (t <= tr.dur + 0.12) return shapeOf(mouthAt(tr, t));
  if (hold && t <= tr.dur + 0.12 + hold.s) {
    const k = Math.min(1, (t - tr.dur - 0.12) / 0.08);
    return shapeOf({ a: 'rest', b: hold.v, k, amp: hold.amp });
  }
  return CLOSED;
}

/** the line's speaking length in seconds (no voice yet: read at a lively pace, at most 6 s) */
export const speakSeconds = (text: string): number => Math.min(6, 0.45 + [...text].length * 0.16);

/** the track for one line; the seed keeps it the same on every phone */
export const lineTrack = (text: string, id: string, dur = speakSeconds(text)): LipTrack => track(text, dur, { seed: [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) });
