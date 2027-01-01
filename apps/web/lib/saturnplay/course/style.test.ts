import { describe, expect, it } from 'vitest';
import { SATURN_GENRES_LOCAL } from '../config';
import { HALL } from '../explore/hall';
import { COURSE, generateCourse, hash32, specForSeed } from './generate';
import { posAt } from './frame';
import { ROAD_TINT, TREE_OF, TREE_TINT, archPlan, roadTintOf, treePlan } from './style';
const course = (i: number) => generateCourse(specForSeed(hash32('style-' + i)));
describe('course style', () => {
  it('every genre has its own distinct road tint and a tree kind with a colour pair', () => {
    const tints = SATURN_GENRES_LOCAL.map((g) => ROAD_TINT[g.id]); expect(new Set(tints).size).toBe(tints.length); for (const t of tints) expect(t).toMatch(/^#[0-9a-f]{6}$/); for (const g of SATURN_GENRES_LOCAL) { expect(TREE_TINT[TREE_OF[g.id]].crown).toMatch(/^#/); } expect(roadTintOf(null)).toBe(ROAD_TINT.food);
  });
  it('arches: evenly spaced under the outer edge (away from the plaza), about length / spacing of them, on the wall line', () => {
    for (let i = 0; i < 100; i++) { const c = course(i), { side, arches } = archPlan(c, 16); expect(side).toBe(-c.plaza.side); expect(Math.abs(arches.length - c.length / 16)).toBeLessThanOrEqual(1.5);
      for (const a of arches) { const p = posAt(c, a.s, side * (COURSE.wall + 0.05)); expect(Math.hypot(p.x - a.x, p.z - a.z)).toBeLessThan(1e-6); } const steps = arches.map((a, k) => (arches[(k + 1) % arches.length].s - a.s + c.length) % c.length); for (const s of steps) expect(Math.abs(s - c.length / arches.length)).toBeLessThan(1e-6); }
  });
  it('plaza trees: deterministic, inside the plaza between the hall and the curb, apart from each other, the way from the access to the hall stays free', () => {
    for (let i = 0; i < 100; i++) { const c = course(i), t = treePlan(c, 9); expect(treePlan(c, 9)).toEqual(t); expect(t.length).toBeGreaterThanOrEqual(5);
      for (const a of t) { const d = Math.hypot(a.x - c.plaza.cx, a.z - c.plaza.cz); expect(d).toBeGreaterThanOrEqual(HALL.footprint + 1.5); expect(d).toBeLessThanOrEqual(c.plaza.r - 1.5); }
      for (let p = 0; p < t.length; p++) for (let q = p + 1; q < t.length; q++) expect(Math.hypot(t[p].x - t[q].x, t[p].z - t[q].z)).toBeGreaterThanOrEqual(2.4 - 1e-9);
      const road = posAt(c, c.plaza.accessS, 0); const ux = (c.plaza.cx - road.x), uz = (c.plaza.cz - road.z), L = Math.hypot(ux, uz); for (let k = 0.15; k < 0.9; k += 0.05) { const px = road.x + ux * k, pz = road.z + uz * k; for (const a of t) if (Math.hypot(px - c.plaza.cx, pz - c.plaza.cz) < c.plaza.r) expect(Math.hypot(a.x - px, a.z - pz), `course ${i}`).toBeGreaterThan(1.2); void L; } }
  });
});
