import { describe, expect, it } from 'vitest';
import { brushStroke, ensoSegments, glyphPath, polyPath, ringPath } from './brushPath';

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

describe('ringPath', () => {
  it('is one closed path with no loose ends, near the radius', () => {
    const d = ringPath(100, 100, 50, 3);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect((d.match(/M/g) ?? []).length).toBe(1);
    expect((d.match(/C/g) ?? []).length).toBe(40);
    const nums = [...d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => Math.hypot(Number(m[1]) - 100, Number(m[2]) - 100));
    expect(Math.min(...nums)).toBeGreaterThan(46);
    expect(Math.max(...nums)).toBeLessThan(54);
  });
  it('is deterministic per seed', () => expect(ringPath(0, 0, 10, 5)).toBe(ringPath(0, 0, 10, 5)));
});

describe('glyphPath / polyPath', () => {
  it('glyphs are deterministic, differ by seed and stay in their box', () => {
    expect(glyphPath(3)).toBe(glyphPath(3));
    expect(glyphPath(3)).not.toBe(glyphPath(4));
    for (const [x, y] of [...glyphPath(9, 10).matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]) ) {
      expect(Math.abs(x)).toBeLessThanOrEqual(6);
      expect(Math.abs(y)).toBeLessThanOrEqual(8);
    }
  });
  it('a hexagram triangle has 3 corners, a hexagon 6', () => {
    expect((polyPath(0, 0, 10, 6, 0, 2).match(/L/g) ?? []).length).toBe(2);
    expect((polyPath(0, 0, 10, 6).match(/L/g) ?? []).length).toBe(5);
  });
});

describe('ensoSegments', () => {
  const w = (seg: string) => { const n = [...seg.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]); return Math.hypot(n[0][0] - n[3][0], n[0][1] - n[3][1]); };
  it('has a hairline entry, a body no wider than wMax, and a thin tail', () => {
    const s = ensoSegments(0, 0, 100, 3, 10);
    expect(s.length).toBe(64);
    const ws = s.map(w);
    expect(Math.max(...ws)).toBeLessThanOrEqual(10.5);
    expect(ws[0]).toBeLessThan(3);
    expect(ws[ws.length - 1]).toBeLessThan(3);
    expect(Math.max(...ws)).toBeGreaterThan(7);
  });
  it('is deterministic per seed', () => expect(ensoSegments(0, 0, 50, 2, 6)).toEqual(ensoSegments(0, 0, 50, 2, 6)));
});
