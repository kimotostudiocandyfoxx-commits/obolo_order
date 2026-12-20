import { describe, expect, it } from 'vitest';
import { DOME } from './params';
import { GLB_TABLE, SOFA_BOX, SOFA_LIFT, SOFA_YAW, glbSeats } from './sofaGlb';
import { inSofa, inTable, planPath, resolve, setObstacles, seatZoneAt } from './walk';

const hit = (p: { x: number; z: number }, m: number) => { const c = Math.cos(-SOFA_YAW), s = Math.sin(-SOFA_YAW); return Math.abs(p.x * c - p.z * s) < SOFA_BOX.hx + m && Math.abs(p.x * s + p.z * c) < SOFA_BOX.hz + m; };

describe('real sofa seats (hand-set)', () => {
  const seats = glbSeats();
  it('two people side by side, on the mattress above the lifted base', () => {
    expect(seats.length).toBe(2);
    expect(Math.hypot(seats[0].origin.x - seats[1].origin.x, seats[0].origin.z - seats[1].origin.z)).toBeGreaterThan(0.5);
    for (const s of seats) expect(s.origin.y).toBeGreaterThan(SOFA_LIFT + 0.6);
  });
  it('head end higher, lying back 30-60 deg, the gaze 45 deg up', () => {
    for (const s of seats) {
      const slope = Math.asin(s.up.y) * 180 / Math.PI;
      expect(slope).toBeGreaterThan(30); expect(slope).toBeLessThan(60);
      expect(s.origin.y + s.up.y).toBeGreaterThan(s.origin.y);
      expect(Math.asin(s.gaze.y) * 180 / Math.PI).toBeCloseTo(45, 3);
      expect(s.up.x * s.front.x + s.up.y * s.front.y + s.up.z * s.front.z).toBeCloseTo(0, 5);
    }
  });
  it('the eye is well inside the dome, with room above', () => {
    for (const s of seats) { expect(Math.hypot(s.eye.x, s.eye.z)).toBeLessThan(DOME.r * 0.3); expect(DOME.r - Math.hypot(s.eye.x, s.eye.y, s.eye.z)).toBeGreaterThan(3); }
  });
  it('the approach points and the table are on free ground', () => {
    setObstacles({ sofaHit: hit, table: GLB_TABLE, radius: 2.3 });
    try {
      for (const s of seats) { expect(inSofa(s.approach, undefined, 0.28)).toBe(false); expect(inTable(s.approach)).toBe(false); expect(seatZoneAt(s.approach, seats)?.slot).toBe(s.slot); }
      expect(inSofa({ x: 0, z: 0 })).toBe(true);
      expect(inSofa(resolve({ x: 0, z: 0.1 }))).toBe(false);
      expect(inTable({ x: GLB_TABLE.x, z: GLB_TABLE.z })).toBe(true);
      const path = planPath({ x: 0, z: -6 }, seats[0].approach);
      expect(path.length).toBeGreaterThan(1);
      for (const w of path) expect(hit(w, 0)).toBe(false);
    } finally { setObstacles(null); }
  });
});
