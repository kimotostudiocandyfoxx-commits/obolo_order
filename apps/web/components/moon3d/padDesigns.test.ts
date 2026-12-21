import { describe, expect, it } from 'vitest';
import { buildDesign } from './padDesigns';

describe('summon pad design', () => {
  it('the procedural clam (the fallback): one cheap mesh with colours, a lid, a hinge, idle marks', () => {
    const d = buildDesign(8, 1, false);
    const tris = (d.geo.index ? d.geo.index.count : d.geo.attributes.position.count) / 3;
    expect(tris).toBeGreaterThan(100); expect(tris).toBeLessThanOrEqual(2500);
    expect(d.geo.attributes.color.count).toBe(d.geo.attributes.position.count);
    expect(d.top).toBeGreaterThan(0.05); expect(d.top).toBeLessThan(0.4);
    expect(d.inst.length).toBeGreaterThan(3);
    expect(d.inst.every((i) => i.length === 12 && i.every(Number.isFinite))).toBe(true);
    expect(buildDesign(8, 1, true).inst.length).toBeLessThanOrEqual(d.inst.length);
    const a = d.geo.attributes.aLid;
    expect(a.count).toBe(d.geo.attributes.position.count);
    let lid = 0; for (let i = 0; i < a.count; i++) lid += a.getX(i) > 0.5 ? 1 : 0;
    expect(lid).toBeGreaterThan(a.count * 0.15); expect(lid).toBeLessThan(a.count * 0.7);
    expect(d.lid!.open).toBeGreaterThan(0.8); expect(d.lid!.open).toBeLessThan(1.3);
    expect(d.inst.some((i) => i[3] === 5)).toBe(true); // the soft shadow disc
    expect(d.inst.filter((i) => i[7] === 3).length).toBeGreaterThan(5); // the seam pulse marks
  });
  it('pad 9 without the GLB falls back to the procedural clam (same lid, same hinge)', () => {
    const a = buildDesign(9, 1, false), b = buildDesign(8, 1, false);
    expect(a.lid).toEqual(b.lid); expect(a.top).toBe(b.top); expect(a.map).toBeUndefined();
  });
});
