import { describe, expect, it } from 'vitest';
import { HARBOUR_DRIFT_PX, HARBOUR_MAX, HARBOUR_SPOTS, harbourBox, harbourMotion } from './mercury';

/** client 2026-12-05: the Mercury home's mini boats, bigger and spread over the sea with depth, never piled up */
describe('the home’s mini boats (HARBOUR_SPOTS)', () => {
  const sizes: [number, number][] = [
    [390, 844],
    [375, 667],
    [430, 932],
    [844, 390],
  ];

  it('eight places, front 2 / middle 3 / back 3, farther = smaller and higher', () => {
    expect(HARBOUR_MAX).toBe(8);
    expect(HARBOUR_SPOTS.filter((s) => s[3] === 2)).toHaveLength(2);
    expect(HARBOUR_SPOTS.filter((s) => s[3] === 1)).toHaveLength(3);
    expect(HARBOUR_SPOTS.filter((s) => s[3] === 0)).toHaveLength(3);
    for (const s of HARBOUR_SPOTS)
      for (const t of HARBOUR_SPOTS)
        if (s[3] < t[3]) {
          expect(s[2]).toBeLessThan(t[2]);
          expect(s[1]).toBeLessThan(t[1]);
        }
  });

  it.each(sizes)('no two boats overlap more than a sliver of box corner (%ix%i)', (W, H) => {
    const boxes = HARBOUR_SPOTS.map((_, i) => harbourBox(i, W, H));
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l);
        const oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (ox <= 0 || oy <= 0) continue;
        // a corner of the box (the clear sky round the boat) may touch: never more than a fifth of the smaller box
        const smaller = Math.min(a.b - a.t, b.b - b.t);
        expect(Math.min(ox, oy), `${i}x${j}`).toBeLessThan(smaller * 0.2);
      }
  });

  it.each(sizes)('every boat stays on the screen, under the header and above the mini-bar (%ix%i)', (W, H) => {
    for (let i = 0; i < HARBOUR_MAX; i++) {
      const b = harbourBox(i, W, H);
      expect(b.l).toBeGreaterThanOrEqual(-2);
      expect(b.r).toBeLessThanOrEqual(W + 2);
      expect(b.t).toBeGreaterThan(H * 0.12);
      expect(b.b).toBeLessThanOrEqual(H * 0.91);
    }
  });

  it('the first few fill the middle and the front (a spread-out look with only a few)', () => {
    const rows = HARBOUR_SPOTS.slice(0, 3).map((s) => s[3]);
    expect(rows).toEqual([1, 2, 2]);
  });

  it('a boat stays at its place, only drifting a little (no wrapping to the edges)', () => {
    const m = harbourMotion();
    const b = m.spawn(1, 1, 390, 844);
    const x0 = b.x;
    for (let k = 0; k < 600; k++) m.step(b, 1 / 30, 390, 844);
    expect(Math.abs(b.x - x0)).toBeLessThanOrEqual(HARBOUR_DRIFT_PX * 2 + 1);
    expect(b.flip).toBe(false);
  });
});
