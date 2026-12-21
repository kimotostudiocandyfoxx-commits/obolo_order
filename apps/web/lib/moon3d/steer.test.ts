import { describe, expect, it } from 'vitest';
import { HERO_H, SPEED } from './feel';
import { scaleFor } from './scale';
import { WALK } from '@/lib/trip3d/moonWalk';
import { strideFig } from '@/lib/trip3d/gait';
import { BODY_H_FIG, HERO_REF_H_J, RUN_SPEED_J, STEER, WALK_FRAC, WALK_HZ, WALK_SPEED_J, runSpeedJ, cycleRate, runLean, runTarget, speedAt, stepBlend, walkAmt, walkSpeedJ } from './steer';

describe('walk / run steering', () => {
  const h = 3.6;
  it('walks near the hero, runs far out, blends between', () => {
    expect(runTarget(40)).toBe(0); expect(runTarget(STEER.walkEnd)).toBe(0); expect(runTarget(STEER.runFull)).toBe(1); expect(runTarget(300)).toBe(1);
    const m = runTarget((STEER.walkEnd + STEER.runFull) / 2); expect(m).toBeGreaterThan(0.3); expect(m).toBeLessThan(0.7);
    let prev = 0; for (let l = 0; l < 200; l += 5) { const v = runTarget(l); expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
  });
  it('speeds come from the body: cadence x stride x figure scale (walk 4.55, run 7.46 units/s for the default hero), the run is not faster than Jupiter\'s 7.5', () => {
    expect(WALK_SPEED_J).toBeCloseTo(WALK_HZ * strideFig(1, 0) * (HERO_REF_H_J / BODY_H_FIG), 9);
    expect(WALK_SPEED_J).toBeGreaterThan(4.3); expect(WALK_SPEED_J).toBeLessThan(4.8);
    expect(RUN_SPEED_J).toBeGreaterThan(7.2); expect(RUN_SPEED_J).toBeLessThan(7.6); expect(RUN_SPEED_J).toBeLessThanOrEqual(SPEED * 1.02);
    expect(runSpeedJ()).toBe(RUN_SPEED_J); expect(runSpeedJ(HERO_REF_H_J)).toBe(RUN_SPEED_J); expect(walkSpeedJ(HERO_REF_H_J)).toBe(WALK_SPEED_J);
    expect(speedAt(1, h)).toBeCloseTo(runSpeedJ(h), 9); expect(speedAt(0, h)).toBeCloseTo(walkSpeedJ(h), 9);
    expect(walkSpeedJ(h) / h).toBeCloseTo(WALK_FRAC * (SPEED / HERO_H), 9);
    expect(speedAt(0, h)).toBeLessThan(speedAt(1, h)); expect(speedAt(0.5, h)).toBeGreaterThan(speedAt(0, h));
    // a bigger hero takes longer steps: the cadence (cycles / s) stays the same
    expect(walkSpeedJ(7.2) / walkSpeedJ(3.6)).toBeCloseTo(2, 9);
  });
  it('the default hero height used here is the real one (scale.ts, fscale 1.8, standing body)', () => {
    expect(scaleFor(1.8, 'walk').HERO_H_J).toBeCloseTo(HERO_REF_H_J, 2);
    expect(WALK.height).toBe(BODY_H_FIG);
  });
  it('the stick amount ramps gently inside the walk disc and is 1 at its edge; the dead zone is Jupiter\'s 14 px', () => {
    expect(STEER.dead).toBe(14); expect('ringInner' in STEER).toBe(false); expect(walkAmt(STEER.dead)).toBeCloseTo(0.55, 6); expect(walkAmt(STEER.walkEnd)).toBe(1); expect(walkAmt(0)).toBeGreaterThanOrEqual(0.35);
  });
  it('the blend eases (no jump) and settles', () => {
    let b = 0; const a: number[] = []; for (let i = 0; i < 60; i++) { b = stepBlend(b, 1, 1 / 60); a.push(b); }
    expect(a[0]).toBeLessThan(0.2); expect(a[59]).toBeGreaterThan(0.95); for (let i = 1; i < a.length; i++) expect(a[i]).toBeGreaterThan(a[i - 1]);
  });
  it('the walk cycle plays 1x at walking speed and faster running; the lean is only for the run', () => {
    expect(cycleRate(walkSpeedJ(h), h)).toBeCloseTo(1, 6); expect(cycleRate(runSpeedJ(h), h)).toBeGreaterThan(1.2); expect(cycleRate(runSpeedJ(h), h)).toBeLessThanOrEqual(2.2); expect(cycleRate(0, h)).toBe(0.5);
    expect(runLean(walkSpeedJ(h), h)).toBe(0); expect(runLean(runSpeedJ(h), h)).toBeGreaterThan(0.1);
  });
});
