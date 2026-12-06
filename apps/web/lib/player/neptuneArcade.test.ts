import { describe, expect, it } from 'vitest';
import { arcadeLayout, cardColours, coverOf, overWord } from './neptuneArcade';

// the step-1 phone matrix (upright; sideways is the same swapped)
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

describe('client 2026-12-06 (Neptune as good as Mars): the game center', () => {
  it('the cabinet fits every phone shape, upright and sideways: on screen, under the bar, clear of the games row', () => {
    for (const [a, b] of SHAPES)
      for (const [w, h] of [
        [a, b],
        [b, a],
      ]) {
        for (const row of [0, 112]) {
          const L = arcadeLayout(w, h, row);
          const c = L.cabinet;
          expect(c.x, `${w}x${h}`).toBeGreaterThanOrEqual(0);
          expect(c.x + c.w, `${w}x${h}`).toBeLessThanOrEqual(w);
          expect(c.y + c.h, `${w}x${h}`).toBeLessThanOrEqual(h - (L.orient === 'portrait' ? row : 0));
          expect(c.y, `${w}x${h}`).toBeGreaterThanOrEqual(L.orient === 'portrait' ? 60 : 10);
          // big: at least 40% of the short side
          expect(c.w, `${w}x${h}`).toBeGreaterThanOrEqual(Math.min(w, h) * (L.orient === 'portrait' ? 0.4 : 0.3));
          if (L.orient === 'landscape') expect(L.panel.x, `${w}x${h}`).toBeGreaterThanOrEqual(c.x + c.w);
        }
      }
  });

  it('a game cover: its own picture; none, or a cast chibi only: the drawn card (with the figure)', () => {
    expect(coverOf({ thumbUrl: '/planets/cast/sapon/game.webp' })).toEqual({ kind: 'art', src: '/planets/cast/sapon/game.webp' });
    expect(coverOf({ thumbUrl: null })).toEqual({ kind: 'card', figure: null });
    expect(coverOf({ thumbUrl: '/planets/sample/chibi-kaiser.webp' })).toEqual({ kind: 'card', figure: '/planets/sample/chibi-kaiser.webp' });
  });

  it('the drawn card keeps its colours for a game; the end card says GAME OVER / CLEAR!', () => {
    expect(cardColours('g1')).toEqual(cardColours('g1'));
    expect(overWord(false)).toBe('GAME OVER');
    expect(overWord(true)).toBe('CLEAR!');
  });
});
