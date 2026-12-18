import { describe, expect, it } from 'vitest';
import { brushStroke } from './brushPath';

describe('brushStroke', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(brushStroke(3, 300, 100)).toEqual(brushStroke(3, 300, 100));
    expect(brushStroke(3, 300, 100).body).not.toBe(brushStroke(4, 300, 100).body);
  });
  it('stays inside its box and has a fan of tips at both ends', () => {
    const s = brushStroke(7, 390, 150, { bristles: 9 });
    expect(s.bristles.length).toBe(18);
    for (const d of [s.body, ...s.bristles]) {
      const nums = [...d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);
      for (const [x, y] of nums) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(390);
        expect(y).toBeGreaterThanOrEqual(-4);
        expect(y).toBeLessThanOrEqual(154);
      }
    }
  });
});
