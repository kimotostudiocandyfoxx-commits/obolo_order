// Chat 3D spike: audio level -> mouth state. Pure state machine (testable without audio) + thin WebAudio adaptors.
// Input is one loudness number per frame (0..1, the mic meter's `level()` shape, or an AnalyserNode RMS). The machine normalises it by a slowly decaying peak (so a quiet and a loud speaker both use the whole range),
// smooths it (fast attack, slower release), and picks closed / small / wide with HYSTERESIS (the up threshold is higher than the down threshold) and a MIN HOLD per state (no flicker at 60 fps).
import type { MouthState } from './mouth';

export type LipsyncCfg = {
  /** level (normalised) above which closed -> small / small -> wide opens, and below which it closes again */
  smallUp: number; smallDown: number; wideUp: number; wideDown: number;
  /** minimum time a state stays before it may change (ms) */
  holdMs: number;
  /** below this raw level the signal is silence (noise gate) */
  gate: number;
  attack: number; release: number;
  /** peak follower decay per second */
  peakDecay: number;
};
export const LIPSYNC_DEFAULT: LipsyncCfg = { smallUp: 0.16, smallDown: 0.10, wideUp: 0.46, wideDown: 0.34, holdMs: 90, gate: 0.012, attack: 0.55, release: 0.2, peakDecay: 0.35 };

export class Lipsync {
  state: MouthState = 'closed';
  /** smoothed normalised level 0..1 (for the talk sway) */
  level = 0;
  private peak = 0.08; private since = 1e9;
  /** statistics for the lab: number of state changes */
  changes = 0;
  constructor(public cfg: LipsyncCfg = LIPSYNC_DEFAULT) {}
  /** feed one frame; dtMs = time since the last call; returns the new state ('smile' is never chosen here: emotes override) */
  feed(raw: number, dtMs: number): MouthState {
    const c = this.cfg; this.since += dtMs;
    const dt = dtMs / 1000; this.peak = Math.max(0.05, this.peak * Math.exp(-c.peakDecay * dt), raw);
    const n = raw < c.gate ? 0 : Math.min(1, raw / this.peak);
    const k = n > this.level ? c.attack : c.release; const kk = 1 - Math.pow(1 - k, dtMs / 16.7);
    this.level += (n - this.level) * kk;
    if (this.since < c.holdMs) return this.state;
    const l = this.level; let next = this.state;
    if (this.state === 'closed') { if (l > c.smallUp) next = l > c.wideUp ? 'wide' : 'small'; }
    else if (this.state === 'small') { if (l < c.smallDown) next = 'closed'; else if (l > c.wideUp) next = 'wide'; }
    else if (this.state === 'wide') { if (l < c.smallDown) next = 'closed'; else if (l < c.wideDown) next = 'small'; }
    if (next !== this.state) { this.state = next; this.since = 0; this.changes++; }
    return this.state;
  }
  reset() { this.state = 'closed'; this.level = 0; this.since = 1e9; }
}

/** RMS 0..1 of an AnalyserNode (time-domain), e.g. the page's analyser on a voice message or the mic */
export function analyserLevel(an: AnalyserNode, buf?: Float32Array<ArrayBuffer>): number {
  const b = buf ?? new Float32Array(an.fftSize); an.getFloatTimeDomainData(b); let s = 0; for (let i = 0; i < b.length; i++) s += b[i] * b[i];
  return Math.sqrt(s / b.length);
}

/** a test voice: a sawtooth "glottal" source through two band-pass formants, gain-shaped into syllables (about 4 per second, words of 2-4 syllables, pauses between, a few loud accents).
 * Not real speech (no recorded speech is available offline); its envelope has the statistics of speech that matter to a level-driven mouth: bursts, gaps, different loudness. */
export type TestVoice = { ctx: BaseAudioContext; analyser: AnalyserNode; start(): void; stop(): void; /** scheduled syllable envelope as [startSec, durSec, amp][] (for reference/plots) */ plan: [number, number, number][] };
export function planSyllables(seconds: number, seed = 7): [number, number, number][] {
  let s = seed >>> 0; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const out: [number, number, number][] = []; let t = 0.15;
  while (t < seconds) { const n = 2 + Math.floor(rnd() * 3); for (let i = 0; i < n && t < seconds; i++) { const dur = 0.11 + rnd() * 0.08, amp = 0.25 + rnd() * 0.75 * (i === 0 ? 1 : 0.8); out.push([t, dur, amp]); t += dur + 0.03 + rnd() * 0.05; } t += 0.18 + rnd() * 0.35; }
  return out;
}
export function makeTestVoice(ctx: BaseAudioContext, seconds: number, opts: { connectOut?: boolean; seed?: number } = {}): TestVoice {
  const plan = planSyllables(seconds, opts.seed);
  const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 150;
  const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 700; f1.Q.value = 4; const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1500; f2.Q.value = 5;
  const sum = ctx.createGain(); const env = ctx.createGain(); env.gain.value = 0; const an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0;
  osc.connect(f1); osc.connect(f2); f1.connect(sum); f2.connect(sum); sum.connect(env); env.connect(an); if (opts.connectOut) env.connect(ctx.destination);
  const t0 = ctx.currentTime + 0.05;
  for (const [t, d, a] of plan) { const g = env.gain; g.setValueAtTime(0, t0 + t); g.linearRampToValueAtTime(a * 0.9, t0 + t + 0.03); g.setValueAtTime(a * 0.9, t0 + t + d - 0.04); g.linearRampToValueAtTime(0, t0 + t + d); osc.frequency.setValueAtTime(130 + a * 60, t0 + t); }
  return { ctx, analyser: an, plan, start() { osc.start(t0); osc.stop(t0 + seconds + 0.5); }, stop() { try { osc.stop(); } catch { /* already stopped */ } } };
}

/** the gain envelope makeTestVoice schedules, evaluated analytically at time t (s): lets the lab and the tests drive the mouth deterministically (no audio device, frame-stepped video) with the same shape the AnalyserNode sees. Returns an RMS-like 0..~0.3 level. */
export function envAt(plan: [number, number, number][], t: number): number {
  for (const [s, d, a] of plan) { if (t < s) break; if (t < s + d) { const k = Math.min(1, (t - s) / 0.03, (s + d - t) / 0.04); return 0.3 * a * 0.9 * Math.max(0, k); } }
  return 0;
}

/** the 2D chat's text-driven mouth (lib/moonchat/mouth.ts shapeOf: `open` 0..1) as a 3D mouth state, so text messages without audio can drive the same decal: lineTrack(text) -> mouthAtTime(t).open -> stateFromOpen */
export const stateFromOpen = (open: number): MouthState => (open < 0.12 ? 'closed' : open < 0.55 ? 'small' : 'wide');
