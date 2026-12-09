import { describe, expect, it } from 'vitest';
import { floorPlaceY, placeLineY } from './placeFloor';

const MOON = { aspect: 1152 / 2048, floor: 0.865 };

describe('the Moon floor under the feet (client 2026-12-09)', () => {
  for (const [name, w, h, feetY] of [
    ['iPad upright', 820, 1180, 1030],
    ['iPad landscape', 1180, 820, 670],
  ] as const) {
    it(`${name}: the floor line lands on the stage's bottom`, () => {
      const r = floorPlaceY({ w, h, ...MOON, feetY });
      expect(Math.abs(placeLineY(r.oy, r.dh, h, MOON.floor) - feetY)).toBeLessThan(1);
      expect(r.py).toBeGreaterThan(0.3);
      expect(r.py).toBeLessThanOrEqual(1);
    });
  }
  it('a phone has no spare height: the usual position, the floor near the bottom anyway', () => {
    const r = floorPlaceY({ w: 390, h: 844, ...MOON, feetY: 694 });
    expect(r.py).toBe(0.3);
    expect(placeLineY(r.oy, r.dh, 844, MOON.floor)).toBeGreaterThan(694 - 60);
  });
});
