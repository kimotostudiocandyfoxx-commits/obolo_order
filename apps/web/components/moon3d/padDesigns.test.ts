import { describe, expect, it } from 'vitest';
import { buildDesign } from './padDesigns';
import type { PadVariant } from '@/lib/moon3d/summon';

describe('summon pad designs', () => {
  for (const v of [1, 2, 3, 4, 5, 6] as PadVariant[]) {
    it(`design ${v}: one cheap mesh with colours, a stand height, some idle marks`, () => {
      const d = buildDesign(v, 1, false);
      const tris = (d.geo.index ? d.geo.index.count : d.geo.attributes.position.count) / 3;
      expect(tris).toBeGreaterThan(100);
      expect(tris).toBeLessThanOrEqual(2000);
      expect(d.geo.attributes.color.count).toBe(d.geo.attributes.position.count);
      expect(d.top).toBeGreaterThan(0.05); expect(d.top).toBeLessThan(0.4);
      expect(d.inst.length).toBeGreaterThan(3);
      expect(d.inst.every((i) => i.length === 12 && i.every(Number.isFinite))).toBe(true);
      const light = buildDesign(v, 1, true);
      expect(light.inst.length).toBeLessThanOrEqual(d.inst.length);
    });
  }
  it('only the dial has phase discs (8 of them) and only the pond reflects', () => {
    for (const v of [1, 2, 3, 4, 5, 6] as PadVariant[]) {
      const d = buildDesign(v, 1, false);
      const phases = d.inst.filter((i) => i[3] === 4);
      expect(phases.length).toBe(v === 4 ? 8 : 0);
      expect(d.dial).toBe(v === 4);
      expect(d.reflect).toBe(v === 6);
    }
    expect(new Set(buildDesign(4, 1, false).inst.filter((i) => i[3] === 4).map((i) => i[10]))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
  });
});
