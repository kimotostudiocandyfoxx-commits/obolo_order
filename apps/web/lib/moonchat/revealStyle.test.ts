import { describe, expect, it } from 'vitest';
import { DEFAULT_REVEAL, MAX_CONCURRENT, REVEAL_STYLES, SPEED_DEFAULT, clampSpeed, lineSeconds, parseRevealStyle, parseSpeed, revealTiming, staggerOf, unitDuration } from './revealStyle';

describe('reveal styles: parsing and speed', () => {
  it('knows the five styles, soft-fade is the default, unknown names are null', () => {
    expect(REVEAL_STYLES).toHaveLength(5);
    expect(DEFAULT_REVEAL).toBe('soft-fade');
    expect(parseRevealStyle('ink-wash')).toBe('ink-wash');
    expect(parseRevealStyle('pop')).toBeNull();
    expect(parseRevealStyle(null)).toBeNull();
  });
  it('speed is clamped to 0.7..2.5; junk is null; the default (はやい) staggers characters ~35 ms', () => {
    expect(parseSpeed('9')).toBe(2.5);
    expect(parseSpeed('0.1')).toBe(0.7);
    expect(parseSpeed('abc')).toBeNull();
    expect(parseSpeed('')).toBeNull();
    expect(clampSpeed(1.6)).toBe(1.6);
    expect(staggerOf(SPEED_DEFAULT)).toBeGreaterThan(0.028);
    expect(staggerOf(SPEED_DEFAULT)).toBeLessThan(0.036);
  });
});

describe('reveal timing', () => {
  it('per-character styles start one stagger apart, in order, and a faster speed is strictly shorter', () => {
    for (const s of ['soft-fade', 'soft-wave', 'ink-wash'] as const) {
      const t = revealTiming(20, s, 1.6);
      for (let i = 1; i < 20; i++) expect(t.delays[i]).toBeGreaterThan(t.delays[i - 1]);
      expect(t.total).toBeCloseTo(t.delays[19] + t.dur, 9);
      expect(revealTiming(20, s, 2.5).total).toBeLessThan(revealTiming(20, s, 1).total);
    }
  });
  it('the wave is a little slower than the fade, the ink a little quicker', () => {
    expect(revealTiming(10, 'soft-wave').delays[9]).toBeGreaterThan(revealTiming(10, 'soft-fade').delays[9]);
    expect(revealTiming(10, 'ink-wash').delays[9]).toBeLessThan(revealTiming(10, 'soft-fade').delays[9]);
  });
  it('word-bloom starts every character of a phrase together, phrases in order', () => {
    const t = revealTiming(7, 'word-bloom', 1.6, [[0, 1, 2], [3, 4], [5, 6]]);
    expect(t.delays[0]).toBe(t.delays[2]);
    expect(t.delays[3]).toBe(t.delays[4]);
    expect(t.delays[3]).toBeGreaterThan(t.delays[2]);
    expect(t.delays[5]).toBeGreaterThan(t.delays[4]);
  });
  it('brush-sweep has no per-character delays; the wipe takes the line time', () => {
    const t = revealTiming(12, 'brush-sweep', 1.6);
    expect(t.delays.every((d) => d === 0)).toBe(true);
    expect(t.total).toBeCloseTo(lineSeconds(12, 'brush-sweep', 1.6), 9);
  });
  it('never more than MAX_CONCURRENT characters are moving at once (entrance length is shortened when fast)', () => {
    for (const s of REVEAL_STYLES) for (const sp of [0.7, 1, 1.6, 2.5]) {
      const st = staggerOf(sp);
      expect(Math.ceil(unitDuration(s, sp) / st)).toBeLessThanOrEqual(MAX_CONCURRENT + 1);
    }
  });
  it('the default is much quicker than the old 0.45 s + 0.16 s per character voice-paced line', () => {
    const old = (n: number) => 0.45 + 0.16 * n;
    expect(lineSeconds(14)).toBeLessThan(old(14) / 1.6);
    expect(lineSeconds(1)).toBeGreaterThan(0.1);
  });
});
