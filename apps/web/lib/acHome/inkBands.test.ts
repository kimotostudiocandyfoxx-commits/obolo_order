import { describe, expect, it } from 'vitest';
import { inkBands } from './inkBands';

const f = (fid: string, z: number, left: number, top = 100, w = 60, h = 120) => ({ fid, z, left, top, w, h });

describe('ink depth bands (client 2026-12-13: a far member\'s ink never over a near one)', () => {
  it('members apart share a band; an overlapping nearer one starts the next', () => {
    const { band, layerZ } = inkBands([f('a', 10, 0), f('b', 12, 250), f('c', 20, 20)]);
    expect(band.get('a')).toBe(0);
    expect(band.get('b')).toBe(0);
    expect(band.get('c')).toBe(1);
    // the layer over band 0 sits at the nearer band's z (drawn before the figures: under c, over a and b)
    expect(layerZ[0]).toBe(20);
    expect(layerZ[1]).toBeGreaterThan(20);
  });
  it('every member sits between its back layer and its front layer', () => {
    const figs = [f('a', 9, 0), f('b', 10, 30), f('c', 12, 60), f('d', 15, 90), f('e', 20, 120), f('g', 30, 150)];
    const { band, layerZ } = inkBands(figs);
    for (const x of figs) {
      const b = band.get(x.fid)!;
      expect(layerZ[b]!).toBeGreaterThan(x.z);
      if (b > 0) expect(layerZ[b - 1]!).toBeLessThanOrEqual(x.z);
    }
  });
  it('never more than the cap of layers', () => {
    const figs = Array.from({ length: 12 }, (_, i) => f(`m${i}`, i * 2, i * 5));
    expect(inkBands(figs, 4).layerZ.length).toBe(4);
  });
});
