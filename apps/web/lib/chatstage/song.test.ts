import { describe, expect, it } from 'vitest';
import { DANCES, SONG, beatAt, checkLyrics, chooseDance, dancePose, levelAt, lineIndexAt, planSong, songPriceTenths } from './song';

describe('lyrics check', () => {
  it('accepts a short text, rejects empty / long / link / phone number', () => {
    expect(checkLyrics('らーらら').ok).toBe(true);
    expect(checkLyrics('  ').ok).toBe(false);
    expect(checkLyrics('あ'.repeat(SONG.maxChars + 1))).toEqual({ ok: false, problem: 'long' });
    expect(checkLyrics('見て https://x.com')).toEqual({ ok: false, problem: 'link' });
    expect(checkLyrics('090 1234 5678')).toEqual({ ok: false, problem: 'number' });
  });
});
describe('song plan', () => {
  it('never exceeds the cap, even at the longest text', () => {
    for (const n of [2, 10, 40, SONG.maxChars]) { const p = planSong('あいうえお'.repeat(Math.ceil(n / 5)).slice(0, n)); expect(p.seconds).toBeLessThanOrEqual(SONG.maxSeconds); expect(p.bpm).toBeGreaterThanOrEqual(SONG.minBpm); expect(p.bpm).toBeLessThanOrEqual(SONG.maxBpm); }
  });
  it('is deterministic (both phones see the same dance) and joins small kana / long vowels to the previous note', () => {
    const a = planSong('きょうは ひかりー'); const b = planSong('きょうは ひかりー');
    expect(a).toEqual(b); expect(a.notes.map((n) => n.ch).join('')).toBe('きうはひかり');
  });
  it('level is 0 before and after, and peaks on a note', () => {
    const p = planSong('ららら'); expect(levelAt(p, 0)).toBe(0); expect(levelAt(p, p.seconds + 1)).toBe(0);
    expect(levelAt(p, p.notes[1].t + 0.05)).toBeGreaterThan(0.8);
  });
  it('lines advance and the beat clock counts', () => {
    const p = planSong('あいう\nえおか'); expect(lineIndexAt(p, 0)).toBe(-1); expect(lineIndexAt(p, p.lines[1].t0 + 0.01)).toBe(1);
    expect(beatAt(p, SONG.leadIn + p.beat * 2.25)).toMatchObject({ n: 2 });
  });
  it('price grows with seconds', () => { expect(songPriceTenths(10)).toBeGreaterThan(songPriceTenths(5)); });
});
describe('dance', () => {
  it('choice depends on tempo and feeling, and all six are reachable', () => {
    const seen = new Set([chooseDance(80, 'calm'), chooseDance(95, 'calm'), chooseDance(110, 'calm'), chooseDance(125, 'calm'), chooseDance(150, 'calm'), chooseDance(120, 'celebrate')]);
    expect(seen.size).toBe(DANCES.length);
    expect(chooseDance(140, 'moved')).toBe('sway');
  });
  it('is bounded, rests before the song and under reduced motion stays small', () => {
    const p = { beat: 0.5 };
    for (const d of DANCES) {
      expect(dancePose(d, 0, p).y).toBe(0);
      for (let t = 0; t < 30; t += 0.07) { const q = dancePose(d, t, p, Math.abs(Math.sin(t))); expect(Math.abs(q.x)).toBeLessThan(0.12); expect(q.y).toBeGreaterThanOrEqual(-0.001); expect(q.y).toBeLessThan(0.12); expect(Math.abs(q.rot)).toBeLessThan(0.2); expect(q.sy).toBeGreaterThan(0.9); expect(q.sy).toBeLessThan(1.1);
        if (d !== 'spin') expect(Math.abs(q.yaw)).toBeLessThan(0.2); const r = dancePose(d, t, p, 1, true); expect(Math.abs(r.rot)).toBeLessThanOrEqual(0.041); expect(r.y).toBe(0); }
    }
  });
});
