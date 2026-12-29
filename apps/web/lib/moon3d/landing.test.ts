import { describe, expect, it } from 'vitest';
import { APPEAR, SINK_H, VANISH, VANISH_BIG, appearBelow, vanishPose } from './landing';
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
  it('the appear rises out of the floor at full size: starts fully below, ends at 0, monotonic, never above the floor', () => {
    expect(appearBelow(0)).toBe(SINK_H); expect(appearBelow(APPEAR.DUR)).toBe(0); expect(appearBelow(APPEAR.DUR + 3)).toBe(0);
    let prev = Infinity; for (let t = 0; t <= APPEAR.DUR; t += 0.02) { const v = appearBelow(t); expect(v).toBeLessThanOrEqual(prev + 1e-9); expect(v).toBeGreaterThanOrEqual(0); prev = v; }
  });
  it('the vanish and the appear are the same motion reversed (the sink ends where the rise starts)', () => { expect(vanishPose(VANISH.DUR).sink).toBeCloseTo(SINK_H, 6); });
});
