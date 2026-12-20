import { describe, expect, it } from 'vitest';
import { HERO_H, SPEED } from './feel';
import { RUN_SPEED_J, STEER, WALK_FRAC, runSpeedJ, cycleRate, runLean, runTarget, speedAt, stepBlend, walkAmt, walkSpeedJ } from './steer';

describe('walk / run steering', () => {
  const h = 3.6;
  it('walks near the hero, runs far out, blends between', () => {
    expect(runTarget(40)).toBe(0); expect(runTarget(STEER.walkEnd)).toBe(0); expect(runTarget(STEER.runFull)).toBe(1); expect(runTarget(300)).toBe(1);
    const m = runTarget((STEER.walkEnd + STEER.runFull) / 2); expect(m).toBeGreaterThan(0.3); expect(m).toBeLessThan(0.7);
    let prev = 0; for (let l = 0; l < 200; l += 5) { const v = runTarget(l); expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
  });
  it("run = RUN_SPEED_J (10 u/s, faster than Jupiter's 7.5), walk = 0.55 of Jupiter's in hero heights per second (unchanged)", () => {
    expect(RUN_SPEED_J).toBe(10); expect(RUN_SPEED_J).toBeGreaterThan(SPEED * 1.25); expect(runSpeedJ()).toBe(RUN_SPEED_J);
    expect(speedAt(1, h)).toBe(RUN_SPEED_J);
    expect(walkSpeedJ(h)).toBeCloseTo(0.55 * (7.5 / 2.9) * h, 9); // walk keeps Jupiter's number
    expect(walkSpeedJ(h) / h).toBeCloseTo(WALK_FRAC * (SPEED / HERO_H), 9);
    expect(speedAt(0, h)).toBeLessThan(speedAt(1, h)); expect(speedAt(0.5, h)).toBeGreaterThan(speedAt(0, h));
  });
  it('the stick amount ramps gently inside the walk disc and is 1 at its edge; the dead zone is Jupiter\'s 14 px', () => {
    expect(STEER.dead).toBe(14); expect('ringInner' in STEER).toBe(false); expect(walkAmt(STEER.dead)).toBeCloseTo(0.55, 6); expect(walkAmt(STEER.walkEnd)).toBe(1); expect(walkAmt(0)).toBeGreaterThanOrEqual(0.35);
  });
  it('the blend eases (no jump) and settles', () => {
    let b = 0; const a: number[] = []; for (let i = 0; i < 60; i++) { b = stepBlend(b, 1, 1 / 60); a.push(b); }
    expect(a[0]).toBeLessThan(0.2); expect(a[59]).toBeGreaterThan(0.95); for (let i = 1; i < a.length; i++) expect(a[i]).toBeGreaterThan(a[i - 1]);
  });
  it('the walk cycle plays 1x at walking speed and faster running; the lean is only for the run', () => {
    expect(cycleRate(walkSpeedJ(h), h)).toBeCloseTo(1, 6); expect(cycleRate(RUN_SPEED_J, h)).toBeGreaterThan(1.2); expect(cycleRate(RUN_SPEED_J, h)).toBeLessThanOrEqual(2.2); expect(cycleRate(0, h)).toBe(0.5);
    expect(runLean(walkSpeedJ(h), h)).toBe(0); expect(runLean(RUN_SPEED_J, h)).toBeGreaterThan(0.1);
  });
});
