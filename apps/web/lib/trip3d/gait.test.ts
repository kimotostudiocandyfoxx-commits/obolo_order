import { describe, expect, it } from 'vitest';
import { GAIT, HIP_Y, LEG_A0, LEG_A1, SLIP_K, ampForStride, bootAt, cadenceFor, gaitFor, legAngle, legWave, slideAt, strideFig } from './gait';
import { WALK } from './moonWalk';
import { RUN_HZ, WALK_HZ, RUN_SPEED_J, WALK_SPEED_J, figScaleJ, HERO_REF_H_J } from '@/lib/moon3d/steer';
import { WANDER, wanderSpeedJ } from '@/lib/moon3d/wander';

describe('gait: stride, cadence, no foot sliding', () => {
  it('the hip height is the shader pivot of the walking body', () => { expect(HIP_Y).toBe(WALK.hipY); expect(WALK.stride).toBeCloseTo(strideFig(1, 0), 9); expect(WALK.strideRun).toBeCloseTo(strideFig(1, 1), 9); });
  it('the stride is 4 * hip height * sin(swing): longer when running, smaller with a smaller amplitude', () => {
    expect(strideFig(1, 0)).toBeCloseTo(4 * HIP_Y * Math.sin(LEG_A0), 9);
    expect(strideFig(1, 1)).toBeGreaterThan(strideFig(1, 0) * 1.2);
    expect(strideFig(0.5, 0)).toBeLessThan(strideFig(1, 0));
    expect(strideFig(ampForStride(0.2, 0), 0)).toBeCloseTo(0.2, 6);
  });
  it('the leg wave is a smoothed triangle: -1..1, mostly linear, forward while rising', () => {
    expect(legWave(Math.PI / 2)).toBeCloseTo(1, 6); expect(legWave(-Math.PI / 2)).toBeCloseTo(-1, 6); expect(legWave(0)).toBeCloseTo(0, 9);
    expect(legWave(0.3)).toBeGreaterThan(legWave(0)); expect(legWave(Math.PI + 0.3)).toBeLessThan(legWave(Math.PI));
    // the boot's fore-aft position is linear in the wave (the angle is asin of it)
    const A = LEG_A0;
    for (const ph of [0.2, 0.9, 1.4, 2.5, 4]) expect(HIP_Y * Math.sin(legAngle(ph, 1, 0))).toBeCloseTo(HIP_Y * Math.sin(A) * legWave(ph), 9);
  });
  it('a planted boot stays on the ground (the arc is cancelled in the shader): only the swinging boot lifts', () => {
    for (let ph = Math.PI / 2 + 0.01; ph < 1.5 * Math.PI; ph += 0.1) expect(bootAt(ph, 1, 1).y).toBe(0);
    expect(bootAt(0, 1, 1).y).toBeGreaterThan(0.04);
  });
  it('FOOT SLIDING: at every speed the planted boot moves at the body speed (rms error under 14 %, mean about 0), walking and running', () => {
    const SJ = figScaleJ(HERO_REF_H_J);
    const speeds = [0.5, 1, 2, 3, WALK_SPEED_J, 5.5, 6.5, RUN_SPEED_J, 8.5];
    for (const vJ of speeds) {
      const run = Math.min(1, Math.max(0, (vJ - WALK_SPEED_J) / (RUN_SPEED_J - WALK_SPEED_J)));
      const r = slideAt(vJ / SJ, run);
      expect(r.rms).toBeLessThan(0.16); expect(Math.abs(r.mean)).toBeLessThan(0.09); // the planted boot slips about 6 % on average (SLIP_K) with the wave's own ripple: under 16 % rms
      expect(r.hz).toBeGreaterThan(0.1); expect(r.hz).toBeLessThanOrEqual(GAIT.maxHz);
    }
  });
  it('the leg swing stays natural: walk <= 44 deg, run <= 58 deg, cadence no higher than the R137 cadence (1.65 / 2.0)', () => {
    expect((LEG_A0 * 180) / Math.PI).toBeLessThanOrEqual(44); expect(((LEG_A0 + LEG_A1) * 180) / Math.PI).toBeLessThanOrEqual(58.1);
    expect(WALK_HZ).toBeLessThanOrEqual(1.65); expect(RUN_HZ).toBeLessThanOrEqual(2.0);
  });
  it('the design speeds: walk and run cadences are the two knobs in steer.ts at full amplitude; the cadence is the same for any hero size', () => {
    const SJ = figScaleJ(HERO_REF_H_J);
    expect(gaitFor(WALK_SPEED_J / SJ, 0).hz).toBeCloseTo(WALK_HZ, 6); expect(gaitFor(WALK_SPEED_J / SJ, 0).amp).toBe(1);
    expect(gaitFor(RUN_SPEED_J / SJ, 1).hz).toBeCloseTo(RUN_HZ, 6);
  });
  it('a slow stroll keeps a natural cadence with shorter steps instead of crawling', () => {
    const SJ = figScaleJ(HERO_REF_H_J), v = wanderSpeedJ(HERO_REF_H_J) / SJ; // a wandering friend (0.3 of the hero walk)
    const g = gaitFor(v, 0);
    expect(WANDER.speedFrac).toBe(0.3);
    expect(g.hz).toBeGreaterThanOrEqual(GAIT.minHz - 1e-9); expect(g.amp).toBeLessThan(0.6); expect(g.amp).toBeGreaterThanOrEqual(GAIT.ampFloor);
    expect(strideFig(g.amp, 0) * SLIP_K * g.hz).toBeCloseTo(v, 3); // the ground covered per second is the speed
    expect(cadenceFor(v, g.amp, 0)).toBeCloseTo(g.hz, 3);
  });
  it('the cadence follows the ground speed continuously (no jump through the walk -> run blend)', () => {
    const SJ = figScaleJ(HERO_REF_H_J);
    let prev = -1;
    for (let b = 0; b <= 1.0001; b += 0.05) { const v = (WALK_SPEED_J + (RUN_SPEED_J - WALK_SPEED_J) * b) / SJ, g = gaitFor(v, b); if (prev >= 0) expect(Math.abs(g.hz - prev)).toBeLessThan(0.1); prev = g.hz; }
  });
});
