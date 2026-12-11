import { describe, expect, it } from 'vitest';
import { filmFrame, placeFigure, type FigureBounds } from './StoryFilm';
import { stageZoom } from './Stage';

// client 2026-12-11 「見切れてる・中央じゃない・でかすぎる」: every speaker composed like a film — head in, face near the
// upper third, never at an edge, never past the frame
const person: FigureBounds = { aspect: 0.5, top: 0.02, bottom: 1, left: 0.1, right: 0.9, headX: 0.5 };
const chibi: FigureBounds = { aspect: 0.91, top: 0.19, bottom: 0.99, left: 0.15, right: 0.85, headX: 0.5 };
const orb: FigureBounds = { aspect: 1, top: 0.13, bottom: 0.88, left: 0.13, right: 0.88, headX: 0.5 };

const sizes = [
  [390, 844],
  [820, 1180],
  [844, 390],
] as const;

describe('film framing', () => {
  for (const [w, h] of sizes) {
    const land = w > h;
    for (const [name, b, compact] of [
      ['person', person, false],
      ['chibi', chibi, false],
      ['orb', orb, true],
    ] as const) {
      for (const n of [1, 2, 3]) {
        it(`${name}, ${n} in shot, ${w}×${h}: head in frame with headroom, inside the width`, () => {
          const f = filmFrame(n, land, 'r');
          for (const x of f.xs) {
            const { s, top, left } = placeFigure({ b, eyes: null, compact, x, f, w, h });
            const headTop = top + b.top * s;
            expect(headTop).toBeGreaterThanOrEqual(h * 0.06 - 0.5);
            // the face in the upper half (the upper third for a single person)
            const eyes = top + (compact ? (b.top + b.bottom) / 2 : b.top + (b.bottom - b.top) * (b.aspect > 0.75 ? 0.22 : 0.065)) * s;
            expect(eyes).toBeLessThan(h * 0.5);
            const imgW = s * b.aspect;
            const bodyL = left - imgW / 2 + b.left * imgW;
            const bodyR = left - imgW / 2 + b.right * imgW;
            if (bodyR - bodyL < w * 0.96) {
              expect(bodyL).toBeGreaterThanOrEqual(w * 0.02 - 0.5);
              expect(bodyR).toBeLessThanOrEqual(w * 0.98 + 0.5);
            }
          }
        });
      }
    }
  }
  it('a known eye right at the top of the picture (the ears) is not taken for the eyes', () => {
    const f = filmFrame(1, true, 'r');
    const a = placeFigure({ b: chibi, eyes: 0.2, compact: false, x: 0.5, f, w: 844, h: 390 });
    // the whole chibi no taller than about two frames (it was ~2.2 when the ears were taken for the eyes)
    expect(a.s * (chibi.bottom - chibi.top)).toBeLessThan(390 * 1.0);
  });
  it('a round one is seen whole', () => {
    for (const [w, h] of sizes) {
      const f = filmFrame(1, w > h, 'l');
      const { s, top } = placeFigure({ b: orb, eyes: null, compact: true, x: f.xs[0], f, w, h });
      expect(top + orb.top * s).toBeGreaterThan(0);
      expect(top + orb.bottom * s).toBeLessThan(h * 0.8);
    }
  });
});

describe('stage bust-up zoom', () => {
  it('a person chest up, never pushed past the stage; closer on a phone on its side', () => {
    expect(stageZoom({ height: 60 }, false)).toBeCloseTo(1.5);
    expect(stageZoom({ height: 60 }, false, true)).toBeCloseTo(2.17, 1);
    expect(stageZoom({ height: 120 }, false)).toBe(1);
  });
  it('a small round one whole', () => {
    expect(stageZoom({ height: 20 }, true)).toBe(2);
    expect(stageZoom({ height: 10 }, true)).toBe(2.3);
    expect(stageZoom({ height: 20 }, true, true)).toBe(2.75);
  });
});
