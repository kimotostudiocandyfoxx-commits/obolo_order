import { describe, expect, it } from 'vitest';
import { configureFronts, doorOf, shopsNear, walkable, CELL } from './townWorld';
import { rng } from '@/lib/trip3d/chunks';

configureFronts(Array.from({ length: 6 }, () => ({ w: 3.7, door: [0.5, 0.7, 0.2, 0.3] as [number, number, number, number] })));

describe('the endless town', () => {
  it('is the same every time and has shops everywhere', () => {
    const a = shopsNear(500, -800, 30).map((s) => s.key);
    const b = shopsNear(500, -800, 30).map((s) => s.key);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(4);
  });
  it('lets you walk any way for ever (no wall, no dead end)', () => {
    const r = rng(5);
    for (let n = 0; n < 120; n++) {
      let x = (r() - 0.5) * 400;
      let z = (r() - 0.5) * 400;
      const a = r() * Math.PI * 2;
      const sx = Math.sin(a) * 0.05;
      const sz = -Math.cos(a) * 0.05;
      [x, z] = walkable(x, z, x + 0.001, z);
      for (let k = 0; k < 40; k++) [x, z] = walkable(x, z, x + 0.001, z);
      const x0 = x;
      const z0 = z;
      for (let k = 0; k < 800; k++) [x, z] = walkable(x, z, x + sx, z + sz);
      // 40 units of walking: it must have got away (round a shop or two, never stuck)
      expect(Math.hypot(x - x0, z - z0)).toBeGreaterThan(12);
    }
  });
  it('lets you stand at every door', () => {
    let n = 0;
    for (const s of shopsNear(0, 0, 90)) {
      const d = doorOf(s.key);
      const [x, z] = walkable(d.x, d.z, d.x + 0.01, d.z);
      expect(Math.hypot(x - d.x, z - d.z)).toBeGreaterThan(0.005);
      n++;
    }
    expect(n).toBeGreaterThan(20);
    expect(CELL).toBeGreaterThan(0);
  });
});
