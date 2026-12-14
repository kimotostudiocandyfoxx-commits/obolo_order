import { describe, expect, it } from 'vitest';
import { blinkOf, miniFrame } from './mini';

describe('planet minis motion', () => {
  it('a crowd never moves in step (seeded)', () => {
    const a = miniFrame('butterfly', 2, 1, -1);
    const b = miniFrame('butterfly', 2, 4, -1);
    expect(a.lift).not.toBeCloseTo(b.lift, 3);
  });
  it('a tap lifts the kororin higher than its own hops', () => {
    let idle = 0;
    for (let t = 0; t < 6; t += 0.05) idle = Math.max(idle, miniFrame('kororin', t, 3, -1).lift);
    const tapped = miniFrame('kororin', 10.4, 3, 0.37).lift;
    expect(tapped).toBeGreaterThan(idle * 1.5);
  });
  it('the ムーフォー rider waves only after a tap', () => {
    expect(Math.abs(miniFrame('mufo', 1, 2, -1).pose.arm_r?.rot ?? 0)).toBeLessThan(0.5);
    expect(miniFrame('mufo', 1, 2, 0.9).pose.arm_r?.rot ?? 0).toBeGreaterThan(1.5);
  });
  it('blinks are short and rare', () => {
    let closed = 0;
    for (let t = 0; t < 20; t += 0.01) if (blinkOf(t, 5) > 0.5) closed++;
    expect(closed / 2000).toBeLessThan(0.06);
    expect(closed).toBeGreaterThan(0);
  });
});
