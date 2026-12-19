import { describe, expect, it } from 'vitest';

import { flyerXZ } from './ring';
describe('room flyers', () => {
  it('always wander behind the ring (farther than the front frames, never inside the ring)', () => {
    for (let a = 0; a < 7; a += 0.05)
      for (const r of [1, 2.7, 4, 6]) {
        const [x, z] = flyerXZ(a, r);
        expect(z).toBeLessThan(-0.4);
        expect(Math.hypot(x, z / 0.85)).toBeGreaterThan(2.05 + 0.5);
      }
  });
});
