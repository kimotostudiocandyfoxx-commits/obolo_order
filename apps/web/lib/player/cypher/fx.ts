import { applyPreset, stretch, type VoicePreset } from './dsp';
import { envelope, phrasesOf, voicedCurve, type Phrase } from './plan';

/**
 * One kororin's take made ready for the cypher, in one pure step (shared by the Web Worker, the main-thread fallback
 * and the demo renderer): sped up to the mode's tempo (pitch kept), run through its voice, and cut into phrases — each
 * phrase with its voiced seconds and "words said" curve, so the on-screen caption follows what is heard.
 */
export interface TakeJob {
  x: Float32Array;
  sr: number;
  preset: VoicePreset;
  rootHz: number;
  scale: readonly number[];
  /** the mode's rap speed (1.22 = 22 % faster) */
  speed: number;
  /** the longest phrase, seconds (about a bar) */
  maxPhraseS: number;
}

export interface TakeReady {
  L: Float32Array;
  R: Float32Array;
  phrases: Phrase[];
  /** per phrase: how long it actually sounds (seconds) — the caption's words are shared out by this */
  voiced: number[];
  /** per phrase: the share of its words heard at each step of its length (plan.ts voicedCurve) */
  curves: number[][];
}

const HOP_S = 0.01;

/** the time-compression is done on the dry take (cleaner than on the effected one) */
export function processTake(j: TakeJob): TakeReady {
  const fast = j.speed > 1.005 ? stretch(j.x, j.sr, 1 / j.speed) : j.x;
  const env = envelope(fast, j.sr, HOP_S);
  const phrases = phrasesOf(env, HOP_S, j.maxPhraseS);
  const vc = phrases.map((p) => voicedCurve(env, HOP_S, p));
  const [L, R] = applyPreset(fast, j.sr, j.preset, { rootHz: j.rootHz, scale: j.scale });
  return { L, R, phrases, voiced: vc.map((v) => v.voiced), curves: vc.map((v) => v.curve) };
}
