import { describe, expect, it } from 'vitest';
import { RISE_D, islandLife } from './rise';

describe('sky islands rise and sink (owner 12/19: no pop-in)', () => {
  it('a settled or unknown island is whole and in place', () => {
    expect(islandLife(undefined)).toEqual({ s: 1, dy: 0 });
    expect(islandLife({ k: 1, out: -1 })).toEqual({ s: 1, dy: 0 });
  });
  it('rising: starts small and below, climbs (monotonic), a small overshoot, settles', () => {
    const ks = Array.from({ length: 41 }, (_, i) => islandLife({ k: i / 40, out: -1 }));
    expect(ks[0].s).toBeLessThan(0.05);
    expect(ks[0].dy).toBeCloseTo(RISE_D, 5);
    for (let i = 1; i < ks.length; i++) expect(ks[i].dy).toBeLessThanOrEqual(ks[i - 1].dy + 1e-9);
    expect(Math.max(...ks.map((x) => x.s))).toBeGreaterThan(1);
    expect(Math.max(...ks.map((x) => x.s))).toBeLessThan(1.15);
    expect(ks[40]).toEqual({ s: 1, dy: 0 });
  });
  it('sinking: shrinks and drops away to nothing', () => {
    expect(islandLife({ k: 1, out: 1 }).s).toBe(0);
    expect(islandLife({ k: 1, out: 0.5 }).dy).toBeGreaterThan(0);
  });
  it('reduced motion: a plain grow, no drop', () => {
    expect(islandLife({ k: 0.5, out: -1 }, true)).toEqual({ s: 0.5, dy: 0 });
  });
});
