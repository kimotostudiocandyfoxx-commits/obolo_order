import { describe, expect, it } from 'vitest';
import { choose, jitter, type Variant } from './variety';
import { bustCrop, headFromRows } from './figureBox';

const V: Variant<string>[] = [
  { id: 'a', value: 'a' },
  { id: 'b', value: 'b' },
  { id: 'c', value: 'c' },
  { id: 'd', value: 'd' },
  { id: 'gold', value: 'gold', jackpot: true },
];
const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};

describe('variety (client 2026-12-08)', () => {
  it('never repeats one of the last few', () => {
    for (const r of [0, 0.2, 0.5, 0.8, 0.99]) expect(['a', 'b', 'c']).not.toContain(choose(V, ['a', 'b', 'c'], 3, seq(0.5, r))!.id);
  });
  it('a jackpot only on the rare roll', () => {
    expect(choose(V, [], 3, seq(0.01, 0.2))?.id).toBe('gold');
    expect(choose(V, [], 3, seq(0.5, 0.99))?.id).not.toBe('gold');
  });
  it('everything used lately: still picks something', () => {
    expect(choose(V.slice(0, 2), ['a', 'b'], 3, seq(0.5, 0.1))?.id).toBeTruthy();
  });
  it('jitter stays in its spread', () => {
    for (let k = 0; k < 20; k++) {
      const j = jitter(100, 0.2);
      expect(j).toBeGreaterThanOrEqual(80);
      expect(j).toBeLessThanOrEqual(120);
    }
  });
});

describe('a figure\'s head and shoulders', () => {
  // a little figure, 20 wide: head rows 2–7 (widest 8), neck row 8 (4 wide), shoulders from row 10 (14 wide)
  const rows = Array.from({ length: 40 }, (_, y) => {
    if (y < 2) return null;
    if (y < 8) return { lo: 6, hi: 6 + Math.min(7, 3 + y) };
    if (y < 10) return { lo: 8, hi: 11 };
    return { lo: 3, hi: 16 };
  });
  it('finds the neck under the head and the shoulders under it', () => {
    const h = headFromRows(rows, 20)!;
    expect(h.top).toBeCloseTo(2 / 40);
    expect(h.neck).toBeGreaterThanOrEqual(8 / 40);
    expect(h.neck).toBeLessThanOrEqual(9 / 40);
    expect(h.shoulder).toBeCloseTo(10 / 40);
    expect(h.shoulderR - h.shoulderL).toBeCloseTo(14 / 20);
  });
  it('a bust-up spans a little above the head to the chest', () => {
    const h = headFromRows(rows, 20)!;
    const c = bustCrop({ ...h, aspect: 0.5 });
    expect(c.top).toBeLessThan(h.top);
    expect(c.bottom).toBeGreaterThan(h.neck);
    expect(c.bottom).toBeLessThan(0.7);
    expect(bustCrop(null)).toEqual({ top: 0.02, bottom: 0.44, cx: 0.5 });
  });
});
