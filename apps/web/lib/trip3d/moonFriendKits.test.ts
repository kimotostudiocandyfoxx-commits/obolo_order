import { describe, expect, it } from 'vitest';
import { MOON_FLOAT, SPARKS, floatBodyGeometry, moonNeckShift, moonPose, sparkGeometry } from '@/lib/trip3d/moonFriendKits';
import { createMoonFriendKits } from '@/lib/trip3d/moonFriendKits';
import { createFriendKits } from '@/lib/trip3d/friendKits';

const tris = (g: { index: { count: number } | null; attributes: { position: { count: number } } }) => (g.index ? g.index.count : g.attributes.position.count) / 3;

describe('moon friend kit', () => {
  it('has the same factory signature as the Jupiter kit (swappable with one line)', () => {
    expect(createMoonFriendKits.length).toBe(createFriendKits.length);
  });
  it('is cheap: the body under 500 triangles (Jupiter rider: 372), the sparks 2 per dab', () => {
    const b = floatBodyGeometry();
    expect(tris(b)).toBeLessThan(500);
    expect(tris(b)).toBeGreaterThan(150);
    expect(tris(sparkGeometry())).toBe(SPARKS.length * 2);
  });
  it('floats: no part of the body goes under its feet height', () => {
    const b = floatBodyGeometry();
    b.computeBoundingBox();
    expect(b.boundingBox!.min.y).toBeGreaterThanOrEqual(MOON_FLOAT.feet - 0.03);
    expect(MOON_FLOAT.hover).toBeGreaterThan(0);
  });
  it('the pose is small and slow, and always the same for the same time', () => {
    for (let t = 0; t < 60; t += 0.37) {
      const p = moonPose(t, 1.3, 1);
      expect(Math.abs(p.bob)).toBeLessThan(0.035);
      expect(Math.abs(p.roll)).toBeLessThan(0.1);
      expect(Math.abs(p.pitch)).toBeLessThan(0.2);
      expect(moonPose(t, 1.3, 1)).toEqual(p);
    }
  });
  it('the head follows the lean only a little', () => {
    const s = moonNeckShift({ bob: 0, roll: 0.1, pitch: -0.1, yaw: 0 });
    expect(Math.hypot(s.dx, s.dy, s.dz)).toBeLessThan(0.03);
    expect(moonNeckShift({ bob: 0, roll: 0, pitch: 0, yaw: 0 })).toEqual({ dx: 0, dy: 0, dz: 0 });
  });
});
