import { describe, expect, it } from 'vitest';
import type { Motion } from './adapter';
import { popAt, camTarget, idleAt, motionAt, nextBlink, REST } from './motion';

const ALL: Motion[] = ['none', 'nod', 'hop', 'jolt', 'sway', 'shake', 'tremble', 'droop', 'shrink'];

describe('chibi motion', () => {
  it('every reaction is bounded and comes back to rest', () => {
    for (const k of ALL) {
      for (let t = 0; t < 6; t += 0.01) {
        const p = motionAt(k, t);
        expect(Math.abs(p.y)).toBeLessThan(0.06);
        expect(Math.abs(p.x)).toBeLessThan(0.02);
        expect(Math.abs(p.rot)).toBeLessThan(0.07);
        expect(p.sy).toBeGreaterThan(0.93);
        expect(p.sy).toBeLessThan(1.07);
      }
      const end = motionAt(k, 6);
      expect(Math.abs(end.rot) + Math.abs(end.y) + Math.abs(end.sy - 1)).toBeLessThan(0.002);
    }
    expect(motionAt('hop', -1)).toEqual(REST);
  });
  it('a hop goes up, a droop goes down', () => {
    const ys = Array.from({ length: 60 }, (_, i) => motionAt('hop', i / 40).y);
    expect(Math.min(...ys)).toBeLessThan(-0.02);
    expect(motionAt('droop', 1).sy).toBeLessThan(0.97);
  });
  it('breathing is tiny', () => {
    for (let t = 0; t < 10; t += 0.1) expect(Math.abs(idleAt(t).sy - 1)).toBeLessThan(0.01);
  });
  it('blinks every 2.6 to 5.6 s, the same for the same friend', () => {
    const a = nextBlink(0, 3);
    expect(a).toBeGreaterThan(2.5);
    expect(a).toBeLessThan(5.7);
    expect(nextBlink(0, 3)).toBe(a);
  });
  it('the camera pushes in, holds, releases after the line; ひかえめ (push 0) stays put', () => {
    expect(camTarget(0.12, false, 0.5, 2)).toBeCloseTo(1.12);
    expect(camTarget(0.12, false, 4, 2)).toBe(1);
    expect(camTarget(0.07, true, 1, 4)).toBeLessThan(camTarget(0.07, true, 3.5, 4));
    expect(camTarget(0, false, 1, 2)).toBe(1);
  });
  it('the pop-zoom bumps and settles', () => {
    expect(popAt(0.1)).toBeGreaterThan(1.01);
    expect(popAt(1)).toBeCloseTo(1, 2);
    expect(popAt(-1)).toBe(1);
  });
});
