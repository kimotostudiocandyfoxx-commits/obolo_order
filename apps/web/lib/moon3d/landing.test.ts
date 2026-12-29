import { describe, expect, it } from 'vitest';
import { VANISH, vanishPose } from './landing';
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
