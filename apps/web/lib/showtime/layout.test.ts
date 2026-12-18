import { describe, expect, it } from 'vitest';
import { frameRadiusFor } from './layout';

describe('the round picture layout', () => {
  it('phone portrait: the winged frame (1.6 ring diameters) fills the width, a little above the middle', () => {
    const f = frameRadiusFor(390, 844);
    expect((2 * f.r * 1.6) / 390).toBeGreaterThanOrEqual(0.95);
    expect((2 * f.r * 1.6) / 390).toBeLessThanOrEqual(1.0);
    expect(f.cy).toBeLessThan(844 / 2);
    expect(f.cy - f.r).toBeGreaterThan(0);
  });
  it('landscape / big screens scale with the short side', () => {
    const a = frameRadiusFor(1920, 1080), b = frameRadiusFor(1280, 720);
    expect((2 * a.r) / 1080).toBeGreaterThanOrEqual(0.7);
    expect(a.r / b.r).toBeCloseTo(1.5, 1);
    expect(a.cx).toBe(960);
  });
  it('a squarish window stays inside the height', () => {
    const f = frameRadiusFor(800, 820);
    expect(f.cy + f.r).toBeLessThan(820);
    expect(f.cy - f.r).toBeGreaterThan(0);
  });
});

import { SOFA_SPOT, seatFrame } from '@/components/showtime/meadowSofa';
describe('the sofa by My Tree', () => {
  it('sits near the root, its back to the trunk, the seat facing out (the seated view looks away from the tree)', () => {
    const d = Math.hypot(SOFA_SPOT.x, SOFA_SPOT.z);
    expect(d).toBeLessThan(6.5);
    expect(d).toBeGreaterThan(4);
    const { fwd } = seatFrame();
    // forward is (almost exactly) along the radial direction away from the trunk
    expect((fwd.x * SOFA_SPOT.x + fwd.z * SOFA_SPOT.z) / d).toBeGreaterThan(0.999);
    // clear of the door / path (the south face, |x| < 2.5)
    expect(Math.abs(SOFA_SPOT.x)).toBeGreaterThan(2.5);
  });
});
