import { describe, expect, it } from 'vitest';
import { makeFleet, stepFleet } from './boids';

describe('fish schools', () => {
  it('stay together and keep a fixed count', () => {
    const f = makeFleet(3, 12, { x: 0, z: 0 }, [2, 20], 4);
    for (let i = 0; i < 600; i++) stepFleet(f, 1 / 30, { x: 0, z: 0, yaw: 0 }, [2, 20]);
    expect(f.fish.length).toBe(36);
    for (let s = 0; s < 3; s++) {
      const m = f.fish.filter((q) => q.school === s);
      const cx = m.reduce((a, q) => a + q.x, 0) / m.length;
      const cz = m.reduce((a, q) => a + q.z, 0) / m.length;
      expect(Math.max(...m.map((q) => Math.hypot(q.x - cx, q.z - cz)))).toBeLessThan(40);
      expect(m.every((q) => q.y >= 2 && q.y <= 20 && Number.isFinite(q.x))).toBe(true);
    }
  });
  it('a school left far behind comes back ahead', () => {
    const f = makeFleet(2, 8, { x: 0, z: 0 }, [2, 20], 9);
    const sw = { x: 0, z: -600, yaw: 0 };
    for (let i = 0; i < 5; i++) stepFleet(f, 1 / 30, sw, [2, 20]);
    for (const s of f.schools) expect(Math.hypot(s.hx - sw.x, s.hz - sw.z)).toBeLessThan(140);
  });
});
