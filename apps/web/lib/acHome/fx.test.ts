import { describe, expect, it } from 'vitest';
import { cells, hatch, quadMatrix, seeds } from './fx';

describe('fx', () => {
  it('seeds cover the box about once per cell', () => {
    const s = seeds(100, 60, 10);
    expect(s.length).toBeGreaterThanOrEqual(60);
    expect(seeds(100, 60, 10)).toEqual(s);
  });
  it('cells: every pixel has a cell, and some lie on a lead line', () => {
    const { lab, border } = cells(40, 30, seeds(40, 30, 8));
    expect(lab.length).toBe(1200);
    const b = border.reduce((a, v) => a + v, 0);
    expect(b).toBeGreaterThan(50);
    expect(b).toBeLessThan(900);
  });
  it('hatch: dark tone is inked more than light', () => {
    const ink = (l: number) => {
      let n = 0;
      for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) n += hatch(x, y, l);
      return n;
    };
    expect(ink(0.1)).toBeGreaterThan(ink(0.5));
    expect(ink(0.5)).toBeGreaterThan(ink(0.95));
  });
  it('quadMatrix maps the box corners onto the quad', () => {
    const q = [[10, 20], [110, 10], [120, 90], [15, 80]] as const;
    const m = quadMatrix(200, 100, q).replace(/matrix3d\(|\)/g, '').split(',').map(Number);
    const map = (x: number, y: number) => {
      const X = m[0] * x + m[4] * y + m[12];
      const Y = m[1] * x + m[5] * y + m[13];
      const W = m[3] * x + m[7] * y + m[15];
      return [X / W, Y / W];
    };
    for (const [[x, y], [qx, qy]] of [[[0, 0], q[0]], [[200, 0], q[1]], [[200, 100], q[2]], [[0, 100], q[3]]] as const) {
      const [a, b] = map(x, y);
      expect(a).toBeCloseTo(qx, 3);
      expect(b).toBeCloseTo(qy, 3);
    }
  });
});
