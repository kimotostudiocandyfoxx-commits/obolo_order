import { describe, expect, it } from 'vitest';
import { FLY, flyPose, hoverPose } from './furnitureFly';

const i = { x: 1.6, z: 5.9, h: 0.8, azTo: 0.3, reduced: false };
describe('flyPose', () => {
  it('pops over the piece, then leaves up and away, ends invisible', () => {
    const p0 = flyPose(0, i), pp = flyPose(FLY.pop, i), pEnd = flyPose(1, i);
    expect(p0.s).toBe(0); expect(pp.s).toBeCloseTo(FLY.size, 5);
    expect(pp.x).toBeCloseTo(i.x, 5); expect(pp.y).toBeGreaterThan(i.h);
    expect(pEnd.y).toBeGreaterThan(i.h + 10); expect(pEnd.z).toBeLessThan(i.z - 15); expect(pEnd.a).toBeCloseTo(0, 9);
  });
  it('rises monotonically after the pop and accelerates', () => {
    let last = -1, d1 = 0, d2 = 0;
    for (let k = 0; k <= 20; k++) { const p = flyPose(FLY.pop + (1 - FLY.pop) * (k / 20), i); expect(p.y).toBeGreaterThanOrEqual(last - 1e-9); if (k === 5) d1 = p.y - last; last = p.y; if (k === 20) d2 = p.y; }
    expect(d2).toBeGreaterThan(i.h + 10); expect(d1).toBeGreaterThan(0);
  });
  it("heads toward the planet's side of the sky (az to the left = -x)", () => {
    expect(flyPose(1, { ...i, azTo: 0.3 }).x).toBeLessThan(i.x);
    expect(flyPose(1, { ...i, azTo: -0.25 }).x).toBeGreaterThan(i.x);
  });
  it('reduced motion: straight up, no sideways, fades out, no shrink arc', () => {
    for (const u of [0, 0.3, 0.7, 1]) { const p = flyPose(u, { ...i, reduced: true }); expect(p.x).toBe(i.x); expect(p.z).toBe(i.z); expect(p.s).toBe(FLY.size); }
    expect(flyPose(1, { ...i, reduced: true }).a).toBeCloseTo(0, 9);
    expect(flyPose(1, { ...i, reduced: true }).y - flyPose(0, { ...i, reduced: true }).y).toBeLessThan(2);
  });
  it('clamps u', () => { expect(flyPose(-3, i).s).toBe(0); expect(flyPose(9, i).a).toBeCloseTo(0, 9); });
});
describe('hoverPose', () => {
  it('pops in over 0.25 s and bobs only when motion is allowed', () => {
    expect(hoverPose(0, 0.8, false).s).toBe(0); expect(hoverPose(1, 0.8, false).s).toBe(FLY.size);
    expect(hoverPose(1, 0.8, true).y).toBe(0.8 + 0.55); expect(hoverPose(0.4, 0.8, false).y).not.toBe(0.8 + 0.55);
  });
});
