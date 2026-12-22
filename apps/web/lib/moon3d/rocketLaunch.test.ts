import { describe, expect, it } from 'vitest';
import { ANTI, COVER_AT, HOLD, LAUNCH_TOTAL, PATH, PUFFS, RETURN_TOTAL, launchPath, launchSample, returnSample } from './rocketLaunch';
import { COVER_S, UNCOVER_S } from './brushCover';

describe('the launch timeline', () => {
  it('anticipates (squash + wobble + a flame starting), then lifts off with an accelerating ease', () => {
    const a = launchSample(ANTI * 0.5); expect(a.phase).toBe('anti'); expect(a.squash).toBeGreaterThan(0.2); expect(a.u).toBe(0); expect(a.cover).toBe(0);
    let prevU = 0, prevStep = 0;
    for (let t = ANTI; t <= ANTI + COVER_AT + COVER_S; t += 0.25) { const s = launchSample(t), step = s.u - prevU; expect(s.u).toBeGreaterThanOrEqual(prevU); expect(step).toBeGreaterThanOrEqual(prevStep - 1e-9); prevU = s.u; prevStep = step; }
  });
  it('the rocket never reaches the planet: the flight is cut while it is still flying toward it (u stays well under 1)', () => {
    expect(launchSample(LAUNCH_TOTAL).u).toBeLessThan(0.6); expect(launchSample(LAUNCH_TOTAL).u).toBeGreaterThan(0.3);
    for (let t = 0; t <= LAUNCH_TOTAL + 1; t += 0.2) { const s = launchSample(t); expect(s.shrink).toBe(1); expect(s.flame).toBeGreaterThanOrEqual(s.phase === 'anti' ? 0 : 1); }
  });
  it('the brush cover starts while the rocket flies, takes about 3 s, and is complete exactly at the end', () => {
    expect(launchSample(ANTI + COVER_AT - 0.01).cover).toBe(0); expect(launchSample(ANTI + COVER_AT + 0.3).cover).toBeGreaterThan(0);
    let prev = 0; for (let t = ANTI + COVER_AT; t <= LAUNCH_TOTAL; t += 0.1) { const c = launchSample(t).cover; expect(c).toBeGreaterThanOrEqual(prev - 1e-9); prev = c; }
    expect(launchSample(LAUNCH_TOTAL).cover).toBeCloseTo(1); expect(launchSample(LAUNCH_TOTAL + 0.01).phase).toBe('gone'); expect(LAUNCH_TOTAL - ANTI - COVER_AT).toBeCloseTo(COVER_S);
    expect(launchSample(ANTI + COVER_AT + 0.1).phase).toBe('cover');
  });
  it('the camera follows a little, pulls back and settles part way toward the planet', () => {
    const a = launchSample(ANTI + 1), b = launchSample(ANTI + 4), c = launchSample(LAUNCH_TOTAL);
    expect(a.follow).toBeGreaterThan(0.05); expect(b.pull).toBeGreaterThan(a.pull); expect(c.settle).toBeGreaterThan(0.3); expect(c.settle).toBeLessThanOrEqual(0.5); expect(c.grow).toBeGreaterThan(1.2);
  });
  it('the puffs are all inside the anticipation and the first moments of the climb, in order', () => {
    for (let i = 1; i < PUFFS.length; i++) expect(PUFFS[i]).toBeGreaterThan(PUFFS[i - 1]); expect(PUFFS[PUFFS.length - 1]).toBeLessThan(ANTI + 1.5);
  });
  it('reduced motion is a short cross-fade only', () => {
    const s0 = launchSample(0, true), s1 = launchSample(0.8, true); expect(s0.u).toBe(0); expect(s0.flame).toBe(0); expect(s1.cover).toBe(1); expect(s1.phase).toBe('gone');
  });
  it('the path starts at the pad going straight up, bends toward the target and ends there', () => {
    const s = { x: 1, y: 0.5, z: 2 }, e = { x: -30, y: 40, z: -90 };
    const p0 = launchPath(s, e, 10, 0), p1 = launchPath(s, e, 10, 1), pm = launchPath(s, e, 10, 0.3);
    expect(p0.p).toEqual(s); expect(p0.d.y).toBeCloseTo(1); expect(Math.hypot(p0.d.x, p0.d.z)).toBeLessThan(1e-9);
    expect(p1.p.x).toBeCloseTo(e.x); expect(p1.p.z).toBeCloseTo(e.z); expect(pm.p.y).toBeGreaterThan(0.5); expect(pm.d.z).toBeLessThan(0);
    for (const u of [0, 0.2, 0.5, 0.9, 1]) { const d = launchPath(s, e, 10, u).d; expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1); }
    expect(PATH).toBeGreaterThan(ANTI);
  });
  it('the return (no hand-over): under the full cover for a moment, then the same strokes sweep away in about 1.8 s', () => {
    expect(returnSample(0).cover).toBe(1); expect(returnSample(0).back).toBe(false); expect(returnSample(HOLD).back).toBe(true); expect(returnSample(RETURN_TOTAL).cover).toBeCloseTo(0);
    let prev = 1; for (let t = HOLD; t <= RETURN_TOTAL; t += 0.1) { const c = returnSample(t).cover; expect(c).toBeLessThanOrEqual(prev + 1e-9); prev = c; }
    expect(RETURN_TOTAL - HOLD).toBeCloseTo(UNCOVER_S);
  });
});
