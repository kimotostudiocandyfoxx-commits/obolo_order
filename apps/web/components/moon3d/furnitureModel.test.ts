import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FURNITURE, FURN_SCALE, spotOf, statesOf } from '@/lib/moon3d/furniture';
import { defaultLayout, rotate, swapVariant } from '@/lib/moon3d/furnitureLayout';
import { BUILDERS, awakeGeometry, buildFurniture, sleepGeometry, trisOf } from './furnitureModel';

describe('the procedural furniture', () => {
  it('every theme builds, stands on y = 0, fits its footprint and height (a little slack for the cute bits)', () => {
    for (const f of FURNITURE) {
      const g = awakeGeometry(f.theme); g.computeBoundingBox();
      const b = g.boundingBox!;
      expect(b.min.y).toBeGreaterThanOrEqual(-0.01);
      expect(b.max.y * FURN_SCALE).toBeLessThanOrEqual(f.height + 0.15);
      expect(b.max.y * FURN_SCALE).toBeGreaterThan(f.height * 0.5);
      expect(Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.z), Math.abs(b.max.z)) * FURN_SCALE).toBeLessThan(0.55); // inside the spot's ring (r 0.55)
      expect(trisOf(g)).toBeLessThan(900);
    }
    expect(Object.keys(BUILDERS)).toHaveLength(10); // 8 defaults + 2 second designs
  });
  it('a sleeping piece is a small simple shape of the same height', () => {
    for (const f of FURNITURE) { const g = sleepGeometry(f); g.computeBoundingBox(); expect(trisOf(g)).toBeLessThan(500); expect(g.boundingBox!.max.y).toBeCloseTo(f.height * 0.97 + f.footprintR * 1.1 * 0.16, 1); }
  });
  it('all eight in one geometry: one draw, within the Moon budget (about 3k triangles), each at its spot', () => {
    const g = buildFurniture(statesOf());
    expect(g.attributes.color).toBeTruthy();
    expect(trisOf(g)).toBeLessThan(4500);
    g.computeBoundingBox();
    const P = g.attributes.position as THREE.BufferAttribute;
    let rMax = 0, rMin = 99; for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getZ(i)); rMax = Math.max(rMax, r); rMin = Math.min(rMin, r); }
    expect(rMax).toBeLessThan(6.1 + 0.6); expect(rMin).toBeGreaterThan(6.1 - 0.6); // every vertex on the ring, clear of the sofa's cloud ring (2.3) and the friends (7.7)
    const everyAwake = buildFurniture(Object.fromEntries(FURNITURE.map((f) => [f.id, 'active' as const])));
    expect(trisOf(everyAwake)).toBeLessThan(5500);
    // the Jupiter piece's own vertices sit round its spot
    const s = spotOf(FURNITURE[0]), pos = g.attributes.position as THREE.BufferAttribute;
    let near = 0; for (let i = 0; i < pos.count; i++) if (Math.hypot(pos.getX(i) - s.x, pos.getZ(i) - s.z) < 0.45) near++;
    expect(near).toBeGreaterThan(100);
  });
  it('the second designs build and fit; a swap or a turn rebuilds the same one-geometry piece', () => {
    for (const t of ['bonsai', 'musicbox'] as const) { const g = BUILDERS[t](); g.computeBoundingBox(); expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01); expect(g.boundingBox!.max.y).toBeLessThan(1); expect(trisOf(g)).toBeLessThan(900); }
    const st = statesOf(), a = buildFurniture(st, defaultLayout()), b = buildFurniture(st, swapVariant(rotate(defaultLayout(), 'jupiter', 2), 'mercury', 1));
    expect(b.attributes.position.count).not.toBe(a.attributes.position.count); // the music box has other parts than the jelly lamp
    expect(trisOf(b)).toBeLessThan(5500);
    const P = (g: THREE.BufferGeometry) => { const p = g.attributes.position as THREE.BufferAttribute; let x = 0; for (let i = 0; i < p.count; i++) x += p.getX(i) * (i % 7 + 1); return x; };
    expect(P(buildFurniture(st, rotate(defaultLayout(), 'jupiter', 1)))).not.toBeCloseTo(P(a), 3); // turned: the vertices moved
  });
});
