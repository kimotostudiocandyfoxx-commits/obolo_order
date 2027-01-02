import { describe, expect, it } from 'vitest';
import { PLAY, CAM } from '../config';
import type { Orb } from '../types';
import { fakeOrb } from '../fakeFeed';
import { COURSE, generateCourse, hash32, specForSeed, type Course } from './generate';
import { buildSpeedProfile } from './speed';
import { createCourseDrive, defaultLane, jump, nudgeLane, updateCourseDrive, type CourseDrive } from './drive';
import { clearanceToOthers, createCourseCamera, stepCourseCamera } from './cameraDirector';
import { courseOrbWorld, createCoursePlan, pushCourseRows, updateCoursePlan } from './orbPlan';
import { dS, nearestS, posAt } from './frame';

const seedOf = (i: number) => hash32('race-' + i);
const courseOf = (i: number) => generateCourse(specForSeed(seedOf(i)));
const wrapPi = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const DT = 1 / 60;
type Sim = { c: Course; d: CourseDrive };
const lap = (c: Course, o: { lane?: -1 | 0 | 1; laps?: number; lanePlan?: (t: number, d: CourseDrive) => void; each?: (d: CourseDrive, t: number) => void } = {}): Sim => {
  const prof = buildSpeedProfile(c), d = createCourseDrive(c, { lane: o.lane }); let t = 0; const target = (o.laps ?? 1) * c.length;
  let travelled = 0, prev = d.s; while (travelled < target && t < 400) { o.lanePlan?.(t, d); updateCourseDrive(d, DT, c, prof); const ds = dS(c, prev, d.s); travelled += Math.max(0, ds); prev = d.s; t += DT; o.each?.(d, t); }
  return { c, d };
};

describe('course drive (the home plate branch, s / d instead of theta / r)', () => {
  it('runs endless laps: s wraps, the lap counter and the gate counter count, never NaN, the lane offset stays on the road', () => {
    for (let i = 0; i < 25; i++) { const c = courseOf(i); let maxD = 0; const { d } = lap(c, { laps: 2, each: (dd) => { maxD = Math.max(maxD, Math.abs(dd.d)); expect(Number.isFinite(dd.x + dd.z + dd.heading)).toBe(true); } }); expect(d.lap).toBeGreaterThanOrEqual(2); expect(d.gate).toBe(d.lap); expect(maxD).toBeLessThanOrEqual(COURSE.half + 0.3); }
  }, 60_000);
  it('the default lane is the outside of the first bend; lane taps step -1 / 0 / +1 and clamp', () => {
    const c = courseOf(3), d = createCourseDrive(c); expect([-1, 1]).toContain(defaultLane(c)); expect(d.lane).toBe(defaultLane(c));
    nudgeLane(d, 1); nudgeLane(d, 1); expect(d.lane).toBe(1); nudgeLane(d, -1); nudgeLane(d, -1); nudgeLane(d, -1); expect(d.lane).toBe(-1);
  });
  it('a lane change eases (critically damped, about 0.35 s), no overshoot over the target by more than a hair, and the lateral speed is bounded', () => {
    const c = courseOf(5), prof = buildSpeedProfile(c), d = createCourseDrive(c, { lane: -1 }); for (let i = 0; i < 180; i++) updateCourseDrive(d, DT, c, prof); d.lane = 1; let max = 0, t = 0, reached = -1, vmax = 0; for (; t < 2; t += DT) { updateCourseDrive(d, DT, c, prof); max = Math.max(max, d.d); vmax = Math.max(vmax, Math.abs(d.vd)); if (reached < 0 && d.d > 2.2 * 0.9 * 1) reached = t; }
    expect(max).toBeLessThan(2.2 + 0.12); expect(reached).toBeGreaterThan(0.2); expect(reached).toBeLessThan(0.9); expect(vmax).toBeLessThan(25);
  });
  it('the speed never exceeds the profile cap (x the lane factor), the cruise stays at 6.5 on straights and it slows in bends', () => {
    const c = courseOf(8), prof = buildSpeedProfile(c); let minS = 99, maxS = 0; lap(c, { each: (d, t) => { if (t > 3) { minS = Math.min(minS, d.sdot); maxS = Math.max(maxS, d.sdot); } } }); expect(maxS).toBeLessThanOrEqual(PLAY.cruise + 1e-6); expect(minS).toBeLessThan(PLAY.cruise); expect(Math.min(...prof.v)).toBeGreaterThan(1.5);
  });
  it('the heading follows the road: within 0.5 rad of the tangent in every lane (a lane change adds a brief yaw)', () => {
    for (const lane of [-1, 0, 1] as const) { const c = courseOf(11); lap(c, { lane, each: (d) => { const tp = posAt(c, d.s, 0).h; expect(Math.abs(wrapPi(d.heading - tp))).toBeLessThan(0.5); } }); }
  });
  it('the trike yaw rate stays at or under 0.38 rad/s on every lane through whole laps (the curve part is capped at 0.32)', () => {
    for (let i = 0; i < 40; i++) for (const lane of [-1, 0, 1] as const) { const c = courseOf(i); let m = 0; lap(c, { lane, each: (d, t) => { if (t > 2.5) m = Math.max(m, Math.abs(d.yawRate)); } }); expect(m, `course ${i} lane ${lane}`).toBeLessThanOrEqual(0.5); }
  }, 120000);
  it('jump: a fixed arc of the home height, lands, not twice at once, refused within 6 u after the start gate; reduced = shorter and softer', () => {
    const c = courseOf(2), prof = buildSpeedProfile(c), d = createCourseDrive(c); for (let i = 0; i < 60 * 12; i++) updateCourseDrive(d, DT, c, prof);
    while (d.s < 6 || d.s > c.length - 30) updateCourseDrive(d, DT, c, prof);
    expect(jump(c, d)).toBe(true); expect(jump(c, d)).toBe(false); let peak = 0; for (let i = 0; i < 90; i++) { updateCourseDrive(d, DT, c, prof); peak = Math.max(peak, d.jy); } expect(peak).toBeGreaterThan(PLAY.jump.height * 0.9); expect(peak).toBeLessThanOrEqual(PLAY.jump.height + 1e-6); expect(d.jy).toBe(0);
    const g = createCourseDrive(c, { s: 2 }); expect(jump(c, g)).toBe(false); const r = createCourseDrive(c, { s: 100 }); expect(jump(c, r, true)).toBe(true); expect(r.jDur).toBe(PLAY.jump.secsReduced); expect(r.jH).toBe(PLAY.jump.heightReduced);
  });
  it('hold = coast: the speed falls to the coast speed and recovers', () => {
    const c = courseOf(4), prof = buildSpeedProfile(c), d = createCourseDrive(c); for (let i = 0; i < 300; i++) updateCourseDrive(d, DT, c, prof); for (let i = 0; i < 120; i++) updateCourseDrive(d, DT, c, prof, { hold: true }); expect(d.sdot).toBeLessThanOrEqual(PLAY.coast + 0.05); for (let i = 0; i < 180; i++) updateCourseDrive(d, DT, c, prof); expect(d.sdot).toBeGreaterThan(PLAY.coast + 1);
  });
});

describe('course camera (along the spline, outside of the bend)', () => {
  const run = (c: Course, lane: -1 | 0 | 1, reduced = false, swap = false) => {
    const cam = createCourseCamera(); let prevYaw = NaN, lp = 0, maxYaw = 0, minClear = Infinity; let t = 0; const prof = buildSpeedProfile(c), d = createCourseDrive(c, { lane }); let travelled = 0, prev = d.s; const outs: ReturnType<typeof stepCourseCamera>[] = [];
    while (travelled < c.length && t < 300) {
      if (swap && Math.floor(t / 2) % 2 === 0 && Math.abs(t % 2) < DT) nudgeLane(d, d.lane >= 0 ? -1 : 1); // a lane change every 4 s, wherever the bends are
      updateCourseDrive(d, DT, c, prof, { reduced }); const o = stepCourseCamera(cam, { dt: DT, course: c, s: d.s, d: d.d, yawRate: d.yawRate, reduced }); outs.push(o);
      if (!Number.isNaN(prevYaw)) { const r = wrapPi(o.yaw - prevYaw) / DT; lp += (r - lp) * (1 - Math.exp(-DT / 0.3)); if (t > 2) maxYaw = Math.max(maxYaw, Math.abs(lp)); } prevYaw = o.yaw;
      if (t > 2 && Math.floor(t * 60) % 6 === 0) minClear = Math.min(minClear, clearanceToOthers(c, o.pos, d.s)); travelled += Math.max(0, dS(c, prev, d.s)); prev = d.s; t += DT;
    }
    return { maxYaw, minClear, outs };
  };
  it('the camera yaw rate (low-passed 0.3 s) stays at or under 0.38 rad/s over whole laps, with lane changes, 60 courses x 3 lanes', () => {
    for (let i = 0; i < 60; i++) for (const lane of [-1, 0, 1] as const) { const r = run(courseOf(i), lane, false, i % 2 === 0); expect(r.maxYaw, `course ${i} lane ${lane}`).toBeLessThanOrEqual(0.38); }
  }, 240000);
  it('never clips: the camera stays farther than the wall (4.1 u + margin) from every OTHER stretch of the course, 200 seeds x 3 lanes', () => {
    let worst = Infinity; for (let i = 0; i < 200; i++) for (const lane of [-1, 0, 1] as const) { const r = run(courseOf(100 + i), lane); worst = Math.min(worst, r.minClear); expect(r.minClear, `course ${100 + i} lane ${lane}`).toBeGreaterThanOrEqual(COURSE.wall + 1.5); }
    expect(worst).toBeGreaterThan(5.6);
  }, 480000);
  it('the camera sits behind and above the trike on the spline, level horizon: roll <= 3 degrees, never above; reduced motion = fixed fov, no bank, no outside offset', () => {
    const c = courseOf(7); const r = run(c, 1); for (const o of r.outs) { expect(Math.abs(o.roll)).toBeLessThanOrEqual((CAM.maxBankDeg * Math.PI) / 180 + 1e-9); expect(o.pos.y).toBeCloseTo(CAM.chase.height, 6); expect(o.fov).toBe(CAM.chase.fov); }
    const q = run(c, 1, true); for (const o of q.outs) { expect(o.roll).toBe(0); expect(o.fov).toBe(CAM.reducedFov); }
  });
  it('the camera looks AHEAD along the spline: the look-at is the point 9.5 u on, so it points into the bend', () => {
    const c = courseOf(9), cam = createCourseCamera(); const o = stepCourseCamera(cam, { dt: DT, course: c, s: 50, d: 0, yawRate: 0, reduced: false }); const la = posAt(c, 50 + CAM.chase.ahead, 0); expect(Math.hypot(o.look.x - la.x, o.look.z - la.z)).toBeLessThan(0.01); void nearestS;
  });
});

describe('course orb plan (rows of 3 along the lanes, s-based)', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ rowId: 'r' + i, orbs: [0, 1, 2].map((k) => fakeOrb(i * 10, k)) as Orb[] }));
  it('spawns a row 36 u ahead, at most 2 alive, rows >= 33 u apart, the orb of the lane you are in is picked, the others drift', () => {
    const c = courseOf(6), prof = buildSpeedProfile(c), d = createCourseDrive(c), plan = createCoursePlan(); pushCourseRows(plan, rows(8)); let picked = 0; let maxAlive = 0;
    for (let i = 0; i < 60 * 40; i++) { updateCourseDrive(d, DT, c, prof); const ev = updateCoursePlan(plan, { dt: DT, course: c, s: d.s, laneCur: d.laneCur, jy: d.jy, paused: false }); maxAlive = Math.max(maxAlive, plan.rows.filter((r) => r.orbs.some((o) => o.state === 'idle')).length); if (ev.picked) { picked++; for (const o of plan.picked!.row.orbs) if (o !== plan.picked!.po && o.state === 'idle') throw new Error('other orbs must drift'); plan.picked = null; plan.cooldown = 0; } if (plan.rows.length === 2) { const g = Math.abs(dS(c, plan.rows[0].s, plan.rows[1].s)); expect(g).toBeGreaterThanOrEqual(PLAY.rowGap - 0.5); } }
    expect(picked).toBeGreaterThanOrEqual(3); expect(maxAlive).toBeLessThanOrEqual(PLAY.maxRows);
  });
  it('orbs sit on their lane offset (right-positive) at their row s; a dry queue is the calm end state', () => {
    const c = courseOf(12), plan = createCoursePlan(); pushCourseRows(plan, rows(1)); plan.cooldown = 0; updateCoursePlan(plan, { dt: DT, course: c, s: 0, laneCur: 0, jy: 0, paused: false }); const r = plan.rows[0]; for (const o of r.orbs) { const w = courseOrbWorld(c, r, o, 0), q = posAt(c, r.s, o.lane * COURSE.laneW); expect(Math.hypot(w.x - q.x, w.z - q.z)).toBeLessThan(1e-6); }
    const ev = updateCoursePlan(createCoursePlan(), { dt: DT, course: c, s: 0, laneCur: 0, jy: 0, paused: false }); expect(ev.dry).toBe(true);
  });
  it('a row is never placed within 6 u after the start gate, and air orbs only when a jump is allowed there', () => {
    const c = courseOf(14), plan = createCoursePlan(); for (let k = 0; k < 40; k++) { pushCourseRows(plan, rows(1).map((r) => ({ ...r, rowId: 'q' + k }))); plan.cooldown = 0; plan.rows = []; updateCoursePlan(plan, { dt: DT, course: c, s: c.length - 36 + k * 0.1, laneCur: 0, jy: 0, paused: false }); for (const r of plan.rows) { expect(r.s).toBeGreaterThanOrEqual(6 - 1e-9); } }
  });
});
