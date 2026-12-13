import { describe, expect, it } from 'vitest';
import { applyH, quadMatrix } from './quad';

describe('the page quad map (Pluto)', () => {
  const q: [number, number][] = [[400, 283], [613, 333], [649, 522], [382, 482]];
  it('puts the box corners on the quad, and the inverse brings them back', () => {
    const r = quadMatrix(400, 400, q)!;
    const corners: [number, number][] = [[0, 0], [400, 0], [400, 400], [0, 400]];
    corners.forEach(([x, y], i) => {
      const [X, Y] = applyH(r.m, x, y);
      expect(X).toBeCloseTo(q[i]![0], 6);
      expect(Y).toBeCloseTo(q[i]![1], 6);
      const [u, v] = applyH(r.inv, X, Y);
      expect(u).toBeCloseTo(x, 6);
      expect(v).toBeCloseTo(y, 6);
    });
    expect(r.css.startsWith('matrix3d(')).toBe(true);
  });
  it('refuses a degenerate quad', () => {
    expect(quadMatrix(10, 10, [[0, 0], [0, 0], [0, 0], [0, 0]])).toBeNull();
  });
});
