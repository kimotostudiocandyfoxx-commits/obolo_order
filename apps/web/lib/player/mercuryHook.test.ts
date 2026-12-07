import { describe, expect, it, beforeEach, vi } from 'vitest';
import { HOOK_S, RMS_STEP_S, _resetHooks, chorusStart, fallbackHook, findHook, hookOf, knownHook, onsetNear, rmsOf } from './mercuryHook';

// a small localStorage for node (the tests run without a browser)
const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() });


/** a loudness track: quiet, with a loud stretch from `from` for `len` seconds */
function track(dur: number, from: number, len: number): Float32Array {
  const n = Math.round(dur / RMS_STEP_S);
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i * RMS_STEP_S;
    a[i] = t >= from && t < from + len ? 0.8 : 0.2 + 0.02 * Math.sin(i);
  }
  return a;
}

describe('the hook', () => {
  beforeEach(() => {
    _resetHooks();
    localStorage.clear();
  });
  it('the lyrics’ chorus mark wins (a little before its first line)', () => {
    expect(chorusStart([{ t: 10, text: 'a' }, { t: 52.4, text: 'b', chorus: true }, { t: 90, text: 'c', chorus: true }])).toBeCloseTo(52);
    expect(chorusStart([{ t: 1, text: 'a' }])).toBeNull();
    expect(chorusStart(null)).toBeNull();
  });
  it('finds the loud stretch, starting on its rise', () => {
    const at = findHook(track(180, 70, 20));
    expect(at).not.toBeNull();
    expect(Math.abs(at! - 70)).toBeLessThanOrEqual(0.5);
  });
  it('not in the first 12 % or the last 8 %', () => {
    const intro = findHook(track(200, 2, 16))!;
    expect(intro).toBeGreaterThanOrEqual(200 * 0.12 - 2.01);
    const outro = findHook(track(200, 185, 15))!;
    expect(outro + HOOK_S).toBeLessThanOrEqual(200 * 0.92 + 2.01);
  });
  it('a song too short has none; the fallback is ~35 %', () => {
    expect(findHook(track(15, 0, 5))).toBeNull();
    expect(fallbackHook(200)).toBe(70);
    expect(fallbackHook(10)).toBe(0);
    expect(fallbackHook(null)).toBe(0);
  });
  it('the onset: the strongest rise near the guess', () => {
    const r = new Float32Array([0.1, 0.1, 0.1, 0.1, 0.9, 0.9, 0.9, 0.9]);
    expect(onsetNear(r, 0.5, 2)).toBe(1);
  });
  it('loudness of a mixed signal', () => {
    const rate = 400;
    const ch = new Float32Array(rate * 2).map((_, i) => (i < rate ? 0 : 0.5));
    const r = rmsOf([ch, ch], rate, 0.5);
    expect(r.length).toBe(4);
    expect(r[0]).toBeCloseTo(0);
    expect(r[3]).toBeCloseTo(0.5);
  });
  it('listens once and keeps what it found (memory and this device); a failure falls back', async () => {
    const n = 44100 * 60;
    const data = new Float32Array(n);
    for (let i = 0; i < n; i++) data[i] = i / 44100 >= 30 && i / 44100 < 46 ? 0.8 : 0.1;
    const ctx = { decodeAudioData: vi.fn(async () => ({ numberOfChannels: 1, sampleRate: 44100, duration: 60, getChannelData: () => data })) } as unknown as BaseAudioContext;
    const f = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
    vi.stubGlobal('fetch', f);
    const song = { id: 'w1', url: '/s.mp3', seconds: 60, lyrics: [] };
    const [a, b] = await Promise.all([hookOf(song, ctx), hookOf(song, ctx)]);
    expect(a).toBe(b);
    expect(Math.abs(a - 30)).toBeLessThanOrEqual(0.5);
    expect(f).toHaveBeenCalledTimes(1);
    expect(knownHook(song)).toBe(a);
    _resetHooks();
    expect(knownHook(song)).toBeCloseTo(a, 1);
    f.mockImplementationOnce(async () => ({ ok: false, arrayBuffer: async () => new ArrayBuffer(0) }));
    expect(await hookOf({ ...song, id: 'w2', seconds: 100 }, ctx)).toBe(35);
    vi.unstubAllGlobals();
  });
});
