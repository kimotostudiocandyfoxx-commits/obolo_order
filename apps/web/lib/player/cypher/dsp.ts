/**
 * Saturn サイファーモード (client 2026-12-07): the voice effects, all on the phone, once per clip and mode, cached.
 *
 * Why here and not on a server: every effect the modes need is cheap enough on plain Float32Arrays — a 6 s take
 * renders in well under 100 ms on a phone — so it costs no mana, needs no upload, and works the moment the beat is
 * picked. (The server option, ffmpeg's rubberband, sounds about the same for the rapper's lower voice but needs a
 * round trip per clip and mode; see docs/show-modes/beat-spec.md for the comparison and the samples.)
 *
 *  - pitch:   pitch-synchronous overlap-add (PSOLA): grains cut around each pitch peak are laid at the new period, so
 *             the pitch moves but the voice (its formants) and its length stay — a lower voice, not a slowed tape
 *  - autotune: the same PSOLA, each frame's target the nearest note of the beat's scale, retuned almost instantly —
 *             the hard, robotic snap that emo/trap songs use on purpose
 *  - stretch: WSOLA time-stretch (pitch kept) for the small fits to the bar (±8 % at most)
 *  - colour:  biquad EQ, a compressor, tanh saturation, a doubler, a small reverb and a lo-fi crush
 * Everything is pure (no DOM), so the same code renders the samples in Node (scripts/show-modes/render-samples.ts).
 */

export type Stereo = [Float32Array, Float32Array];

// --- pitch analysis ------------------------------------------------------------------------------------------------

export interface PitchTrack {
  /** frame hop in samples */
  hop: number;
  /** f0 in Hz per frame, 0 = unvoiced / quiet */
  f0: Float32Array;
  /** loudness per frame */
  rms: Float32Array;
}

/** YIN-style pitch (cumulative mean normalised difference) every `hop` samples, on a 4× smaller copy. */
export function pitchTrack(x: Float32Array, sr: number, o: { hop?: number; minHz?: number; maxHz?: number } = {}): PitchTrack {
  const hop = o.hop ?? Math.round(sr / 100);
  const dec = 4;
  const d = new Float32Array(Math.floor(x.length / dec));
  for (let k = 0; k < d.length; k++) {
    let s = 0;
    for (let j = 0; j < dec; j++) s += x[k * dec + j];
    d[k] = s / dec;
  }
  const dsr = sr / dec;
  const minLag = Math.max(2, Math.floor(dsr / (o.maxHz ?? 800)));
  const maxLag = Math.ceil(dsr / (o.minHz ?? 65));
  const W = maxLag + 8;
  const n = Math.max(0, Math.floor((x.length - hop) / hop) + 1);
  const f0 = new Float32Array(n);
  const rms = new Float32Array(n);
  let peak = 0;
  for (let k = 0; k < x.length; k++) peak = Math.max(peak, Math.abs(x[k]));
  const diff = new Float32Array(maxLag + 1);
  for (let fi = 0; fi < n; fi++) {
    const at = fi * hop;
    let e = 0;
    const end = Math.min(x.length, at + hop * 2);
    for (let k = at; k < end; k++) e += x[k] * x[k];
    rms[fi] = Math.sqrt(e / Math.max(1, end - at));
    const c = Math.floor(at / dec);
    if (rms[fi] < peak * 0.03 || c + W + maxLag >= d.length) continue;
    diff[0] = 1;
    let run = 0;
    let lag = -1;
    for (let t = 1; t <= maxLag; t++) {
      let s = 0;
      for (let k = 0; k < W; k++) {
        const v = d[c + k] - d[c + k + t];
        s += v * v;
      }
      run += s;
      diff[t] = run > 0 ? (s * t) / run : 1;
    }
    for (let t = minLag; t <= maxLag; t++) {
      if (diff[t] < 0.15) {
        while (t + 1 <= maxLag && diff[t + 1] < diff[t]) t++;
        lag = t;
        break;
      }
    }
    if (lag < 0) continue;
    // parabolic refinement
    const a = diff[lag - 1] ?? diff[lag];
    const b = diff[lag];
    const cc = diff[lag + 1] ?? diff[lag];
    const den = a - 2 * b + cc;
    const fine = den !== 0 ? lag + (0.5 * (a - cc)) / den : lag;
    f0[fi] = dsr / fine;
  }
  // single-frame octave slips and lone voiced frames
  for (let k = 1; k < n - 1; k++) {
    const [a, b, c] = [f0[k - 1], f0[k], f0[k + 1]];
    if (a && b && c && Math.abs(Math.log2(b / Math.sqrt(a * c))) > 0.6) f0[k] = Math.sqrt(a * c);
    if (b && !a && !c) f0[k] = 0;
  }
  return { hop, f0, rms };
}

// --- PSOLA ---------------------------------------------------------------------------------------------------------

/**
 * Pitch-synchronous overlap-add. `ratio(frame, f0)` is the pitch factor for a voiced frame (1 = unchanged). Unvoiced
 * parts are copied grain by grain at their own pace (consonants and breaths stay as they were). Length is kept.
 */
export function psola(x: Float32Array, sr: number, track: PitchTrack, ratio: (frame: number, f0: number) => number): Float32Array {
  const out = new Float32Array(x.length);
  const norm = new Float32Array(x.length);
  const { hop, f0 } = track;
  const unvoicedT = Math.round(sr * 0.006);
  const hzAt = (pos: number) => f0[Math.max(0, Math.min(f0.length - 1, Math.floor(pos / hop)))] ?? 0;
  // the analysis marks, once: one per pitch period, each the waveform's peak a period after the last (so consecutive
  // grains come from consecutive pulses, never re-picked); a fixed short step through unvoiced parts
  const marks: number[] = [];
  for (let m = 0; m < x.length; ) {
    const hz = hzAt(m);
    if (hz > 0) {
      const T = sr / hz;
      const prev = marks[marks.length - 1];
      const guess = prev !== undefined && hzAt(prev) > 0 ? Math.round(prev + T) : m;
      const at = peakNear(x, Math.min(x.length - 1, guess), Math.max(2, Math.floor(prev !== undefined && hzAt(prev) > 0 ? T * 0.2 : T / 2)));
      marks.push(Math.max(at, (prev ?? -1) + 1));
      m = marks[marks.length - 1] + Math.max(8, Math.round(T * 0.8));
    } else {
      marks.push(m);
      m += unvoicedT;
    }
  }
  let mi = 0;
  let o = marks.length ? marks[0] : 0; // output mark
  while (o < x.length && marks.length) {
    const fi = Math.min(f0.length - 1, Math.floor(o / hop));
    const hz = fi >= 0 ? f0[fi] : 0;
    const voiced = hz > 0;
    // the analysis grain: the mark nearest the same time in the input (length is kept)
    while (mi + 1 < marks.length && Math.abs(marks[mi + 1] - o) <= Math.abs(marks[mi] - o)) mi++;
    const centre = marks[mi];
    // the period as the marks really are (pulse to pulse), kept near the tracker's
    const est = voiced ? sr / hz : unvoicedT;
    const local = voiced && mi + 1 < marks.length ? marks[mi + 1] - marks[mi] : est;
    const tIn = voiced && local > est * 0.7 && local < est * 1.4 ? local : est;
    const r = voiced ? Math.max(0.25, Math.min(4, ratio(fi, hz))) : 1;
    const tOut = tIn / r;
    const half = Math.max(8, Math.floor(tIn));
    for (let k = -half; k < half; k++) {
      const i = centre + k;
      const j = o + k;
      if (i < 0 || i >= x.length || j < 0 || j >= out.length) continue;
      const w = 0.5 + 0.5 * Math.cos((Math.PI * k) / half);
      out[j] += x[i] * w;
      norm[j] += w;
    }
    o += Math.max(8, Math.round(tOut));
  }
  for (let k = 0; k < out.length; k++) if (norm[k] > 1e-3) out[k] /= Math.max(1, norm[k]);
  return out;
}

function peakNear(x: Float32Array, at: number, half: number): number {
  let best = at;
  let v = -Infinity;
  const a = Math.max(0, at - half);
  const b = Math.min(x.length, at + half);
  // the positive peak (one polarity, so every grain is cut at the same point of its pulse)
  for (let k = a; k < b; k++)
    if (x[k] > v) {
      v = x[k];
      best = k;
    }
  return best;
}

/** a constant pitch shift by `semitones`, formants kept */
export function pitchShift(x: Float32Array, sr: number, semitones: number, track = pitchTrack(x, sr)): Float32Array {
  if (!semitones) return x.slice();
  const r = Math.pow(2, semitones / 12);
  return psola(x, sr, track, () => r);
}

/** scale degrees (semitones from the root) the autotune snaps to */
export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  minorPenta: [0, 3, 5, 7, 10],
  majorPenta: [0, 2, 4, 7, 9],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
} as const;
export type ScaleName = keyof typeof SCALES;

/** the nearest scale note to `hz` (rootHz: any octave of the key's root) */
export function snapToScale(hz: number, rootHz: number, scale: readonly number[]): number {
  const semis = 12 * Math.log2(hz / rootHz);
  const oct = Math.floor(semis / 12);
  let best = 0;
  let dist = Infinity;
  for (const o of [oct - 1, oct, oct + 1])
    for (const s of scale) {
      const cand = o * 12 + s;
      const dd = Math.abs(cand - semis);
      if (dd < dist) {
        dist = dd;
        best = cand;
      }
    }
  return rootHz * Math.pow(2, best / 12);
}

/**
 * Autotune: shift by `semitones`, then snap every voiced frame to the scale. `retune` (0..1) is how much of the way to
 * the note each frame moves (1 = instant, the hard robotic snap).
 */
export function autotune(x: Float32Array, sr: number, o: { rootHz: number; scale: readonly number[]; semitones?: number; retune?: number }): Float32Array {
  const track = pitchTrack(x, sr);
  const shift = Math.pow(2, (o.semitones ?? 0) / 12);
  const retune = o.retune ?? 0.9;
  let last = 0;
  // hold a note across tiny wobbles: switch only when the new note is clearly nearer
  const targets = new Float32Array(track.f0.length);
  for (let k = 0; k < track.f0.length; k++) {
    const hz = track.f0[k];
    if (!hz) {
      last = 0;
      continue;
    }
    const want = snapToScale(hz * shift, o.rootHz, o.scale);
    if (last && Math.abs(12 * Math.log2((hz * shift) / last)) < 0.65) targets[k] = last;
    else targets[k] = last = want;
  }
  return psola(x, sr, track, (fi, hz) => {
    const t = targets[fi] || hz * shift;
    const full = t / hz;
    return Math.pow(full, retune) * Math.pow(shift, 1 - retune);
  });
}

// --- WSOLA time-stretch ---------------------------------------------------------------------------------------------

/** time-stretch by `factor` (>1 = longer), pitch kept. Meant for small fits (0.85..1.15). */
export function stretch(x: Float32Array, sr: number, factor: number): Float32Array {
  if (Math.abs(factor - 1) < 0.003) return x.slice();
  const N = Math.round(sr * 0.04) & ~1; // 40 ms frames
  const Hs = N / 2;
  const Ha = Hs / factor;
  const tol = Math.round(sr * 0.008);
  const outLen = Math.round(x.length * factor);
  const out = new Float32Array(outLen + N);
  const norm = new Float32Array(outLen + N);
  const win = new Float32Array(N);
  for (let k = 0; k < N; k++) win[k] = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / N);
  let prev = 0; // input position of the last grain
  for (let s = 0, m = 0; s < outLen; s += Hs, m++) {
    const nominal = Math.round(m * Ha);
    let best = nominal;
    if (m > 0) {
      // the grain that best continues the last one (its natural next half)
      const nat = prev + Hs;
      let bestC = -Infinity;
      for (let d = -tol; d <= tol; d += 2) {
        const cand = nominal + d;
        if (cand < 0 || cand + Hs >= x.length || nat + Hs >= x.length) continue;
        let c = 0;
        for (let k = 0; k < Hs; k += 2) c += x[cand + k] * x[nat + k];
        if (c > bestC) {
          bestC = c;
          best = cand;
        }
      }
    }
    prev = best;
    for (let k = 0; k < N; k++) {
      const i = best + k;
      if (i >= x.length) break;
      out[s + k] += x[i] * win[k];
      norm[s + k] += win[k];
    }
  }
  const y = new Float32Array(outLen);
  for (let k = 0; k < outLen; k++) y[k] = norm[k] > 1e-3 ? out[k] / norm[k] : 0;
  return y;
}

// --- colour --------------------------------------------------------------------------------------------------------

type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };

/** RBJ cookbook biquads */
export function biquad(type: 'lowpass' | 'highpass' | 'peak' | 'lowshelf' | 'highshelf' | 'bandpass', sr: number, hz: number, q = 0.707, gainDb = 0): Biquad {
  const A = Math.pow(10, gainDb / 40);
  const w = (2 * Math.PI * Math.min(hz, sr * 0.45)) / sr;
  const cs = Math.cos(w);
  const sn = Math.sin(w);
  const al = sn / (2 * q);
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  switch (type) {
    case 'lowpass':
      [b0, b1, b2, a0, a1, a2] = [(1 - cs) / 2, 1 - cs, (1 - cs) / 2, 1 + al, -2 * cs, 1 - al];
      break;
    case 'highpass':
      [b0, b1, b2, a0, a1, a2] = [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2, 1 + al, -2 * cs, 1 - al];
      break;
    case 'bandpass':
      [b0, b1, b2, a0, a1, a2] = [al, 0, -al, 1 + al, -2 * cs, 1 - al];
      break;
    case 'peak':
      [b0, b1, b2, a0, a1, a2] = [1 + al * A, -2 * cs, 1 - al * A, 1 + al / A, -2 * cs, 1 - al / A];
      break;
    case 'lowshelf': {
      const s = 2 * Math.sqrt(A) * al;
      [b0, b1, b2, a0, a1, a2] = [A * (A + 1 - (A - 1) * cs + s), 2 * A * (A - 1 - (A + 1) * cs), A * (A + 1 - (A - 1) * cs - s), A + 1 + (A - 1) * cs + s, -2 * (A - 1 + (A + 1) * cs), A + 1 + (A - 1) * cs - s];
      break;
    }
    case 'highshelf': {
      const s = 2 * Math.sqrt(A) * al;
      [b0, b1, b2, a0, a1, a2] = [A * (A + 1 + (A - 1) * cs + s), -2 * A * (A - 1 + (A + 1) * cs), A * (A + 1 + (A - 1) * cs - s), A + 1 - (A - 1) * cs + s, 2 * (A - 1 - (A + 1) * cs), A + 1 - (A - 1) * cs - s];
      break;
    }
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

export function filter(x: Float32Array, f: Biquad): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let k = 0; k < x.length; k++) {
    const v = f.b0 * x[k] + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1;
    x1 = x[k];
    y2 = y1;
    y1 = v;
    y[k] = v;
  }
  return y;
}

/** feed-forward compressor (peak follower) with makeup gain */
export function compress(x: Float32Array, sr: number, o: { thresholdDb: number; ratio: number; attackMs?: number; releaseMs?: number; makeupDb?: number }): Float32Array {
  const at = Math.exp(-1 / ((sr * (o.attackMs ?? 5)) / 1000));
  const rl = Math.exp(-1 / ((sr * (o.releaseMs ?? 120)) / 1000));
  const mk = Math.pow(10, (o.makeupDb ?? 0) / 20);
  const y = new Float32Array(x.length);
  let env = 0;
  for (let k = 0; k < x.length; k++) {
    const a = Math.abs(x[k]);
    env = a > env ? at * env + (1 - at) * a : rl * env + (1 - rl) * a;
    const db = 20 * Math.log10(env + 1e-9);
    const over = db - o.thresholdDb;
    const gDb = over > 0 ? -over * (1 - 1 / o.ratio) : 0;
    y[k] = x[k] * Math.pow(10, gDb / 20) * mk;
  }
  return y;
}

/** soft tanh saturation, `drive` ≥ 1, level-matched */
export function saturate(x: Float32Array, drive: number, mix = 1): Float32Array {
  const y = new Float32Array(x.length);
  const n = Math.tanh(drive);
  for (let k = 0; k < x.length; k++) y[k] = (1 - mix) * x[k] + (mix * Math.tanh(x[k] * drive)) / n;
  return y;
}

/** lo-fi: fewer bits and a sample-and-hold to a lower rate */
export function crush(x: Float32Array, bits: number, hold: number): Float32Array {
  const y = new Float32Array(x.length);
  const q = Math.pow(2, bits - 1);
  let v = 0;
  for (let k = 0; k < x.length; k++) {
    if (k % hold === 0) v = Math.round(x[k] * q) / q;
    y[k] = v;
  }
  return y;
}

function delayed(x: Float32Array, samples: number, gain: number): Float32Array {
  const y = new Float32Array(x.length);
  for (let k = samples; k < x.length; k++) y[k] = x[k - samples] * gain;
  return y;
}

/** a small Schroeder/Freeverb-style room, returns the wet stereo signal */
export function reverb(x: Float32Array, sr: number, o: { size?: number; damp?: number } = {}): Stereo {
  const size = o.size ?? 0.8;
  const damp = o.damp ?? 0.35;
  const s = sr / 44100;
  const combsL = [1116, 1188, 1277, 1356].map((t) => Math.round(t * s));
  const combsR = combsL.map((t) => t + Math.round(23 * s));
  const aps = [556, 441].map((t) => Math.round(t * s));
  const tail = Math.round(sr * 1.2);
  const run = (lens: number[]) => {
    const n = x.length + tail;
    const out = new Float32Array(n);
    for (const len of lens) {
      const buf = new Float32Array(len);
      let idx = 0;
      let lp = 0;
      for (let k = 0; k < n; k++) {
        const v = buf[idx];
        lp = v * (1 - damp) + lp * damp;
        buf[idx] = (k < x.length ? x[k] : 0) + lp * size * 0.84;
        out[k] += v;
        idx = (idx + 1) % len;
      }
    }
    for (const len of aps) {
      const buf = new Float32Array(len);
      let idx = 0;
      for (let k = 0; k < n; k++) {
        const b = buf[idx];
        const v = out[k];
        buf[idx] = v + b * 0.5;
        out[k] = b - v;
        idx = (idx + 1) % len;
      }
    }
    for (let k = 0; k < n; k++) out[k] *= 0.06;
    return out;
  };
  return [run(combsL), run(combsR)];
}

/** peak-normalise (to `peak`) */
export function normalise(x: Float32Array, peak = 0.89): Float32Array {
  let m = 0;
  for (let k = 0; k < x.length; k++) m = Math.max(m, Math.abs(x[k]));
  if (m < 1e-6) return x;
  const g = peak / m;
  const y = new Float32Array(x.length);
  for (let k = 0; k < x.length; k++) y[k] = x[k] * g;
  return y;
}

function mixInto(dst: Float32Array, src: Float32Array, gain = 1, at = 0) {
  const n = Math.min(src.length, dst.length - at);
  for (let k = 0; k < n; k++) dst[at + k] += src[k] * gain;
}

// --- the presets ---------------------------------------------------------------------------------------------------

export type VoicePreset = 'rapper' | 'deep' | 'anon' | 'phone' | 'grit' | 'slap' | 'robot' | 'emo' | 'hype' | 'chill' | 'dry';

/** the presets' names in the app (the ON MIC line shows which voice a kororin got) */
export const PRESET_LABEL: Record<VoicePreset, string> = {
  rapper: 'ロー',
  deep: 'ダーク',
  anon: '匿名ボイス',
  phone: 'テレフォン',
  grit: 'ダブル歪み',
  slap: 'スラップエコー',
  robot: 'ロボ',
  emo: 'オートチューン',
  hype: 'キラキラダブル',
  chill: 'ローファイ',
  dry: 'そのまま',
};

/** pitch AND formants moved together (the tape / "anonymous witness" sound): stretch, then resample back */
export function tapeShift(x: Float32Array, sr: number, semitones: number): Float32Array {
  const r = Math.pow(2, semitones / 12);
  const long = stretch(x, sr, r);
  const n = Math.round(long.length / r);
  const y = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const p = k * r;
    const i = Math.floor(p);
    const f = p - i;
    y[k] = (long[i] ?? 0) * (1 - f) + (long[i + 1] ?? 0) * f;
  }
  return y;
}

/** a robot: every voiced frame held on one note of the key (the monotone vocoder feel), with a light ring modulator */
export function robot(x: Float32Array, sr: number, noteHz: number): Float32Array {
  const track = pitchTrack(x, sr);
  const y = psola(x, sr, track, (_, hz) => {
    // the key's note nearest the voice's own octave
    const oct = Math.round(Math.log2(hz / noteHz));
    return (noteHz * Math.pow(2, oct)) / hz;
  });
  for (let k = 0; k < y.length; k++) y[k] *= 0.85 + 0.15 * Math.sin((2 * Math.PI * 55 * k) / sr);
  return y;
}

export interface PresetOptions {
  /** the beat's key root (any octave) for the autotune */
  rootHz?: number;
  scale?: readonly number[];
}

/**
 * One take through a mode's voice. Returns stereo, a little longer than the input when the preset has a tail
 * (reverb / doubler), at the same sample rate.
 */
export function applyPreset(x: Float32Array, sr: number, preset: VoicePreset, o: PresetOptions = {}): Stereo {
  const tailPad = Math.round(sr * (preset === 'chill' ? 1.2 : preset === 'emo' ? 0.9 : 0.15));
  const pad = (v: Float32Array) => {
    const y = new Float32Array(v.length + tailPad);
    y.set(v);
    return y;
  };
  let v = filter(x, biquad('highpass', sr, 90));
  switch (preset) {
    case 'rapper': {
      // lower and chesty, pushed and a little gritty
      // demo 1: milder (-2.5 st, light grit) so the words stay clear
      v = pitchShift(v, sr, -2.5);
      v = filter(v, biquad('lowshelf', sr, 180, 0.7, 2.5));
      v = filter(v, biquad('peak', sr, 2800, 1, 3));
      // demo 3: lighter compression and grit (they added harshness and squashed the words)
      v = compress(v, sr, { thresholdDb: -20, ratio: 3, attackMs: 5, releaseMs: 120, makeupDb: 4 });
      v = saturate(v, 1.2, 0.15);
      v = normalise(v);
      const d = pad(v);
      return [d, d.slice()];
    }
    case 'deep': {
      // very low, the formants down too: a dark, masked voice
      // demo 1: -3 instead of -5 (the formants down too far smeared the words), a presence lift to keep them
      v = tapeShift(v, sr, -3);
      v = filter(v, biquad('lowshelf', sr, 150, 0.7, 1.5));
      v = filter(v, biquad('peak', sr, 3000, 1, 3));
      v = compress(v, sr, { thresholdDb: -20, ratio: 3, makeupDb: 4 });
      v = saturate(v, 1.15, 0.12);
      v = normalise(v);
      const d = pad(v);
      return [d, d.slice()];
    }
    case 'anon': {
      // high and squeaky, formants up: the "anonymous" tape voice
      v = tapeShift(v, sr, 3.5);
      v = filter(v, biquad('highpass', sr, 160));
      v = compress(v, sr, { thresholdDb: -22, ratio: 4, makeupDb: 5 });
      v = normalise(v);
      const d = pad(v);
      return [d, d.slice()];
    }
    case 'phone': {
      // a call over a cheap line: band-limited, crunchy
      // demo 1: a wider band, lighter crunch and a little of the clean voice under it (the words carry)
      const clean = v;
      v = filter(v, biquad('highpass', sr, 350, 0.9));
      v = filter(v, biquad('lowpass', sr, 3800, 0.9));
      v = filter(v, biquad('peak', sr, 1600, 1.2, 4));
      v = compress(v, sr, { thresholdDb: -22, ratio: 4, attackMs: 3, makeupDb: 5 });
      v = saturate(v, 1.4, 0.25);
      v = normalise(v, 0.8);
      mixInto(v, normalise(compress(clean, sr, { thresholdDb: -22, ratio: 3, makeupDb: 3 }), 0.8), 0.42);
      v = normalise(v, 0.8);
      const d = pad(v);
      return [d, d.slice()];
    }
    case 'grit': {
      // distorted and doubled hard left / right
      v = compress(v, sr, { thresholdDb: -22, ratio: 3.5, attackMs: 3, makeupDb: 5 });
      v = saturate(v, 1.6, 0.25);
      v = filter(v, biquad('lowpass', sr, 7000, 0.7));
      v = normalise(v, 0.8);
      const track = pitchTrack(v, sr);
      const up = psola(v, sr, track, () => Math.pow(2, 0.12 / 12));
      const dry = pad(v);
      const L = new Float32Array(dry.length);
      const R = new Float32Array(dry.length);
      // demo 1: the main voice in both ears, the double quieter (one clear voice, a thick edge)
      mixInto(L, dry, 0.9);
      mixInto(R, dry, 0.6);
      mixInto(R, delayed(pad(up), Math.round(sr * 0.022), 0.5));
      mixInto(L, delayed(pad(up), Math.round(sr * 0.016), 0.2));
      return [normalise(L), normalise(R)];
    }
    case 'slap': {
      // a dry voice with a quick slapback echo (the old-school rap room)
      v = filter(v, biquad('peak', sr, 2500, 1, 3));
      v = compress(v, sr, { thresholdDb: -20, ratio: 3, makeupDb: 4 });
      v = saturate(v, 1.2, 0.15);
      v = normalise(v, 0.8);
      const dry = pad(v);
      const L = new Float32Array(dry.length);
      const R = new Float32Array(dry.length);
      mixInto(L, dry);
      mixInto(R, dry);
      mixInto(L, delayed(dry, Math.round(sr * 0.105), 0.28));
      mixInto(R, delayed(dry, Math.round(sr * 0.118), 0.28));
      mixInto(L, delayed(dry, Math.round(sr * 0.21), 0.1));
      mixInto(R, delayed(dry, Math.round(sr * 0.236), 0.1));
      return [normalise(L), normalise(R)];
    }
    case 'robot': {
      // demo 1 (MIKIE⭐︎DRILL's turn): the full robot could not be understood — out of the rapper pool, and half the
      // real voice under it wherever it is still used
      const real = v;
      v = robot(v, sr, o.rootHz ?? 146.8);
      mixInto(v, real, 0.55);
      v = filter(v, biquad('peak', sr, 1200, 1, 3));
      v = compress(v, sr, { thresholdDb: -22, ratio: 4, makeupDb: 6 });
      v = normalise(v);
      const d = pad(v);
      return [d, d.slice()];
    }
    case 'emo': {
      // up in key, hard-snapped to the scale, airy, wide, a long-ish room
      v = autotune(v, sr, { rootHz: o.rootHz ?? 220, scale: o.scale ?? SCALES.minor, semitones: 3, retune: 0.95 });
      v = filter(v, biquad('highshelf', sr, 6000, 0.7, 4));
      v = filter(v, biquad('peak', sr, 350, 1, -2));
      v = compress(v, sr, { thresholdDb: -20, ratio: 3, makeupDb: 4 });
      v = normalise(v, 0.8);
      const dry = pad(v);
      const [rl, rr] = reverb(dry, sr, { size: 0.86, damp: 0.3 });
      const L = new Float32Array(dry.length);
      const R = new Float32Array(dry.length);
      mixInto(L, dry);
      mixInto(R, dry);
      mixInto(L, delayed(dry, Math.round(sr * 0.012), 0.35));
      mixInto(R, delayed(dry, Math.round(sr * 0.019), 0.35));
      mixInto(L, rl, 0.55);
      mixInto(R, rr, 0.55);
      return [normalise(L), normalise(R)];
    }
    case 'hype': {
      // bright, loud, doubled wide (the double a few cents off, a few ms late)
      v = filter(v, biquad('highshelf', sr, 4500, 0.7, 5));
      v = filter(v, biquad('peak', sr, 1800, 0.9, 2));
      v = compress(v, sr, { thresholdDb: -24, ratio: 5, attackMs: 2, releaseMs: 70, makeupDb: 7 });
      v = normalise(v, 0.8);
      const track = pitchTrack(v, sr);
      const up = psola(v, sr, track, () => Math.pow(2, 0.09 / 12));
      const dn = psola(v, sr, track, () => Math.pow(2, -0.09 / 12));
      const dry = pad(v);
      const L = new Float32Array(dry.length);
      const R = new Float32Array(dry.length);
      mixInto(L, dry, 0.9);
      mixInto(R, dry, 0.9);
      mixInto(L, delayed(pad(up), Math.round(sr * 0.018), 0.55));
      mixInto(R, delayed(pad(dn), Math.round(sr * 0.027), 0.55));
      return [normalise(L), normalise(R)];
    }
    case 'chill': {
      // soft, warm, lo-fi, a gentle room
      v = filter(v, biquad('lowpass', sr, 4200, 0.6));
      v = filter(v, biquad('highpass', sr, 220, 0.6));
      v = crush(v, 11, 2);
      v = filter(v, biquad('lowpass', sr, 5200, 0.7));
      v = compress(v, sr, { thresholdDb: -24, ratio: 2.5, makeupDb: 3 });
      v = normalise(v, 0.7);
      const dry = pad(v);
      const [rl, rr] = reverb(dry, sr, { size: 0.82, damp: 0.5 });
      const L = new Float32Array(dry.length);
      const R = new Float32Array(dry.length);
      mixInto(L, dry);
      mixInto(R, dry);
      mixInto(L, rl, 0.7);
      mixInto(R, rr, 0.7);
      return [normalise(L, 0.8), normalise(R, 0.8)];
    }
    default: {
      const d = pad(normalise(v));
      return [d, d.slice()];
    }
  }
}
