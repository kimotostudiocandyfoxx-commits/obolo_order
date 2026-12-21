import { describe, expect, it } from 'vitest';
import { buildDesign } from './padDesigns';
import type { PadVariant } from '@/lib/moon3d/summon';

describe('summon pad designs', () => {
  for (const v of [1, 2, 3, 4, 5, 6, 7, 8] as PadVariant[]) {
    it(`design ${v}: one cheap mesh with colours, a stand height, some idle marks`, () => {
      const d = buildDesign(v, 1, false);
      const tris = (d.geo.index ? d.geo.index.count : d.geo.attributes.position.count) / 3;
      expect(tris).toBeGreaterThan(100);
      expect(tris).toBeLessThanOrEqual([5, 7, 8].includes(v) ? 2500 : 2000);
      expect(d.geo.attributes.color.count).toBe(d.geo.attributes.position.count);
      expect(d.top).toBeGreaterThan(0.05); expect(d.top).toBeLessThan(0.4);
      expect(d.inst.length).toBeGreaterThan(3);
      expect(d.inst.every((i) => i.length === 12 && i.every(Number.isFinite))).toBe(true);
      const light = buildDesign(v, 1, true);
      expect(light.inst.length).toBeLessThanOrEqual(d.inst.length);
    });
  }
  it('the shells carry a lid: every vertex flagged, some lid, some bowl, a hinge', () => {
    for (const v of [5, 7, 8] as PadVariant[]) {
      const d = buildDesign(v, 1, false);
      const a = d.geo.attributes.aLid;
      expect(a.count).toBe(d.geo.attributes.position.count);
      let lid = 0; for (let i = 0; i < a.count; i++) lid += a.getX(i) > 0.5 ? 1 : 0;
      expect(lid).toBeGreaterThan(a.count * 0.15); expect(lid).toBeLessThan(a.count * 0.7);
      expect(d.lid!.open).toBeGreaterThan(0.8); expect(d.lid!.open).toBeLessThan(1.3);
      expect(d.inst.some((i) => i[3] === 5)).toBe(true); // the soft shadow disc
      expect(d.inst.filter((i) => i[7] === 3).length).toBeGreaterThan(5); // the seam pulse marks
    }
    expect(buildDesign(1, 1, false).lid).toBeUndefined();
  });
  it('pad 9 without the GLB falls back to the procedural clam (same lid, same hinge)', () => {
    const a = buildDesign(9, 1, false), b = buildDesign(8, 1, false);
    expect(a.lid).toEqual(b.lid); expect(a.top).toBe(b.top); expect(a.map).toBeUndefined();
  });
  it('only the dial has phase discs (8 of them) and only the pond reflects', () => {
    for (const v of [1, 2, 3, 4, 5, 6, 7, 8] as PadVariant[]) {
      const d = buildDesign(v, 1, false);
      const phases = d.inst.filter((i) => i[3] === 4);
      expect(phases.length).toBe(v === 4 ? 8 : 0);
      expect(d.dial).toBe(v === 4);
      expect(d.reflect).toBe(v === 6);
    }
    expect(new Set(buildDesign(4, 1, false).inst.filter((i) => i[3] === 4).map((i) => i[10]))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
  });
});
