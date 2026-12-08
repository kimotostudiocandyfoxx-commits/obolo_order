import { describe, expect, it } from 'vitest';
import { HARBOUR_DRIFT_PX, HARBOUR_MAX, HARBOUR_SPOTS, HARBOUR_SPOTS_WIDE, harbourBox, harbourMotion } from './mercury';

/** client 2026-12-05: the Mercury home's mini boats, bigger and spread over the sea with depth, never piled up */
describe('the home’s mini boats (HARBOUR_SPOTS)', () => {
  const sizes: [number, number][] = [
    [390, 844],
    [375, 667],
    [430, 932],
    [844, 390],
  ];

  // client 2026-12-08 (ホームの設計): six — the beach chair's pier and your boat and island take the other places
  it('six places, front 1 / middle 3 / back 2, farther = smaller and higher; the same rows upright and sideways', () => {
    expect(HARBOUR_MAX).toBe(6);
    expect(HARBOUR_SPOTS.filter((s) => s[3] === 2)).toHaveLength(1);
    expect(HARBOUR_SPOTS.filter((s) => s[3] === 1)).toHaveLength(3);
    expect(HARBOUR_SPOTS.filter((s) => s[3] === 0)).toHaveLength(2);
    expect(HARBOUR_SPOTS_WIDE).toHaveLength(HARBOUR_SPOTS.length);
    for (const s of HARBOUR_SPOTS)
      for (const t of HARBOUR_SPOTS)
        if (s[3] < t[3]) {
          expect(s[2]).toBeLessThan(t[2]);
          expect(s[1]).toBeLessThan(t[1]);
        }
  });

  it.each(sizes)('client 2026-12-06 (bigger boats): a nearer boat may cover the lower hull of a farther one, never its DJ (the top half of its box); one row never piles up (%ix%i)', (W, H) => {
    // (each shape's own rows: a boat's row follows the screen — mercury.ts harbourMotion)
    const SP = W / H > 1.2 ? HARBOUR_SPOTS_WIDE : HARBOUR_SPOTS;
    const boxes = SP.map((_, i) => harbourBox(i, W, H));
    for (let i = 0; i < boxes.length; i++)
      for (let j = 0; j < boxes.length; j++) {
        if (i === j) continue;
        const near = boxes[i];
        const far = boxes[j];
        const ri = SP[i][3];
        const rj = SP[j][3];
        const ox = Math.min(near.r, far.r) - Math.max(near.l, far.l);
        if (ox <= 0) continue;
        if (ri === rj) {
          // the same row: a sliver of the clear corner at most
          expect(ox, `${i}x${j}`).toBeLessThan((far.r - far.l) * 0.12);
        } else if (ri > rj) {
          // the farther one's DJ (the top half of its box) stays clear of the nearer boat
          const dj = far.t + 0.5 * (far.b - far.t);
          expect(near.t, `${i} over ${j}`).toBeGreaterThanOrEqual(dj);
        }
      }
  });

  it('client 2026-12-06: the front row clearly bigger, the back row smaller (stronger depth)', () => {
    const size = (row: number) => HARBOUR_SPOTS.find((s) => s[3] === row)![2];
    expect(size(2) / size(0)).toBeGreaterThanOrEqual(2);
    expect(size(2)).toBeGreaterThan(1.2);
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
    const rows = HARBOUR_SPOTS.slice(0, 2).map((s) => s[3]);
    expect(rows).toEqual([1, 2]);
  });

  it('a boat stays at its place, only drifting a little (no wrapping to the edges)', () => {
    const m = harbourMotion();
    const b = m.spawn(4, 1, 390, 844);
    const x0 = b.x;
    for (let k = 0; k < 600; k++) m.step(b, 1 / 30, 390, 844);
    expect(Math.abs(b.x - x0)).toBeLessThanOrEqual(HARBOUR_DRIFT_PX * 2 + 1);
    // client 2026-12-06: the angled boats face the middle — the left ones mirrored, the right ones as drawn
    expect(b.flip).toBe(true);
    const r = m.spawn(5, 2, 390, 844);
    m.step(r, 1 / 30, 390, 844);
    expect(r.flip).toBe(false);
  });
});
