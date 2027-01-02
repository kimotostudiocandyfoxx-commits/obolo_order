import { describe, expect, it } from 'vitest';
import { isEvenOshiRing, OSHI_COUNT, oshiRingAt } from './oshiRing';

const ring = (r: number) => Array.from({ length: OSHI_COUNT }, (_, i) => { const p = oshiRingAt(i, r); return { cx: p.x, cz: p.z }; });

describe('the even ring of eight oshi places', () => {
  it('puts eight places at one radius with equal gaps', () => {
    const s = ring(30);
    const gaps = s.map((p, i) => Math.hypot(p.cx - s[(i + 1) % 8].cx, p.cz - s[(i + 1) % 8].cz));
    expect(s.every((p) => Math.abs(Math.hypot(p.cx, p.cz) - 30) < 1e-9)).toBe(true);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1e-9);
  });
  it('leaves the south open for the start and the path', () => {
    expect(ring(30).every((p) => Math.abs(Math.atan2(p.cx, p.cz)) > Math.PI / 8 - 1e-9)).toBe(true);
  });
  it('accepts an even ring in any order and refuses an uneven one', () => {
    expect(isEvenOshiRing(ring(26))).toBe(true);
    expect(isEvenOshiRing([...ring(26)].reverse())).toBe(true);
    expect(isEvenOshiRing(ring(26).slice(1))).toBe(false);
    expect(isEvenOshiRing(ring(26).map((p, i) => (i === 2 ? { cx: p.cx * 0.6, cz: p.cz * 0.6 } : p)))).toBe(false);
    expect(isEvenOshiRing(ring(26).map((p) => ({ cx: p.cz, cz: p.cz })))).toBe(false);
  });
});
