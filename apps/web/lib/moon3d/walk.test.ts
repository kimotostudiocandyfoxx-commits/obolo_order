import { describe, expect, it } from 'vitest';
import { seatPoses, sofaGeom, SOFA, TABLE, WALK_R, DOME, CENTRE } from './params';
import { inSofa, inTable, planPath, resolve, seatZoneAt, stepToward } from './walk';

describe('sofa parameters', () => {
  it('defaults: ~3 avatar heights long, reclined 45-60 deg, head end higher', () => {
    expect(SOFA.length).toBeGreaterThanOrEqual(2.8); expect(SOFA.length).toBeLessThanOrEqual(3.2);
    expect(SOFA.reclineDeg).toBeGreaterThanOrEqual(45); expect(SOFA.reclineDeg).toBeLessThanOrEqual(60);
    const g = sofaGeom();
    expect(g.rise).toBeGreaterThan(0);
    for (const s of seatPoses()) {
      expect(s.up.y).toBeGreaterThan(0.6); // the slope runs up toward the head
      const head = s.origin.y + s.up.y * 0.95, foot = s.origin.y;
      expect(head).toBeGreaterThan(foot);
    }
  });
  it('the gaze is 45 deg up and the dome covers the sofa', () => {
    for (const s of seatPoses()) { expect(Math.asin(s.gaze.y) * 180 / Math.PI).toBeCloseTo(45, 3); expect(Math.hypot(s.eye.x, s.eye.z)).toBeLessThan(DOME.r); }
    expect(sofaGeom().rimR).toBeLessThan(DOME.r);
  });
  it('two people fit side by side', () => { const [a, b] = seatPoses(); expect(Math.hypot(a.origin.x - b.origin.x, a.origin.z - b.origin.z)).toBeGreaterThan(0.9); });
});

describe('walking', () => {
  it('cannot enter the sofa or the table', () => {
    const inside = { x: 0, z: -(SOFA.rIn + 0.6) };
    expect(inSofa(inside)).toBe(true);
    expect(inSofa(resolve(inside))).toBe(false);
    expect(inTable(resolve({ x: 0.05, z: 0.05 }))).toBe(false);
    expect(inTable({ x: 0, z: 0 })).toBe(true); expect(TABLE.r).toBeGreaterThan(0);
  });
  it('stays on the plaza ground', () => { const p = resolve({ x: 99, z: 0 }); expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(WALK_R + 1e-6); });
  it('a path round the sofa when the way crosses it', () => {
    const seat = seatPoses()[0].approach;
    const direct = planPath({ x: 0, z: 6 }, { x: 3, z: 6 });
    expect(direct.length).toBe(1);
    const round = planPath({ x: 0, z: -7 }, seat);
    expect(round.length).toBeGreaterThan(1);
    for (const w of round) expect(inSofa(w, SOFA, 0)).toBe(false);
  });
  it('walking along the path reaches the seat zone without entering the sofa', () => {
    const seats = seatPoses();
    let pos = { x: 4, z: -6 };
    const path = planPath(pos, seats[0].approach);
    let guard = 0;
    for (const w of path) { for (let r = stepToward(pos, w, 0.05, 3); ; r = stepToward(pos, w, 0.05, 3)) { pos = r.pos; expect(inSofa(pos, SOFA, 0)).toBe(false); if (r.arrived || ++guard > 4000) break; } }
    expect(seatZoneAt(pos, seats)?.slot).toBe(0);
  });
  it('the seat zones are on the ground inside the crescent, off the table', () => {
    for (const s of seatPoses()) { const d = Math.hypot(s.approach.x - CENTRE.x, s.approach.z - CENTRE.z); expect(d).toBeGreaterThan(TABLE.r + 0.3); expect(d).toBeLessThan(SOFA.rIn); }
  });
});
