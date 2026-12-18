import { describe, expect, it } from 'vitest';
import { frameRadiusFor } from './layout';

describe('the round picture layout', () => {
  it('phone portrait: the ring ~76 % of the width (its wings fill out the rest), a little above the middle', () => {
    const f = frameRadiusFor(390, 844);
    expect((2 * f.r) / 390).toBeGreaterThanOrEqual(0.74);
    expect((2 * f.r) / 390).toBeLessThanOrEqual(0.8);
    expect(f.cy).toBeLessThan(844 / 2);
    expect(f.cy - f.r).toBeGreaterThan(0);
  });
  it('landscape / big screens scale with the short side', () => {
    const a = frameRadiusFor(1920, 1080), b = frameRadiusFor(1280, 720);
    expect((2 * a.r) / 1080).toBeGreaterThanOrEqual(0.78);
    expect(a.r / b.r).toBeCloseTo(1.5, 1);
    expect(a.cx).toBe(960);
  });
  it('a squarish window stays inside the height', () => {
    const f = frameRadiusFor(800, 820);
    expect(f.cy + f.r).toBeLessThan(820);
    expect(f.cy - f.r).toBeGreaterThan(0);
  });
});
