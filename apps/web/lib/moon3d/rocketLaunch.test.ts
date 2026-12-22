import { describe, expect, it } from 'vitest';
import { ANTI, FLY, HOLD, PATH, LAUNCH_TOTAL, PUFFS, RETURN_TOTAL, launchPath, launchSample, returnSample } from './rocketLaunch';

describe('the launch timeline', () => {
  it('anticipates (squash + wobble + a flame starting), then lifts off with an accelerating ease, then fades', () => {
    const a = launchSample(ANTI * 0.5); expect(a.phase).toBe('anti'); expect(a.squash).toBeGreaterThan(0.2); expect(a.u).toBe(0); expect(a.fade).toBe(0);
    let prevU = 0, prevStep = 0;
    for (let t = ANTI; t <= ANTI + PATH; t += 0.25) { const s = launchSample(t), step = s.u - prevU; expect(s.u).toBeGreaterThanOrEqual(prevU); expect(step).toBeGreaterThanOrEqual(prevStep - 1e-9); prevU = s.u; prevStep = step; }
    expect(launchSample(ANTI + PATH).u).toBeCloseTo(1); expect(launchSample(ANTI + FLY).u).toBeCloseTo(1);
    expect(launchSample(ANTI + FLY - 0.1).fade).toBe(0); expect(launchSample(LAUNCH_TOTAL).fade).toBeCloseTo(1); expect(launchSample(LAUNCH_TOTAL + 0.1).phase).toBe('gone');
  });
  it('the camera follows a little, pulls back and settles on the planet', () => {
    const a = launchSample(ANTI + 1), b = launchSample(ANTI + 4), c = launchSample(ANTI + FLY);
    expect(a.follow).toBeGreaterThan(0.05); expect(b.pull).toBeGreaterThan(a.pull); expect(c.pull).toBeCloseTo(1); expect(c.settle).toBeCloseTo(1); expect(c.grow).toBeGreaterThan(1.5);
  });
  it('the puffs are all inside the anticipation and the first moments of the climb, in order', () => {
    for (let i = 1; i < PUFFS.length; i++) expect(PUFFS[i]).toBeGreaterThan(PUFFS[i - 1]); expect(PUFFS[PUFFS.length - 1]).toBeLessThan(ANTI + 1.5);
  });
  it('the rocket stays a small rocket near the planet for a while, then dwindles before the fade', () => {
    expect(launchSample(ANTI + PATH).shrink).toBeGreaterThan(0.9); expect(launchSample(ANTI + FLY - 0.3).shrink).toBeLessThan(0.1); expect(launchSample(ANTI + 1).shrink).toBe(1);
  });
  it('reduced motion is a short fade only', () => {
    const s0 = launchSample(0, true), s1 = launchSample(0.8, true); expect(s0.u).toBe(0); expect(s0.flame).toBe(0); expect(s1.fade).toBe(1); expect(s1.phase).toBe('gone');
  });
  it('the path starts at the pad going straight up, bends toward the target and ends there', () => {
    const s = { x: 1, y: 0.5, z: 2 }, e = { x: -30, y: 40, z: -90 };
    const p0 = launchPath(s, e, 10, 0), p1 = launchPath(s, e, 10, 1), pm = launchPath(s, e, 10, 0.3);
    expect(p0.p).toEqual(s); expect(p0.d.y).toBeCloseTo(1); expect(Math.hypot(p0.d.x, p0.d.z)).toBeLessThan(1e-9);
    expect(p1.p.x).toBeCloseTo(e.x); expect(p1.p.z).toBeCloseTo(e.z); expect(pm.p.y).toBeGreaterThan(0.5); expect(pm.d.z).toBeLessThan(0);
    for (const u of [0, 0.2, 0.5, 0.9, 1]) { const d = launchPath(s, e, 10, u).d; expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1); }
  });
  it('the return: a hold in the dark, then the scene comes back', () => {
    expect(returnSample(0).fade).toBe(1); expect(returnSample(0).back).toBe(false); expect(returnSample(HOLD).back).toBe(true); expect(returnSample(RETURN_TOTAL).fade).toBeCloseTo(0);
  });
});
