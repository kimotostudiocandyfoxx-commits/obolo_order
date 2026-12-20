import { describe, expect, it } from 'vitest';
import { SHEET_CACHE_CAP, lruTouch, motionClock, shouldPlayMotion } from './motionPlayer';

describe('motion sticker playback', () => {
  it('the decoded-sheet cache keeps at most 8, dropping the least recent', () => {
    let o: string[] = [];
    const dropped: string[] = [];
    for (let i = 0; i < 12; i++) { const t = lruTouch(o, 's' + i); o = t.order; dropped.push(...t.drop); }
    expect(o).toHaveLength(SHEET_CACHE_CAP);
    expect(dropped).toEqual(['s0', 's1', 's2', 's3']);
    expect(lruTouch(o, 's5').order[SHEET_CACHE_CAP - 1]).toBe('s5');
    expect(lruTouch(o, 's5').drop).toEqual([]);
  });
  it('reduced effects, a skip, or too many playing show the still', () => {
    expect(shouldPlayMotion({ calm: false, skipped: false, playing: 0 })).toBe(true);
    expect(shouldPlayMotion({ calm: true, skipped: false, playing: 0 })).toBe(false);
    expect(shouldPlayMotion({ calm: false, skipped: true, playing: 0 })).toBe(false);
    expect(shouldPlayMotion({ calm: false, skipped: false, playing: 6 })).toBe(false);
  });
  it('plays once (holds the last frame, then done) or loops', () => {
    const s = { frames: 24, durationMs: 2000, loop: false };
    expect(motionClock(s, 0)).toEqual({ frame: 0, done: false });
    expect(motionClock(s, 1000).frame).toBe(12);
    expect(motionClock(s, 2500)).toEqual({ frame: 23, done: true });
    const l = { ...s, loop: true };
    expect(motionClock(l, 2000 + 90).frame).toBe(1);
    expect(motionClock(l, 99999).done).toBe(false);
  });
});
