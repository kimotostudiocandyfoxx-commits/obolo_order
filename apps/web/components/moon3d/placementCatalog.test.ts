import { describe, expect, it } from 'vitest';
import { ITEM_LIMITS, itemLimitsOk } from '@/lib/moon3d/itemPlacement';
import { DEFAULT_CATALOG as cat } from '@/lib/moon3d/placementCatalog';
import { SHAPES, bytesOf, trisOf } from './placementItems';

describe('the default catalog (procedural placeholders)', () => {
  it('has 4 to 6 items with unique ids and Japanese names, no texture', () => {
    expect(cat.length).toBeGreaterThanOrEqual(4); expect(cat.length).toBeLessThanOrEqual(6);
    expect(new Set(cat.map((c) => c.id)).size).toBe(cat.length);
    for (const c of cat) { expect(c.name).toMatch(/[\u3040-\u30ff]/); expect(c.texture).toBeNull(); expect(c.source).toBe('builtin'); }
  });
  for (const c of cat) {
    it(`${c.id}: the metadata is the MEASURED geometry (tris, bytes, height, footprint) and inside every limit`, () => {
      const g = SHAPES[c.shape]();
      const b = g.boundingBox!;
      expect(trisOf(g)).toBe(c.tris); expect(bytesOf(g)).toBe(c.bytes);
      expect(c.tris).toBeLessThanOrEqual(ITEM_LIMITS.builtinMaxTris);
      expect(c.bytes).toBeLessThanOrEqual(ITEM_LIMITS.maxBytes);
      expect(b.min.y).toBeCloseTo(0, 5); // stands on the floor
      expect(b.max.y).toBeCloseTo(c.height, 1);
      const reach = Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.z), Math.abs(b.max.z));
      expect(reach).toBeLessThanOrEqual(c.footprintR + 0.5); // the model never reaches far past its collider
      expect(c.footprintR * c.scale).toBeLessThanOrEqual(0.55); // fits a spot ring
      expect(itemLimitsOk(c)).toBe(true);
      expect(g.attributes.color).toBeTruthy(); expect(g.attributes.uv).toBeUndefined(); expect(g.attributes.normal).toBeTruthy();
      const pos = g.attributes.position.array as Float32Array;
      expect(pos.every(Number.isFinite)).toBe(true);
    });
  }
  it('the whole catalog is a few thousand triangles', () => { expect(cat.reduce((s, c) => s + c.tris, 0)).toBeLessThan(5000); });
});
