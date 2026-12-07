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
  levelVoice(L, R, j.sr);
  return { L, R, phrases, voiced: vc.map((v) => v.voiced), curves: vc.map((v) => v.curve) };
}

/**
 * Every voice at the same LOUDNESS, with headroom (client 2026-12-07, demo 3: the voices came out of each preset
 * normalised to full-scale peaks, so beat + voice + effects summed over the master limiter and it squashed everything).
 * The level is set by the RMS of the voiced part (gated, so pauses don't count), then capped so no peak passes −2 dBFS.
 */
export const VOICE_RMS_DB = -17;
export const VOICE_PEAK_MAX = 0.79;
export function levelVoice(L: Float32Array, R: Float32Array, sr = 44100): number {
  const n = L.length;
  let peak = 0;
  for (let k = 0; k < n; k++) peak = Math.max(peak, Math.abs(L[k]), Math.abs(R[k]));
  if (peak < 1e-6) return 1;
  // 20 ms blocks; blocks quieter than 30 dB under the loudest are pauses
  const B = Math.max(64, Math.round(sr * 0.02));
  const blocks: number[] = [];
  for (let a = 0; a + B <= n; a += B) {
    let e = 0;
    for (let k = a; k < a + B; k++) e += (L[k] * L[k] + R[k] * R[k]) / 2;
    blocks.push(e / B);
  }
  const top = Math.max(...blocks, 1e-12);
  const live = blocks.filter((e) => e > top * 1e-3);
  const rms = Math.sqrt(live.reduce((s, e) => s + e, 0) / Math.max(1, live.length));
  const want = Math.pow(10, VOICE_RMS_DB / 20);
  const g = Math.min(want / Math.max(rms, 1e-9), VOICE_PEAK_MAX / peak);
  for (let k = 0; k < n; k++) {
    L[k] *= g;
    R[k] *= g;
  }
  return g;
}
