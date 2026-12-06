import { describe, expect, it } from 'vitest';
import { onAirLayout, radioWords, WAVE_BARS, wordAt } from './venusRadio';

/** the step-1 matrix (client 2026-12-06: every phone shape) */
const SHAPES: [number, number][] = [
  [375, 667],
  [393, 852],
  [430, 932],
  [360, 800],
  [412, 915],
  [360, 640],
  [673, 841],
  [820, 1180],
  [1024, 1366],
];

describe('client 2026-12-06 (step 3): Venus ON AIR', () => {
  it('the words: the text line by line, else the title', () => {
    expect(radioWords('こんにちは。今日はガリの話！\nまたね', 'T')).toEqual(['こんにちは。', '今日はガリの話！', 'またね']);
    expect(radioWords('', 'ガリまめちしき')).toEqual(['ガリまめちしき']);
    expect(radioWords(null, '')).toEqual([]);
  });

  it('the line being said spreads over the show', () => {
    const l = ['a', 'b', 'c', 'd'];
    expect(wordAt(l, 0, 40)).toBe(0);
    expect(wordAt(l, 15, 40)).toBe(1);
    expect(wordAt(l, 39.9, 40)).toBe(3);
    expect(wordAt(l, 99, 40)).toBe(3);
    expect(wordAt(l, 10, null)).toBe(0);
  });

  it('every phone shape, upright and sideways: the picture and the panel on screen, never over each other', () => {
    for (const [a, b] of SHAPES)
      for (const [w, h] of [
        [a, b],
        [b, a],
      ]) {
        const L = onAirLayout(w, h);
        const { art, panel } = L;
        expect(L.orient, `${w}x${h}`).toBe(w > h * 1.1 ? 'landscape' : 'portrait');
        for (const r of [art, panel]) {
          expect(r.x, `${w}x${h}`).toBeGreaterThanOrEqual(0);
          expect(r.y, `${w}x${h}`).toBeGreaterThanOrEqual(0);
          expect(r.x + r.w, `${w}x${h}`).toBeLessThanOrEqual(w + 0.5);
          expect(r.y + r.h, `${w}x${h}`).toBeLessThanOrEqual(h + 0.5);
        }
        const apart = art.x + art.w <= panel.x + 0.5 || art.y + art.h <= panel.y + 0.5;
        expect(apart, `${w}x${h}`).toBe(true);
        // the picture is big: at least 40% of the short side
        expect(art.w, `${w}x${h}`).toBeGreaterThanOrEqual(Math.min(w, h) * 0.4);
      }
  });

  it('the waveform bars stay inside their box', () => {
    for (const b of WAVE_BARS) {
      expect(b.base).toBeGreaterThan(0);
      expect(b.base).toBeLessThanOrEqual(1);
    }
  });
});
