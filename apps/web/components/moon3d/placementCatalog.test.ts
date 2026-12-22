import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs helper (the same validator the server will run)
import { validateGlbBytes } from '../../../../scripts/moonassets/validate-item.mjs';
import { ITEM_LIMITS, itemLimitsOk } from '@/lib/moon3d/itemPlacement';
import { DEFAULT_CATALOG as cat } from '@/lib/moon3d/placementCatalog';
import { SHAPES, bytesOf, trisOf } from './placementItems';

const builtin = cat.filter((c) => c.source === 'builtin'), generated = cat.filter((c) => c.source === 'generated');
describe('the default catalog (procedural placeholders + generated models)', () => {
  it('has unique ids and Japanese names; placeholders have no texture, generated items one', () => {
    expect(cat.length).toBeGreaterThanOrEqual(4); expect(cat.length).toBeLessThanOrEqual(18);
    expect(new Set(cat.map((c) => c.id)).size).toBe(cat.length);
    expect(new Set(cat.map((c) => c.name)).size).toBe(cat.length);
    for (const c of cat) expect(c.name).toMatch(/[\u3040-\u30ff]/);
    for (const c of builtin) expect(c.texture).toBeNull();
    for (const c of generated) expect(c.texture).not.toBeNull();
  });
  for (const c of generated) {
    it(`${c.id}: the metadata is the MEASURED GLB (validate-item.mjs passes; tris, bytes, height, texture)`, () => {
      const buf = readFileSync(join(__dirname, '../../public', c.shape));
      const r = validateGlbBytes(buf);
      expect(r.errors).toEqual([]); expect(r.pass).toBe(true);
      expect(r.report.tris).toBe(c.tris); expect(r.report.bytes).toBe(c.bytes); expect(r.report.textures).toEqual([`${c.texture!.size}x${c.texture!.size}`]);
      expect(r.report.dims.height).toBeCloseTo(c.height, 2);
      expect(r.report.dims.reach).toBeLessThanOrEqual(c.footprintR + 0.5);
      expect(c.footprintR * c.scale).toBeLessThanOrEqual(0.55); expect(itemLimitsOk(c)).toBe(true);
    });
  }
  for (const c of builtin) {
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
  it('the placeholders together are a few thousand triangles', () => { expect(builtin.reduce((s, c) => s + c.tris, 0)).toBeLessThan(5000); });
});
