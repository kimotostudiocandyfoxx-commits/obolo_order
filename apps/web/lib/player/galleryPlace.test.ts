import { describe, expect, it } from 'vitest';
import { DISPLAY_ASPECT, galleryLayout, showBox, step, type GalleryPlanet } from './galleryPlace';
import { isPlacePlanet, PLACES, placeName } from './places';

/** the phone shapes of the step-1 matrix, upright (sideways: swapped) */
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
const PLANETS: GalleryPlanet[] = ['jupiter', 'uranus'];

describe('Jupiter atelier / Uranus shop (client 2026-12-06, step 3)', () => {
  it('are places like the radio station, the game center and the library', () => {
    expect(isPlacePlanet('jupiter') && isPlacePlanet('uranus')).toBe(true);
    expect(PLACES.jupiter.go).toBe('アトリエへ行く');
    expect(PLACES.uranus.go).toBe('ショップへ行く');
    expect(PLACES.jupiter.mine).toBe('マイアトリエ');
    expect(PLACES.uranus.mine).toBe('マイショップ');
    expect(placeName('ガリみ♡', 'uranus')).toBe('ガリみ♡のショップ');
  });

  for (const planet of PLANETS)
    for (const [a, b] of SHAPES)
      for (const [w, h] of [
        [a, b],
        [b, a],
      ] as const)
        it(`${planet} ${w}×${h}: the display is big, on screen, under the top bar and clear of the panel and shelf`, () => {
          const row = 112;
          for (const area of [null, [0.6, 0.35, 0.26, 0.22], [0.5, 0.46, 0.3, 0.19]] as const) {
            const L = galleryLayout(planet, w, h, row, 1, area);
            const s = L.stand;
            expect(s.x).toBeGreaterThanOrEqual(0);
            expect(s.x + s.w).toBeLessThanOrEqual(w + 0.5);
            expect(s.y).toBeGreaterThanOrEqual(56);
            expect(s.w / s.h).toBeCloseTo(DISPLAY_ASPECT[planet], 5);
            // big: at least half the short side
            expect(Math.max(s.w, s.h)).toBeGreaterThanOrEqual(Math.min(w, h) * 0.5);
            if (L.orient === 'portrait') {
              expect(L.panel.y).toBeGreaterThanOrEqual(s.y + s.h);
              // the panel's words and 〔大きく見る〕 end above the shelf
              expect(L.panel.y + (planet === 'uranus' ? 136 : 112)).toBeLessThanOrEqual(h - row + 1);
              // the room picture covers the screen
              expect(L.bg.left).toBeLessThanOrEqual(0);
              expect(L.bg.left + L.bg.width).toBeGreaterThanOrEqual(w - 0.5);
              expect(L.bg.top).toBeLessThanOrEqual(0);
              expect(L.bg.top + L.bg.height).toBeGreaterThanOrEqual(h - 0.5);
            } else {
              expect(s.y + s.h).toBeLessThanOrEqual(h);
              expect(L.panel.x).toBeGreaterThanOrEqual(s.x + s.w);
              expect(L.panel.x + L.panel.w).toBeLessThanOrEqual(w);
            }
          }
        });

  it('upright, the display stands where the room picture has its own frame (when that fits)', () => {
    const area = [0.5, 0.42, 0.3, 0.2] as const;
    const L = galleryLayout('jupiter', 393, 852, 112, 1, area);
    const frameY = L.bg.top + area[1] * L.bg.height;
    expect(Math.abs(L.stand.y + L.stand.h / 2 - frameY)).toBeLessThan(L.stand.h * 0.35);
    // its frame is in the middle sideways
    expect(L.bg.left + area[0] * L.bg.width).toBeCloseTo(393 / 2, 0);
  });

  it('browsing stops at either end (past the last: the end card)', () => {
    expect(step(0, 3, -1)).toBeNull();
    expect(step(1, 3, 1)).toBe(2);
    expect(step(2, 3, 1)).toBeNull();
  });

  it('a fullscreen item fits inside the screen with room for its caption', () => {
    for (const [a, b] of SHAPES)
      for (const [w, h] of [
        [a, b],
        [b, a],
      ]) {
        const box = showBox(w, h, 0.8, 128);
        expect(box.w).toBeLessThanOrEqual(w - 32 + 1);
        expect(box.h + 72 + 128).toBeLessThanOrEqual(Math.max(h, 120 + 200) + 1);
      }
  });
});
