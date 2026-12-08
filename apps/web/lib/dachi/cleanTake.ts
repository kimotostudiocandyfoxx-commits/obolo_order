/**
 * The member's own voice, cleaned ON THE PHONE (client 2026-12-08: ordinary ダチ messages are your own voice — free,
 * fast). Web Audio only, no service: a high-pass (rumble, handling noise), a compressor, the silences at the ends
 * trimmed and the long pauses shortened, the level normalised, then 16 kHz mono WAV for the upload (the server still
 * makes its MP3, hears the words and picks the sound). Anything failing hands the take on as it was.
 *
 * The sample-level rules are pure (no DOM): driven by plain arrays in cleanTake.test.ts.
 */

export const CLEAN = {
  /** output rate (speech; the server makes its own MP3 from it) */
  rate: 16000,
  /** a frame of the voice detector (ms) */
  frameMs: 20,
  /** a frame this far below the take's loudest frame counts as quiet (dB) */
  quietBelowDb: 38,
  /** …and never quieter than this absolute floor counts as voice (RMS) */
  floorRms: 0.004,
  /** kept around the voice at both ends (ms) */
  edgeKeepMs: 120,
  /** a pause longer than this is shortened… */
  longPauseMs: 700,
  /** …to this */
  keepPauseMs: 320,
  /** the loudest sample after normalising */
  peak: 0.89,
  /** never amplified more than this (a whisper is not turned into a shout of noise) */
  maxGain: 8,
} as const;

/** RMS of each frame */
export function frameRms(x: Float32Array, frame: number): Float32Array {
  const n = Math.ceil(x.length / frame);
  const out = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let s = 0;
    const a = f * frame;
    const b = Math.min(x.length, a + frame);
    for (let i = a; i < b; i++) s += x[i] * x[i];
    out[f] = Math.sqrt(s / Math.max(1, b - a));
  }
  return out;
}

/** which frames are voice: within `quietBelowDb` of the loudest frame and above the floor */
export function voicedFrames(rms: Float32Array, c: Pick<typeof CLEAN, 'quietBelowDb' | 'floorRms'> = CLEAN): boolean[] {
  let max = 0;
  for (const v of rms) max = Math.max(max, v);
  const th = Math.max(c.floorRms, max * 10 ** (-c.quietBelowDb / 20));
  return Array.from(rms, (v) => v >= th);
}

/**
 * The kept sample ranges: from just before the first voice to just after the last, with every pause longer than
 * `longPauseMs` cut down to `keepPauseMs` (half kept on each side). Empty when there is no voice at all.
 */
export function keptRanges(voiced: boolean[], frameMs: number, c: Pick<typeof CLEAN, 'edgeKeepMs' | 'longPauseMs' | 'keepPauseMs'> = CLEAN): [number, number][] {
  const first = voiced.indexOf(true);
  if (first < 0) return [];
  const last = voiced.lastIndexOf(true);
  const edge = Math.round(c.edgeKeepMs / frameMs);
  const longF = Math.round(c.longPauseMs / frameMs);
  const keepHalf = Math.round(c.keepPauseMs / frameMs / 2);
  const start = Math.max(0, first - edge);
  const end = Math.min(voiced.length, last + 1 + edge);
  const out: [number, number][] = [];
  let runStart = start;
  let i = first;
  while (i <= last) {
    if (voiced[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j <= last && !voiced[j]) j++;
    if (j - i > longF) {
      out.push([runStart, i + keepHalf]);
      runStart = j - keepHalf;
    }
    i = j;
  }
  out.push([runStart, end]);
  return out;
}

/** the kept frames joined (frame ranges → samples), with a 5 ms fade at every join (no clicks) */
export function joinRanges(x: Float32Array, ranges: [number, number][], frame: number, rate: number): Float32Array {
  const fade = Math.max(1, Math.round(rate * 0.005));
  const parts = ranges.map(([a, b]) => x.subarray(a * frame, Math.min(x.length, b * frame)));
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    const f = Math.min(fade, Math.floor(p.length / 2));
    for (let k = 0; k < f; k++) {
      const g = k / f;
      out[o + k] *= g;
      out[o + p.length - 1 - k] *= g;
    }
    o += p.length;
  }
  return out;
}

/** scales so the loudest sample is `peak` (never more than `maxGain` up) */
export function normalise(x: Float32Array, c: Pick<typeof CLEAN, 'peak' | 'maxGain'> = CLEAN): Float32Array {
  let max = 0;
  for (const v of x) max = Math.max(max, Math.abs(v));
  if (max === 0) return x;
  const g = Math.min(c.maxGain, c.peak / max);
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] * g;
  return out;
}

/** 16-bit mono PCM WAV */
export function wavOf(x: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + x.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + x.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 0x7fff, true);
  return new Blob([buf], { type: 'audio/wav' });
}

/** the cleaning of samples already at CLEAN.rate (pure): null when nothing in it is voice */
export function cleanSamples(x: Float32Array, rate: number = CLEAN.rate): Float32Array | null {
  const frame = Math.round((rate * CLEAN.frameMs) / 1000);
  const ranges = keptRanges(voicedFrames(frameRms(x, frame)), CLEAN.frameMs);
  if (!ranges.length) return null;
  return normalise(joinRanges(x, ranges, frame, rate));
}

/**
 * A take (MediaRecorder blob) → the cleaned take (WAV) and its seconds. Falls back to the take as it was on any error
 * (no Web Audio, a codec the phone can't decode back …); `silent` when nothing in it was voice.
 */
export async function cleanTake(blob: Blob, seconds: number): Promise<{ blob: Blob; seconds: number; cleaned: boolean; silent?: boolean }> {
  try {
    const Off = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext;
    if (!Off || typeof blob.arrayBuffer !== 'function') return { blob, seconds, cleaned: false };
    const bytes = await blob.arrayBuffer();
    const probe = new Off(1, 1, 44100);
    const src = await probe.decodeAudioData(bytes);
    const len = Math.max(1, Math.ceil(src.duration * CLEAN.rate));
    const ctx = new Off(1, len, CLEAN.rate);
    const node = ctx.createBufferSource();
    node.buffer = src;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 85;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -28;
    comp.knee.value = 12;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.005;
    comp.release.value = 0.15;
    node.connect(hp).connect(comp).connect(ctx.destination);
    node.start();
    const out = await ctx.startRendering();
    const cleaned = cleanSamples(out.getChannelData(0), CLEAN.rate);
    if (!cleaned) return { blob, seconds, cleaned: false, silent: true };
    return { blob: wavOf(cleaned, CLEAN.rate), seconds: cleaned.length / CLEAN.rate, cleaned: true };
  } catch {
    return { blob, seconds, cleaned: false };
  }
}
