// Chat stage: the partner's line in the message window. Typewriter timing (skippable) and the mouth level for the line, derived from the text itself
// (a message without audio talks too, as in the chat3d spike). Pure.
export const TYPE = { msPerChar: 55, pauseMs: 220, tail: 0.5 } as const;
const PAUSE = /[、。，．,.!?！？…]/;
const SKIPCH = /[\s]/;

export type SpeechPlan = { chars: string[]; /** time each char appears (s) */ at: number[]; seconds: number };
export function planSpeech(text: string, msPerChar: number = TYPE.msPerChar): SpeechPlan {
  const chars = [...text]; const at: number[] = []; let t = 0.12;
  for (const c of chars) { at.push(t); t += (SKIPCH.test(c) ? 0 : msPerChar) / 1000 + (PAUSE.test(c) ? TYPE.pauseMs / 1000 : 0); }
  return { chars, at, seconds: t + TYPE.tail };
}
/** how many chars show at time t (instant = reduced motion or skipped) */
export function shownAt(p: SpeechPlan, t: number, instant = false): number { if (instant) return p.chars.length; let n = 0; while (n < p.at.length && p.at[n] <= t) n++; return n; }
/** mouth loudness 0..1 while the chars appear: a syllable bump per char, silent on pauses and after the last char */
export function speechLevel(p: SpeechPlan, t: number): number {
  const n = shownAt(p, t); if (n === 0 || n >= p.chars.length && t > p.at[p.at.length - 1] + 0.25) return 0;
  const c = p.chars[n - 1]; if (PAUSE.test(c) || SKIPCH.test(c)) return 0;
  const x = t - p.at[n - 1]; const acc = (n * 7) % 5 === 0 ? 1 : 0.62 + 0.1 * ((n * 3) % 4);
  return Math.max(0, acc * Math.sin(Math.min(1, x / 0.07) * Math.PI * 0.5) * Math.exp(-Math.max(0, x - 0.05) / 0.11));
}
