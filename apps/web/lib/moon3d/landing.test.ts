import { describe, expect, it } from 'vitest';
import { APPEAR, VANISH, VANISH_BIG, appearK, vanishPose } from './landing';
describe('the rocket sinks into the ground', () => {
  it('starts at rest, ends fully under the ground, monotonic', () => {
    expect(vanishPose(0)).toEqual({ k: 0, sink: 0 });
    let prev = -1; for (let t = 0; t <= VANISH.DUR + 0.2; t += 0.02) { const s = vanishPose(t).sink; expect(s).toBeGreaterThanOrEqual(prev - 1e-9); prev = s; }
    expect(vanishPose(VANISH.DUR).sink).toBeGreaterThan(1);
    expect(vanishPose(VANISH.DUR + 5).k).toBe(1);
  });
  it('the strokes come before it is gone, in order', () => {
    const a = [...VANISH.strokeAt]; expect(a).toEqual([...a].sort((x, y) => x - y));
    expect(a[a.length - 1]).toBeLessThan(VANISH.DUR * 0.6);
  });
});

describe('big strokes and the appear', () => {
  it('the vanish strokes are bigger and more numerous than the plaza default (1x, 1x)', () => { expect(VANISH_BIG.scale).toBeGreaterThan(2); expect(VANISH_BIG.count).toBeGreaterThan(2); expect(VANISH.strokeAt.length).toBeGreaterThanOrEqual(8); });
  it('the appear rises from nothing to full size, overshoot small, ends at exactly 1', () => {
    expect(appearK(0)).toBe(0); expect(appearK(APPEAR.DUR)).toBe(1); expect(appearK(APPEAR.DUR + 3)).toBe(1);
    let max = 0; for (let t = 0; t <= APPEAR.DUR; t += 0.02) max = Math.max(max, appearK(t)); expect(max).toBeLessThan(1.15);
    expect(appearK(APPEAR.DUR * 0.3)).toBeGreaterThan(0.2);
  });
});
