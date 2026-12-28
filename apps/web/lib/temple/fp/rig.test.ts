import { describe, expect, it } from 'vitest';
import { HALL, GATE } from './areas-for-test';
import { FP_CFG, NO_INPUT, goalInput, groundPoint, limitYaw, newFp, pose, stepFp, wrapPi } from './rig';

const run = (st: ReturnType<typeof newFp>, area: typeof HALL, inp: Partial<typeof NO_INPUT>, secs: number, o: Parameters<typeof stepFp>[4] = {}) => { for (let i = 0; i < Math.round(secs * 60); i++) stepFp(area, st, { ...NO_INPUT, ...inp }, 1 / 60, o); return st; };

describe('first-person rig', () => {
  it('walks forward (north = -z) at no more than the cfg speed', () => {
    const st = newFp(0, 8, 0);
    run(st, HALL, { moveY: 1 }, 1);
    expect(st.z).toBeLessThan(8 - 1);
    expect(Math.hypot(st.vx, st.vz)).toBeLessThanOrEqual(FP_CFG.speed + 1e-6);
  });
  it('turning east then forward walks east (+x)', () => {
    const st = newFp(0, 0, Math.PI / 2);
    st.yawT = Math.PI / 2;
    run(st, GATE, { moveY: 1 }, 1);
    expect(st.x).toBeGreaterThan(1);
  });
  it('stops at the bounds and at solids (never inside a column)', () => {
    const st = newFp(0, 8, 0);
    run(st, HALL, { moveY: 1 }, 20);
    expect(st.z).toBeGreaterThanOrEqual(HALL.bounds.z0 + FP_CFG.radius - 1e-6);
    for (const s of HALL.solids) expect(Math.hypot(st.x - s.x, st.z - s.z)).toBeGreaterThanOrEqual(s.r + FP_CFG.radius - 1e-3);
  });
  it('the look is limited to the segment range and pitch to the cfg limits', () => {
    const st = newFp(0, 8, 0);
    const lim = { centre: 0, range: 1 };
    run(st, HALL, { lookYaw: 0.5, lookPitch: 0.5 }, 3, { lim });
    expect(st.yawT).toBeLessThanOrEqual(1 + 1e-9);
    expect(st.pitchT).toBeLessThanOrEqual(FP_CFG.pitchMax + 1e-9);
    expect(limitYaw(3, lim)).toBeCloseTo(1, 6);
    expect(limitYaw(-3, { centre: 3, range: 0.5 })).toBeCloseTo(3 + wrapPi(-6), 6); // -3 is 0.283 rad past 3 the short way round: inside the range, kept
    expect(limitYaw(1.5, { centre: 0, range: 0.5 })).toBeCloseTo(0.5, 6);
  });
  it('a smooth look never jumps: the yaw moves a little each frame', () => {
    const st = newFp(0, 8, 0);
    stepFp(HALL, st, { ...NO_INPUT, lookYaw: 1 }, 1 / 60);
    expect(st.yaw).toBeLessThan(0.3);
  });
  it('tap to walk: goes to the goal, turns first, and arrives', () => {
    const st = newFp(0, 8, 0);
    const goal = { x: -2, z: 4, r: 0.3 };
    run(st, HALL, {}, 6, { goal });
    expect(Math.hypot(st.x - goal.x, st.z - goal.z)).toBeLessThan(0.6);
    expect(goalInput(st, goal).dist).toBeLessThan(0.6);
  });
  it('the stick wins over a goal', () => {
    const st = newFp(0, 8, 0);
    run(st, HALL, { moveX: 1 }, 1, { goal: { x: 0, z: -5, r: 0.3 } });
    expect(st.x).toBeGreaterThan(0.3);
  });
  it('frozen: nothing moves', () => {
    const st = newFp(0, 8, 0);
    run(st, HALL, { moveY: 1 }, 1, { frozen: true });
    expect(st.z).toBe(8);
  });
  it('pose: eye height, a small bob only while walking, none when reduced', () => {
    const st = newFp(0, 8, 0);
    expect(pose(st, 0.46).pos[1]).toBeCloseTo(FP_CFG.eye, 6);
    run(st, HALL, { moveY: 1 }, 1);
    const ys: number[] = []; for (let i = 0; i < 40; i++) { stepFp(HALL, st, { ...NO_INPUT, moveY: 1 }, 1 / 60); ys.push(pose(st, 0.46).pos[1]); }
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.035);
    expect(pose(st, 0.46, { reduced: true }).pos[1]).toBe(FP_CFG.eye);
    expect(pose(st, 0.46).fov).toBe(FP_CFG.fovPortrait);
    expect(pose(st, 1.6).fov).toBe(FP_CFG.fovLandscape);
  });
  it('groundPoint: the screen centre-bottom is in front of the walker; above the horizon is none', () => {
    const st = newFp(0, 8, 0);
    const g = groundPoint(st, 0, -0.5, 64, 0.46)!;
    expect(g.z).toBeLessThan(8); expect(Math.abs(g.x)).toBeLessThan(1e-6);
    expect(groundPoint(st, 0, 0.6, 64, 0.46)).toBeNull();
    const r = groundPoint({ ...st, yaw: Math.PI / 2 }, 0, -0.5, 64, 0.46)!;
    expect(r.x).toBeGreaterThan(0);
    const rt = groundPoint(st, 0.5, -0.5, 64, 0.46)!; expect(rt.x).toBeGreaterThan(0);
  });
});
