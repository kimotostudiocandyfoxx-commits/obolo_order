import { describe, expect, it } from 'vitest';
import { DOME } from './params';
import { GLB_SOFAS, SOFA_LIFT, SOFA_YAW, glbSeats, sofaVariantFrom, type SofaVariant } from './sofaGlb';
import { inSofa, inTable, planPath, resolve, setObstacles } from './walk';

const hitOf = (v: SofaVariant) => (p: { x: number; z: number }, m: number) => { const B = GLB_SOFAS[v].box; const c = Math.cos(-SOFA_YAW), s = Math.sin(-SOFA_YAW); return Math.abs(p.x * c - p.z * s) < B.hx + m && Math.abs(p.x * s + p.z * c) < B.hz + m; };

describe('?sofa=a|b', () => {
  it('defaults to b (final)', () => { expect(sofaVariantFrom(null)).toBe('b'); expect(sofaVariantFrom('a')).toBe('a'); expect(sofaVariantFrom('x')).toBe('b'); });
  it('B is deeper and its head end is on the other side', () => { expect(GLB_SOFAS.b.box.hz).toBeGreaterThan(GLB_SOFAS.a.box.hz); expect(GLB_SOFAS.a.dir).toBe(1); expect(GLB_SOFAS.b.dir).toBe(-1); });
});

for (const v of ['a', 'b'] as const) describe(`real sofa ${v.toUpperCase()} seats (hand-set)`, () => {
  const seats = glbSeats(v), S = GLB_SOFAS[v];
  it('two people side by side, on the mattress above the lifted base', () => {
    expect(seats.length).toBe(2);
    expect(Math.hypot(seats[0].origin.x - seats[1].origin.x, seats[0].origin.z - seats[1].origin.z)).toBeGreaterThan(0.5);
    for (const s of seats) expect(s.origin.y).toBeGreaterThan(SOFA_LIFT + 0.6);
  });
  it('head end higher (on the head side), lying back 30-60 deg, the gaze 45 deg up toward the foot side', () => {
    for (const s of seats) {
      const slope = Math.asin(s.up.y) * 180 / Math.PI;
      expect(slope).toBeGreaterThan(30); expect(slope).toBeLessThan(60);
      expect(Math.sign(s.up.x)).toBe(S.dir); // the body climbs toward the head end
      expect(Math.sign(s.gaze.x)).toBe(-S.dir);
      expect(Math.asin(s.gaze.y) * 180 / Math.PI).toBeCloseTo(45, 3);
      expect(s.up.x * s.front.x + s.up.y * s.front.y + s.up.z * s.front.z).toBeCloseTo(0, 5);
    }
  });
  it('the eye is well inside the dome, with room above', () => {
    for (const s of seats) { expect(Math.hypot(s.eye.x, s.eye.z)).toBeLessThan(DOME.r * 0.3); expect(DOME.r - Math.hypot(s.eye.x, s.eye.y, s.eye.z)).toBeGreaterThan(3); }
  });
  it('the approach points and the table are on free ground', () => {
    setObstacles({ sofaHit: hitOf(v), table: S.table, radius: 2.3 });
    try {
      for (const s of seats) { expect(inSofa(s.approach, undefined, 0.28)).toBe(false); expect(inTable(s.approach)).toBe(false); }
      expect(inSofa({ x: 0, z: 0 })).toBe(true);
      expect(inSofa(resolve({ x: 0, z: 0.1 }))).toBe(false);
      expect(inTable({ x: S.table.x, z: S.table.z })).toBe(true);
      const path = planPath({ x: 0, z: -6 }, seats[0].approach);
      expect(path.length).toBeGreaterThan(1);
      for (const w of path) expect(hitOf(v)(w, 0)).toBe(false);
    } finally { setObstacles(null); }
  });
});
