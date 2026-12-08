import { describe, expect, it } from 'vitest';
import { CLEAN, cleanSamples, cleanTake, keptRanges, normalise, voicedFrames, wavOf } from './cleanTake';

const RATE = CLEAN.rate;
/** a take: quiet (ms), tone (ms), quiet (ms) … */
function take(parts: [kind: 'q' | 'v', ms: number][]): Float32Array {
  const xs: number[] = [];
  for (const [k, ms] of parts) {
    const n = Math.round((RATE * ms) / 1000);
    for (let i = 0; i < n; i++) xs.push(k === 'v' ? 0.3 * Math.sin((2 * Math.PI * 220 * i) / RATE) : 0.0005 * Math.sin(i));
  }
  return Float32Array.from(xs);
}

describe('own voice cleaned on the phone (client 2026-12-08)', () => {
  it('trims the quiet ends and shortens a long pause; keeps short ones', () => {
    const x = take([['q', 900], ['v', 600], ['q', 2000], ['v', 500], ['q', 200], ['v', 300], ['q', 1500]]);
    const out = cleanSamples(x)!;
    const ms = (out.length / RATE) * 1000;
    // voice 1400 ms + one long pause cut to ~320 + the short 200 ms pause + the two edges (~240)
    expect(ms).toBeGreaterThan(1400 + 200 + 200);
    expect(ms).toBeLessThan(1400 + 200 + 320 + 2 * CLEAN.edgeKeepMs + 80);
  });

  it('normalises the loudest sample to the peak, never more than maxGain up', () => {
    const loud = normalise(Float32Array.from([0.1, -0.5, 0.2]));
    expect(Math.max(...Array.from(loud, Math.abs))).toBeCloseTo(CLEAN.peak, 5);
    const whisper = normalise(Float32Array.from([0.001, -0.002]));
    expect(Math.max(...Array.from(whisper, Math.abs))).toBeCloseTo(0.002 * CLEAN.maxGain, 6);
  });

  it('nothing but quiet → null (the take is "silent")', () => {
    expect(cleanSamples(take([['q', 1000]]))).toBeNull();
    expect(keptRanges(voicedFrames(Float32Array.from([0, 0, 0])), 20)).toEqual([]);
  });

  it('a 16-bit mono WAV of the right size', async () => {
    const w = wavOf(Float32Array.from([0, 0.5, -0.5]), RATE);
    expect(w.type).toBe('audio/wav');
    expect(w.size).toBe(44 + 6);
  });

  it('without Web Audio the take goes on as it was', async () => {
    const b = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' });
    expect(await cleanTake(b, 1.5)).toEqual({ blob: b, seconds: 1.5, cleaned: false });
  });
});
