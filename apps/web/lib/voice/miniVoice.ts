import { planMiniVoice, type MiniBlip, type MiniDial, type MiniPlan, type MiniTimbre, type MiniVoiceSpec, type MiniVowel, type TalkBeat } from '@obolo/shared';
import { playBuffer, type Clip } from './webVoice';
import { audioCtx, unlockAudio } from '@/lib/onboarding/audio';

/**
 * ミニ声 on the phone (client 2026-12-09; the plan: shared miniVoice.ts). The plan's blips are rendered here into one
 * sound, sample by sample — the same additive sound as scripts/voice-style-samples/babble.py (the samples the client
 * chose): harmonics of the pitch weighted by vowel formant peaks, a small consonant onset (a noise puff for s/sh/h, a
 * click for k/t/p, a nasal start for n/m), air for the airy animals, a soft low-pass for the woolly ones, and a short
 * room. Original sound design: no sample of anything. Nothing goes to a server — the receiver's phone makes it from the
 * words, so it costs nothing.
 */

/** the rendering rate: enough for the blips' top (about 8.6 kHz), half the work of 48 kHz */
export const MINI_RATE = 24000;

const FORMANTS: Record<MiniVowel, [number, number, number]> = {
  a: [850, 1350, 2900],
  i: [330, 2500, 3300],
  u: [380, 1300, 2600],
  e: [550, 2050, 3000],
  o: [520, 950, 2700],
  N: [300, 1100, 2500],
};
const BW = [90, 120, 200];

/** small seeded noise (the same message renders the same) */
function noiseOf(seed: number) {
  let a = seed >>> 0 || 7;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return ((a >>> 0) / 4294967296) * 2 - 1;
  };
}

function consonant(c: string, tm: MiniTimbre, rnd: () => number, sr: number): Float32Array | null {
  const k = c === 'y' ? c : c.replace(/y$/, '');
  if (['s', 'sh', 'ts', 'ch', 'z', 'j', 'f', 'h'].includes(k)) {
    const L = Math.floor((k === 's' || k === 'sh' ? 0.028 : 0.018) * sr);
    const x = new Float32Array(L);
    let prev = 0;
    let lp = 0;
    for (let i = 0; i < L; i++) {
      const n = rnd();
      // brighter puff for s / sh (a difference), duller for h / f (smoothed)
      const v = k === 'h' || k === 'f' ? (lp = lp * 0.8 + n * 0.2) * 2 : n - prev;
      prev = n;
      x[i] = 0.22 * tm.bright * v * (1 - (0.8 * i) / L);
    }
    return x;
  }
  if (['k', 't', 'p', 'g', 'd', 'b'].includes(k)) {
    const L = Math.floor(0.008 * sr);
    const x = new Float32Array(L);
    for (let i = 0; i < L; i++) x[i] = 0.45 * rnd() * Math.exp((-6 * i) / L);
    return x;
  }
  if (['n', 'm', 'r', 'w', 'y'].includes(k)) {
    const L = Math.floor(0.014 * sr);
    const x = new Float32Array(L);
    for (let i = 0; i < L; i++) x[i] = 0.18 * Math.sin((2 * Math.PI * 220 * i) / sr) * (1 - i / L);
    return x;
  }
  return null;
}

/** one blip, normalised to its amp (babble.py blip) */
function blip(b: MiniBlip, tm: MiniTimbre, rnd: () => number, sr: number): Float32Array {
  const n = Math.max(1, Math.floor(b.dur * sr));
  const sig = new Float32Array(n);
  if (b.kind === 'sigh') {
    // a sigh: soft air, falling (a band of noise, slow in and out)
    let lp = 0;
    let lp2 = 0;
    for (let i = 0; i < n; i++) {
      lp = lp * 0.7 + rnd() * 0.3;
      lp2 = lp2 * 0.97 + lp * 0.03;
      const env = Math.sin((Math.PI * i) / n) ** 1.5;
      sig[i] = (lp - lp2) * env;
    }
  } else {
    const F = FORMANTS[b.v].map((x) => x * tm.formant);
    const gains = [1, 0.7 * tm.bright, 0.35 * tm.bright];
    const wide = b.v === 'N' ? 1.6 : 1;
    const top = 6500 * tm.bright + 1500;
    // the harmonics' weights at the blip's start pitch (the glide is small: the weights hold)
    const ks: number[] = [];
    const ws: number[] = [];
    for (let k = 1; k * b.f0 < top && k < 60; k++) {
      const hz = k * b.f0;
      let w = 0.04 / k;
      for (let j = 0; j < 3; j++) w += Math.exp(-0.5 * ((hz - F[j]) / (BW[j] * wide)) ** 2) * gains[j];
      ks.push(k);
      ws.push(w / Math.sqrt(k));
    }
    let phase = 0;
    let lo = 0;
    let lo2 = 0;
    const breathy = b.kind === 'giggle' ? Math.max(0.12, tm.breath * 2) : tm.breath;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const f = (b.f0 * 0.97 + (b.f0End - b.f0 * 0.97) * (i / n)) * (1 + 0.012 * Math.sin(2 * Math.PI * 6.5 * t));
      phase += (2 * Math.PI * f) / sr;
      let s = 0;
      for (let h = 0; h < ks.length; h++) s += ws[h] * Math.sin(ks[h] * phase);
      if (breathy > 0) {
        // air in a soft band, following the voice
        const nz = rnd();
        lo = lo * 0.75 + nz * 0.25;
        lo2 = lo2 * 0.96 + lo * 0.04;
        s += breathy * 0.5 * (lo - lo2) * 4;
      }
      sig[i] = s;
    }
  }
  // envelope: quick attack, round decay (ん closes softer)
  const a = Math.floor(0.006 * sr);
  const rel = Math.floor(n * (b.v === 'N' ? 0.7 : 0.55));
  for (let i = 0; i < n; i++) {
    let e = i < a ? i / a : 1;
    if (i >= n - rel) e *= ((n - i) / rel) ** 1.6;
    sig[i] *= e;
  }
  // the consonant's onset
  const on = b.kind === 'blip' || b.kind === 'giggle' ? consonant(b.c, tm, rnd, sr) : null;
  if (on) {
    const m = Math.min(on.length, n);
    for (let i = 0; i < m; i++) sig[i] = sig[i] * (0.35 + (0.65 * i) / m) + on[i];
  }
  // woolly: a soft low-pass
  if (tm.warm > 0) {
    const k = Math.round(3 + 10 * tm.warm);
    let acc = 0;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      acc += sig[i] - (i >= k ? sig[i - k] : 0);
      out[i] = acc / k;
    }
    sig.set(out);
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(sig[i]));
  const g = b.amp / (peak || 1);
  for (let i = 0; i < n; i++) sig[i] *= g;
  return sig;
}

/** a small, soft room (a few combs and allpasses — cheap enough for a phone) */
function room(x: Float32Array, sr: number, wet = 0.16): Float32Array {
  const tail = Math.floor(0.45 * sr);
  const out = new Float32Array(x.length + tail);
  const combs = [0.0297, 0.0371, 0.0411, 0.0437].map((s) => ({ buf: new Float32Array(Math.floor(s * sr)), i: 0 }));
  const aps = [0.005, 0.0017].map((s) => ({ buf: new Float32Array(Math.floor(s * sr)), i: 0 }));
  for (let n = 0; n < out.length; n++) {
    const dry = n < x.length ? x[n] : 0;
    let w = 0;
    for (const c of combs) {
      const y = c.buf[c.i];
      c.buf[c.i] = dry + y * 0.72;
      c.i = (c.i + 1) % c.buf.length;
      w += y;
    }
    w /= combs.length;
    for (const a of aps) {
      const y = a.buf[a.i];
      const v = w + y * 0.5;
      a.buf[a.i] = v;
      a.i = (a.i + 1) % a.buf.length;
      w = y - v * 0.5;
    }
    out[n] = (1 - wet) * dry + wet * w;
  }
  return out;
}

/** the plan → one sound (mono samples at `sr`), peak 0.8 */
export function renderMiniVoice(plan: MiniPlan, sr = MINI_RATE, seed = 1): Float32Array {
  if (!plan.blips.length) return new Float32Array(0);
  const rnd = noiseOf(seed);
  const dry = new Float32Array(Math.ceil((plan.dur + 0.05) * sr));
  for (const b of plan.blips) {
    const s = blip(b, plan.timbre, rnd, sr);
    const at = Math.floor(b.t * sr);
    for (let i = 0; i < s.length && at + i < dry.length; i++) dry[at + i] += s[i];
  }
  const y = room(dry, sr);
  let peak = 0;
  for (let i = 0; i < y.length; i++) peak = Math.max(peak, Math.abs(y[i]));
  const g = 0.8 / (peak || 1);
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return y;
}

/** the plan and its sound for a message (kept: a line replayed is not rendered again) */
const made = new Map<string, { plan: MiniPlan; samples: Float32Array }>();
export function miniVoiceOf(text: string, spec: MiniVoiceSpec, beats: readonly TalkBeat[] = [], dial: MiniDial = 'normal') {
  const key = `${spec.animal}|${spec.pitch}|${spec.seed}|${dial}|${JSON.stringify(beats)}|${text}`;
  let m = made.get(key);
  if (!m) {
    const plan = planMiniVoice(text, spec, beats, dial);
    m = { plan, samples: renderMiniVoice(plan, MINI_RATE, spec.seed) };
    made.set(key, m);
    if (made.size > 60) made.delete(made.keys().next().value!);
  }
  return m;
}

/** plays a message's mini voice (stops whatever voice was playing — one voice at a time); null when it cannot sound */
export function playMiniVoice(text: string, spec: MiniVoiceSpec, beats: readonly TalkBeat[] = [], dial: MiniDial = 'normal', opts: { volume?: number } = {}): { plan: MiniPlan; clip: Clip | null } {
  const { plan, samples } = miniVoiceOf(text, spec, beats, dial);
  const c = unlockAudio() ?? audioCtx();
  if (!c || !samples.length || c.state !== 'running') return { plan, clip: null };
  const buf = c.createBuffer(1, samples.length, MINI_RATE);
  buf.getChannelData(0).set(samples);
  // ひかえめ also a little quieter
  return { plan, clip: playBuffer(buf, { volume: (opts.volume ?? 0.9) * (dial === 'calm' ? 0.75 : 1) }) };
}
