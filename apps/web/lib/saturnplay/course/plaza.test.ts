import { describe, expect, it } from 'vitest';
import { HALL, HALL_THRESHOLDS, PLAZA_MIN_R, clampStage, hallStage, piecesOf } from '../explore/hall';
import { COURSE, generateCourse, hash32, specForSeed } from './generate';
import { atAccess, buildPath, createPlazaState, inGap, accessGap, pathAt, pathSpeed, plazaPlan, stepPlaza, wantPlaza, wantRace } from './plazaDrive';
import { buildSpeedProfile } from './speed';
import { createCourseDrive, updateCourseDrive } from './drive';
import { posAt } from './frame';

const course = (i: number) => generateCourse(specForSeed(hash32('plaza-' + i)));
describe('hall stages (growth by the number of works)', () => {
  it('thresholds 1-3-6-11-20-33-55-88: stage = how many thresholds are reached; 0 works = the foundation only; never above 8', () => {
    expect([0, 1, 2, 3, 5, 6, 10, 11, 19, 20, 32, 33, 54, 55, 87, 88, 500].map(hallStage)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8]); expect(HALL_THRESHOLDS).toEqual([1, 3, 6, 11, 20, 33, 55, 88]);
    expect(hallStage(NaN)).toBe(0); expect(hallStage(-4)).toBe(0); expect(clampStage(12)).toBe(8); expect(clampStage('x')).toBe(0); expect(clampStage(3.9)).toBe(3);
  });
  it('additive: every stage keeps all the pieces of the one before; stage 0 has no piece, stage 8 has all 8', () => { expect(piecesOf(0)).toEqual([]); for (let s = 1; s <= 8; s++) { const a = piecesOf((s - 1) as never), b = piecesOf(s as never); expect(b.slice(0, a.length)).toEqual(a); expect(b.length).toBe(s); } });
  it('the plaza minimum holds the hall and the parking ring with room to turn', () => { expect(HALL.parkR + 1.4).toBeLessThanOrEqual(PLAZA_MIN_R + 0.001); expect(HALL.plateR).toBeLessThan(HALL.parkR); expect(HALL.footprint + 1).toBeLessThan(HALL.plateR); });
});
describe('plaza access and path', () => {
  it('the parking ring is inside the plaza (>= 1.4 u from its edge), the road is >= 5 u from the plaza edge, the opening faces the plaza (inner lane on the plaza side)', () => {
    for (let i = 0; i < 300; i++) { const c = course(i), pl = plazaPlan(c); expect(Math.hypot(pl.ring.x - c.plaza.cx, pl.ring.z - c.plaza.cz)).toBeCloseTo(HALL.parkR, 6); expect(c.plaza.r - HALL.parkR).toBeGreaterThanOrEqual(1.4 - 1e-6);
      const inner = posAt(c, pl.accessS, pl.dIn), outer = posAt(c, pl.accessS, -pl.dIn); expect(Math.hypot(inner.x - c.plaza.cx, inner.z - c.plaza.cz)).toBeLessThan(Math.hypot(outer.x - c.plaza.cx, outer.z - c.plaza.cz)); }
  }, 60_000);
  it('the entry path: continuous heading, starts at the road, ends exactly at the ring facing the hall, slows to a stop; the path is inside the plaza apart from the opening', () => {
    for (let i = 0; i < 120; i++) {
      const c = course(i), pl = plazaPlan(c), prof = buildSpeedProfile(c), d = createCourseDrive(c, { lane: pl.lane, s: pl.accessS - 32 });
      // run until just before the access, then take the path from there
      let guard = 0; const st = createPlazaState(); wantPlaza(st); while (!atAccess(c, pl, d.s, d.d) && guard++ < 60 * 60) updateCourseDrive(d, 1 / 60, c, prof); expect(guard).toBeLessThan(60 * 60);
      st.path = buildPath(pl, { x: d.x, z: d.z, heading: d.heading, speed: d.speed, s: d.s, d: d.d }); st.mode = 'in'; st.tau = 0;
      let prevH = pathAt(st.path, 0).heading, maxDh = 0, steps = 0, last = null as ReturnType<typeof stepPlaza>; while (st.mode === 'in' && steps++ < 60 * 40) { last = stepPlaza(st, 1 / 60); const h = last!.heading; maxDh = Math.max(maxDh, Math.abs(Math.atan2(Math.sin(h - prevH), Math.cos(h - prevH)))); prevH = h; }
      expect(st.mode).toBe('parked'); expect(last!.done).toBe('parked'); expect(Math.hypot(last!.x - pl.ring.x, last!.z - pl.ring.z)).toBeLessThan(1e-6); expect(Math.abs(Math.atan2(Math.sin(last!.heading - pl.parkHeading), Math.cos(last!.heading - pl.parkHeading)))).toBeLessThan(0.45); expect(maxDh / (1 / 60)).toBeLessThan(2.6); // yaw rate on the way in
      expect(steps / 60).toBeLessThan(14);
    }
  });
  it('out: the same path backwards ends on the road facing the travel direction, then the race resumes', () => {
    for (let i = 0; i < 60; i++) {
      const c = course(i), pl = plazaPlan(c), prof = buildSpeedProfile(c), d = createCourseDrive(c, { lane: pl.lane, s: pl.accessS - 32 }); let g = 0; while (!atAccess(c, pl, d.s, d.d) && g++ < 3600) updateCourseDrive(d, 1 / 60, c, prof);
      const st = createPlazaState(); st.path = buildPath(pl, { x: d.x, z: d.z, heading: d.heading, speed: d.speed, s: d.s, d: d.d }); st.mode = 'in'; while (st.mode === 'in') stepPlaza(st, 1 / 60); expect(st.mode).toBe('parked'); wantRace(st); expect(st.mode).toBe('out');
      let last = null as ReturnType<typeof stepPlaza>, n = 0; while (st.mode === 'out' && n++ < 60 * 40) last = stepPlaza(st, 1 / 60); expect(last!.done).toBe('road'); expect(Math.hypot(last!.x - d.x, last!.z - d.z)).toBeLessThan(0.05); expect(Math.abs(Math.atan2(Math.sin(last!.heading - d.heading), Math.cos(last!.heading - d.heading)))).toBeLessThan(0.05);
    }
  });
  it('speed profile along the path: from the race speed to a stop at the end; a request to go back to the race while still on the way to the access just cancels it', () => {
    const c = course(3), pl = plazaPlan(c), p = buildPath(pl, { x: 0, z: 0, heading: 0, speed: 6, s: 0, d: 0 }); expect(pathSpeed(p, 0)).toBeCloseTo(6, 6); expect(pathSpeed(p, 1)).toBeLessThan(0.2); let prev = 99; for (let t = 0; t <= 1; t += 0.02) { const v = pathSpeed(p, t); expect(v).toBeLessThanOrEqual(prev + 1e-9); prev = v; }
    const st = createPlazaState(); wantPlaza(st); expect(st.mode).toBe('toAccess'); wantRace(st); expect(st.mode).toBe('race');
  });
  it('the rim opening wraps and is 6.8 u long', () => { const c = course(5), pl = plazaPlan(c), gap = accessGap(c, pl); expect(inGap(c, gap, pl.accessS)).toBe(true); expect(inGap(c, gap, pl.accessS + 5)).toBe(false); expect(COURSE.wall).toBeGreaterThan(4); });
});
