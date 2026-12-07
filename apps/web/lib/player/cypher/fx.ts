import { applyPreset, stretch, type VoicePreset } from './dsp';
import { envelope, phrasesOf, type Phrase } from './plan';

/**
 * One kororin's take made ready for the cypher, in one pure step (shared by the Web Worker, the main-thread fallback
 * and the demo renderer): sped up to the mode's tempo (pitch kept), run through its voice, and cut into phrases.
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
}

/** the time-compression is done on the dry take (cleaner than on the effected one) */
export function processTake(j: TakeJob): TakeReady {
  const fast = j.speed > 1.005 ? stretch(j.x, j.sr, 1 / j.speed) : j.x;
  const phrases = phrasesOf(envelope(fast, j.sr), 0.01, j.maxPhraseS);
  const [L, R] = applyPreset(fast, j.sr, j.preset, { rootHz: j.rootHz, scale: j.scale });
  return { L, R, phrases };
}
