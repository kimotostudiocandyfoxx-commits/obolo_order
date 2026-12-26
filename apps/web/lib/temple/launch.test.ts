import { describe, expect, it } from 'vitest';
import { ANTI, BOARD_S, COVER_AFTER, HALL_CEIL, HANG_S, HOLE_FULL, HOLE_NOSE, HOLD, LAUNCH_AT, LAUNCH_TOTAL, LIFT_S, PUFFS, REDUCED_S, RETURN_TOTAL, T_BURST, T_COVER, T_TOUCH, launchCamera, launchSample, returnSample, riseAt, type Cam } from './launch';
import { COVER_S } from '@/lib/moon3d/brushCover';

const GAP = 4.9, TIP0 = HALL_CEIL - GAP;
const base: Cam = { pos: { x: 0, y: 4.5, z: -3 }, look: { x: 0, y: 0.2, z: -9 } };

describe('the hall launch timeline', () => {
  it('has its events in order and the cover ends the launch', () => {
    expect(ANTI).toBeLessThan(T_TOUCH); expect(T_TOUCH).toBeLessThan(T_BURST); expect(T_BURST).toBeLessThan(T_COVER); expect(T_COVER).toBeLessThan(LAUNCH_TOTAL);
    expect(T_TOUCH - ANTI).toBeCloseTo(LIFT_S); expect(T_BURST - T_TOUCH).toBeCloseTo(HANG_S); expect(T_COVER - T_BURST).toBeCloseTo(COVER_AFTER); expect(LAUNCH_TOTAL - T_COVER).toBeCloseTo(COVER_S);
    expect(LAUNCH_TOTAL).toBeGreaterThan(7); expect(LAUNCH_TOTAL).toBeLessThan(10);
    for (let i = 1; i < PUFFS.length; i++) expect(PUFFS[i]).toBeGreaterThan(PUFFS[i - 1]);
  });
  it('anticipates (squash, wobble, a flame starting, the hero boarding), rocket still on the dais', () => {
    const a = launchSample(ANTI * 0.5, GAP); expect(a.phase).toBe('anti'); expect(a.squash).toBeGreaterThan(0.2); expect(a.rise).toBe(0); expect(a.cover).toBe(0); expect(a.hole).toBe(0); expect(a.crack).toBe(0);
    expect(launchSample(0, GAP).board).toBe(0); expect(launchSample(BOARD_S, GAP).board).toBe(1); expect(launchSample(ANTI - 0.01, GAP).flame).toBeGreaterThan(0.3);
  });
  it('rises straight up, never backwards, speeding up to the glass, slowed by it, then faster through the hole', () => {
    let prev = 0, prevV = 0;
    const dt = 0.01;
    for (let t = ANTI; t <= LAUNCH_TOTAL; t += dt) { const r = launchSample(t, GAP).rise, v = (r - prev) / dt; expect(r).toBeGreaterThanOrEqual(prev - 1e-9); if (t < T_TOUCH - 0.05) expect(v).toBeGreaterThanOrEqual(prevV - 0.05); prev = r; prevV = v; }
    expect(riseAt(LIFT_S, GAP)).toBeCloseTo(GAP, 6); // the tip touches the glass exactly at the touch
    const vTouch = (riseAt(LIFT_S + 0.01, GAP) - riseAt(LIFT_S, GAP)) / 0.01, vBurst = (riseAt(LIFT_S + HANG_S + 0.01, GAP) - riseAt(LIFT_S + HANG_S, GAP)) / 0.01;
    expect(vBurst).toBeLessThan(vTouch * 0.5);
    expect(riseAt(LIFT_S + HANG_S + 1, GAP)).toBeGreaterThan(GAP + 8);
    // continuous across the joints
    for (const j of [LIFT_S, LIFT_S + HANG_S]) expect(Math.abs(riseAt(j + 1e-6, GAP) - riseAt(j - 1e-6, GAP))).toBeLessThan(1e-3);
  });
  it('the glass: whole until the touch, a small punched hole + a growing crack at the touch, the full hole after the burst, the light after it', () => {
    expect(launchSample(T_TOUCH - 0.01, GAP).hole).toBe(0); expect(launchSample(T_TOUCH - 0.01, GAP).crack).toBe(0);
    expect(launchSample(T_TOUCH + 0.05, GAP).hole).toBe(HOLE_NOSE); expect(launchSample(T_TOUCH + 0.2, GAP).crack).toBeGreaterThan(launchSample(T_TOUCH + 0.05, GAP).crack);
    expect(launchSample(T_BURST + 1, GAP).hole).toBeCloseTo(HOLE_FULL); expect(launchSample(T_BURST - 0.01, GAP).light).toBe(0); expect(launchSample(T_BURST + 1, GAP).light).toBe(1);
    expect(launchSample(T_BURST - 0.01, GAP).burstT).toBe(0); expect(launchSample(T_BURST + 0.5, GAP).burstT).toBeCloseTo(0.5);
    let prev = 0; for (let t = T_TOUCH; t <= LAUNCH_TOTAL; t += 0.02) { const h = launchSample(t, GAP).hole; expect(h).toBeGreaterThanOrEqual(prev - 1e-9); prev = h; }
    expect(launchSample(T_BURST + 0.01, GAP).shake).toBeGreaterThan(0.8); expect(launchSample(T_BURST + 1, GAP).shake).toBe(0);
  });
  it('the rocket has cleared the hole (the hull is narrower than it) before the cover starts', () => {
    expect(riseAt(T_COVER - ANTI, GAP)).toBeGreaterThan(GAP + 5); expect(HOLE_FULL).toBeGreaterThan(1.5);
  });
  it('the brush cover starts after the burst, takes COVER_S, is complete exactly at the end; then the launch is gone', () => {
    expect(launchSample(T_COVER - 0.01, GAP).cover).toBe(0); expect(launchSample(T_COVER + 0.3, GAP).cover).toBeGreaterThan(0);
    let prev = 0; for (let t = T_COVER; t <= LAUNCH_TOTAL; t += 0.1) { const c = launchSample(t, GAP).cover; expect(c).toBeGreaterThanOrEqual(prev - 1e-9); prev = c; }
    expect(launchSample(LAUNCH_TOTAL, GAP).cover).toBeCloseTo(1); expect(launchSample(LAUNCH_TOTAL + 0.01, GAP).phase).toBe('gone');
    expect(['anti', 'lift', 'impact', 'exit', 'cover']).toEqual(expect.arrayContaining([launchSample(0.5, GAP).phase, launchSample(T_TOUCH - 0.1, GAP).phase, launchSample(T_TOUCH + 0.1, GAP).phase, launchSample(T_BURST + 0.8, GAP).phase, launchSample(T_COVER + 1, GAP).phase]));
  });
  it('reduced motion: a short cross-fade only (no rise, no crack, no hole, no flame)', () => {
    const a = launchSample(0.3, GAP, true), b = launchSample(REDUCED_S + 0.01, GAP, true);
    expect(a.rise).toBe(0); expect(a.hole).toBe(0); expect(a.crack).toBe(0); expect(a.flame).toBe(0); expect(a.cover).toBeGreaterThan(0); expect(a.cover).toBeLessThan(1); expect(b.cover).toBe(1); expect(b.phase).toBe('gone');
    expect(launchCamera(a, 0.3, base, TIP0, true)).toEqual(base);
  });
  it('the return (no hand-over / the chooser closed) is the Moon\'s: under the full cover, then the strokes sweep away', () => {
    expect(returnSample(0).cover).toBe(1); expect(returnSample(HOLD).back).toBe(true); expect(returnSample(RETURN_TOTAL).cover).toBeCloseTo(0);
  });
});

describe('the launch camera', () => {
  const shot = (t: number) => { const s = launchSample(t, GAP); return { s, c: launchCamera(s, t, base, TIP0) }; };
  const angleTo = (c: Cam, p: { x: number; y: number; z: number }) => { // angle (deg) between the view direction and the direction to p
    const d = { x: c.look.x - c.pos.x, y: c.look.y - c.pos.y, z: c.look.z - c.pos.z }, q = { x: p.x - c.pos.x, y: p.y - c.pos.y, z: p.z - c.pos.z };
    const dl = Math.hypot(d.x, d.y, d.z), ql = Math.hypot(q.x, q.y, q.z);
    return (Math.acos(Math.min(1, (d.x * q.x + d.y * q.y + d.z * q.z) / (dl * ql))) * 180) / Math.PI;
  };
  it('starts from the walking camera and settles into the framing', () => {
    const c0 = launchCamera(launchSample(0, GAP), 0, base, TIP0); expect(c0.pos).toEqual(base.pos); expect(c0.look).toEqual(base.look);
    const c1 = shot(1.2).c; expect(c1.pos.z).toBeCloseTo(LAUNCH_AT.z + 12.2, 0);
  });
  it('keeps the rocket and the glass roof in a portrait phone\'s view (vertical fov 54 deg, half 27) until the cover is well under way', () => {
    for (let t = 1.0; t <= T_COVER + 1.5; t += 0.1) {
      const { s, c } = shot(t), tip = { x: 0, y: TIP0 + s.rise, z: LAUNCH_AT.z };
      expect(angleTo(c, tip), `t=${t.toFixed(1)}`).toBeLessThan(27);
      if (t < T_BURST) expect(angleTo(c, { x: 0, y: HALL_CEIL, z: LAUNCH_AT.z }), `roof t=${t.toFixed(1)}`).toBeLessThan(27);
    }
  });
  it('dollies in under the hole after the burst and ends looking steeply up', () => {
    const end = shot(T_COVER + 1.5).c, pitch = (Math.atan2(end.look.y - end.pos.y, Math.hypot(end.look.x - end.pos.x, end.look.z - end.pos.z)) * 180) / Math.PI;
    expect(end.pos.z).toBeLessThan(LAUNCH_AT.z + 12.2 - 5); expect(pitch).toBeGreaterThan(55);
    expect(shot(T_TOUCH - 0.2).c.pos.z).toBeGreaterThan(LAUNCH_AT.z + 12); expect(shot(T_BURST + 0.9).c.pos.z).toBeLessThan(LAUNCH_AT.z + 5);
  });
  it('the sight line to the rocket passes through the hole (not the roof) once it is above the glass, so it is seen leaving', () => {
    for (let t = T_BURST + 0.1; t <= T_COVER + 1.5; t += 0.1) {
      const { s, c } = shot(t), tipY = TIP0 + s.rise; if (tipY < HALL_CEIL + 2.5) continue;
      const k = (HALL_CEIL - c.pos.y) / (tipY - c.pos.y), zc = c.pos.z + (LAUNCH_AT.z - c.pos.z) * k; // where the line from the camera to the tip crosses the roof plane
      expect(Math.abs(zc - LAUNCH_AT.z), `t=${t.toFixed(1)}`).toBeLessThan(HOLE_FULL * 0.9);
    }
  });
  it('the shake is only at the impact', () => {
    const a = shot(1.0).c, b = shot(1.0 + 1e-3).c; expect(Math.abs(a.pos.x - b.pos.x)).toBeLessThan(1e-3);
    let mx = 0; for (let t = T_TOUCH; t < T_BURST + 0.5; t += 0.01) mx = Math.max(mx, Math.abs(shot(t).c.pos.x)); expect(mx).toBeGreaterThan(0.01); expect(mx).toBeLessThan(0.1);
  });
});

import { launchGain, LAUNCH_LEVEL } from './launchSound';
import { MIX_KEY, MUTE_KEY } from '@/lib/planetTemplate/sound';
describe('the launch sound follows the viewer\'s settings', () => {
  it('is silent with the effects off, quieter on 小 than 中, and the same keys as the kit', () => {
    expect(launchGain(null, null, 0)).toBe(0); expect(launchGain(null, null, 0.6)).toBeGreaterThan(launchGain(null, null, 0.35)); expect(launchGain(null, null, 0.35)).toBeGreaterThan(0);
    expect(LAUNCH_LEVEL).toBeGreaterThan(0); expect(typeof MUTE_KEY).toBe('string'); expect(typeof MIX_KEY).toBe('string');
  });
});
