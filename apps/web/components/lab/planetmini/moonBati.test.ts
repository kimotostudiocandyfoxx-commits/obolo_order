import { describe, expect, it } from 'vitest';
import { FLAP_RATE, SQUASH_RATE, flapAngle, parseCarry, parseWing, rng, stepPendulum, tipLag, MOON_CARRY_DEFAULT, MOON_WING_DEFAULT } from './moonBati';

describe('moon Bati logic', () => {
  it('flap uses the Jupiter Bati rates: 0.18 + 0.22 sin(6.5 t)', () => {
    expect(FLAP_RATE).toBe(6.5); expect(SQUASH_RATE).toBe(2.4);
    expect(flapAngle(0)).toBeCloseTo(0.18, 6);
    expect(flapAngle(Math.PI / 2 / 6.5)).toBeCloseTo(0.4, 6);
    expect(flapAngle(Math.PI / 2 / 6.5, 0.45)).toBeCloseTo(0.18 + 0.22 * 0.45, 6);
  });
  it('the tip lags the root: zero amplitude gives no lag, the lag is bounded', () => {
    expect(Math.abs(tipLag(1, 0))).toBe(0);
    for (let t = 0; t < 3; t += 0.01) expect(Math.abs(tipLag(t))).toBeLessThanOrEqual(0.17);
  });
  it('parses the ?batiwing / ?carry values with defaults', () => {
    expect(parseWing('2')).toBe(2); expect(parseWing('9')).toBe(MOON_WING_DEFAULT); expect(parseWing(null)).toBe(MOON_WING_DEFAULT);
    expect(parseCarry('3')).toBe(3); expect(parseCarry('x')).toBe(MOON_CARRY_DEFAULT);
  });
  it('the lantern pendulum is damped (decays) and driven (moves under a push)', () => {
    let p = { a: 0.5, v: 0 };
    for (let i = 0; i < 600; i++) p = stepPendulum(p, 0, 1 / 60);
    expect(Math.abs(p.a)).toBeLessThan(0.01);
    let q = { a: 0, v: 0 }, mx = 0;
    for (let i = 0; i < 120; i++) { q = stepPendulum(q, 8, 1 / 60); mx = Math.max(mx, Math.abs(q.a)); }
    expect(mx).toBeGreaterThan(0.05);
  });
  it('the seeded brush generator is deterministic', () => {
    const a = rng(7), b = rng(7); expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
