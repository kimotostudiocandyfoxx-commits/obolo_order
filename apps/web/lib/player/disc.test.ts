import { describe, expect, it } from 'vitest';
import { DISC_SPEED, settleAt, spinOn, uprightTarget } from './disc';

describe('the floating record: spins while playing, settles upright on pause (client 2026-12-05)', () => {
  it('spins at one turn in 9 s and stays in 0..360', () => {
    expect(spinOn(0, 1000)).toBeCloseTo(DISC_SPEED);
    expect(spinOn(350, 1000)).toBeCloseTo((350 + DISC_SPEED) % 360);
  });
  it('settles the short way to upright', () => {
    expect(uprightTarget(170)).toBe(0);
    expect(uprightTarget(190)).toBe(360);
    expect(uprightTarget(-30)).toBe(360);
  });
  it('the ease ends upright (an upside-down stop ends at 0 or 360)', () => {
    expect(settleAt(180, 1) % 360).toBe(0);
    expect(settleAt(270, 1)).toBe(360);
    expect(settleAt(90, 0)).toBe(90);
    expect(settleAt(90, 0.5)).toBeGreaterThan(0);
    expect(settleAt(90, 0.5)).toBeLessThan(90);
  });
});
