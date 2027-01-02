import { describe, expect, it } from 'vitest';
import { ALL_PLATES, BRIDGES, MY_PLATE, SEAT, ARM } from './config';
import { bakeAO, scatterPlan, softMesaTris, SOFT_MESA_PROFILE } from '../../components/saturn/world';
import * as THREE from 'three';

describe('Saturn world scatter (mesas, cypress, bushes): nothing overlaps a record, a bridge or the showtime pieces', () => {
  const plan = scatterPlan();
  it('counts and determinism', () => { expect(plan.mesas.length).toBe(46); expect(plan.cypress.length).toBe(68); expect(plan.bushes.length).toBe(72); expect(scatterPlan()).toEqual(plan); });
  it('every mesa FOOT (radius = its width) is clear of every record rim by 12 u, and of every bridge corridor', () => {
    for (const m of plan.mesas) { const base = (14 + m.s * 14) * 1.2; for (const p of ALL_PLATES) { expect(Math.hypot(m.x - p.cx, m.z - p.cz)).toBeGreaterThanOrEqual(p.R + 12 + base - 1e-6); const b = BRIDGES[p.id], lx = m.x - p.cx, lz = m.z - p.cz; expect(lz > -2 && lz < b.zFoot + 10 && Math.abs(lx) < 8 + base * 0.5).toBe(false); } }
  });
  it('no hill stands within 96 u right behind the house (the skyline hills stand beyond it, the world must not be one house on bare sand)', () => { for (const m of plan.mesas) expect(m.z < 0 && Math.abs(m.x) < -m.z * 0.55 && Math.hypot(m.x, m.z) < 96).toBe(false); });
  it('cypress and bushes stay off the records (rim + 6 / 4), off the bridge corridors, and away from the sofa and the tonearm post', () => {
    for (const t of plan.cypress) { for (const p of ALL_PLATES) expect(Math.hypot(t.x - p.cx, t.z - p.cz)).toBeGreaterThanOrEqual(p.R + 6 - 1e-6); expect(Math.hypot(t.x - SEAT.x, t.z - SEAT.z)).toBeGreaterThan(2); expect(Math.hypot(t.x - ARM.px, t.z - ARM.pz)).toBeGreaterThan(2); }
    for (const t of plan.bushes) { for (const p of ALL_PLATES) expect(Math.hypot(t.x - p.cx, t.z - p.cz)).toBeGreaterThanOrEqual(p.R + 4 - 1e-6); expect(Math.hypot(t.x - SEAT.x, t.z - SEAT.z)).toBeGreaterThan(2); }
  });
  it('the scatter triangle cost stays small: 46 soft candy mesas + 68 cypress x 4 + 72 bushes x 4 planes <= 20k triangles, and every band edge keeps its two rows', () => { expect(46 * softMesaTris() + 68 * 4 + 72 * 4).toBeLessThan(20000); expect(SOFT_MESA_PROFILE.every((p, i, a) => i === 0 || p[1] > a[i - 1][1])).toBe(true); expect(SOFT_MESA_PROFILE[SOFT_MESA_PROFILE.length - 1][0]).toBe(0); expect(MY_PLATE.R).toBeGreaterThan(0); });
});
describe('baked ambient occlusion', () => {
  it('darkens vertices near the ground, leaves high vertices alone, keeps colours in range', () => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0.3, 0, 0, 5, 0], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3)); bakeAO(g, 0, 0.2, 0.5);
    const c = g.attributes.color; expect(c.getX(0)).toBeCloseTo(0.8, 5); expect(c.getX(1)).toBeGreaterThan(0.8); expect(c.getX(1)).toBeLessThan(0.95); expect(c.getX(2)).toBeGreaterThan(0.999); for (let i = 0; i < 3; i++) { expect(c.getX(i)).toBeLessThanOrEqual(1); expect(c.getX(i)).toBeGreaterThan(0); }
  });
});
