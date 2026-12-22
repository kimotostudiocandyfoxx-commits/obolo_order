import { describe, expect, it } from 'vitest';
import { HERO_H } from './feel';
import { PAD, padColliderR } from './summon';
import { DEFAULT_CAM_XZ, ROCKET, ROCKET_PORTRAIT, ROCKET_WIDE, avoidRocket, rocketColliderR, rocketIdle, rocketOn, rocketOverrideFrom, rocketPlaceFor, rocketSolid, rocketYawToward } from './rocket';

const SOFA_CAPSULE_R = 1.15 + 0.3; // sofa b: box half-depth 1.15 (+ walker margin); the long half-length is 1.55
describe('rocket switch and place', () => {
  it('?rocket=0 turns it off, anything else leaves it on', () => {
    expect(rocketOn('0')).toBe(false); expect(rocketOn(null)).toBe(true); expect(rocketOn('1')).toBe(true);
  });
  it('?rocketat overrides the place; junk is ignored', () => {
    expect(rocketOverrideFrom('-2,3')).toEqual({ x: -2, z: 3, h: ROCKET_WIDE.h });
    expect(rocketOverrideFrom('-2,3,1.2')).toEqual({ x: -2, z: 3, h: 1.2 });
    expect(rocketOverrideFrom('a,b')).toBeNull(); expect(rocketOverrideFrom(null)).toBeNull();
    expect(rocketPlaceFor(true, { x: 1, z: 1, h: 1 })).toEqual({ x: 1, z: 1, h: 1 });
  });
  it('is at the LEFT of the sofa (screen left = -x) on both screen classes, in front of the sofa line or beside it', () => {
    for (const p of [ROCKET_WIDE, ROCKET_PORTRAIT]) { expect(p.x).toBeLessThan(0); expect(p.z).toBeGreaterThan(0); }
    expect(rocketPlaceFor(true)).toBe(ROCKET_PORTRAIT); expect(rocketPlaceFor(false)).toBe(ROCKET_WIDE);
  });
  it('is 1.5 to 2.2 hero heights tall', () => { for (const p of [ROCKET_WIDE, ROCKET_PORTRAIT]) { expect(p.h).toBeGreaterThanOrEqual(1.5); expect(p.h).toBeLessThanOrEqual(2.2); } });
});
describe('rocket collider and clearances', () => {
  const walkerR = 0.31;
  for (const [name, p] of [['wide', ROCKET_WIDE], ['portrait', ROCKET_PORTRAIT]] as const) {
    it(`${name}: does not overlap the sofa's capsule, the table, or the summon pad`, () => {
      const r = rocketColliderR(p, walkerR);
      // the sofa capsule: axis along x (SOFA_YAW = 0) from -0.4 to 0.4 (half = 1.55 - 1.15), radius 1.45
      const cx = Math.max(-0.4, Math.min(0.4, p.x)), dSofa = Math.hypot(p.x - cx, p.z - 0);
      expect(dSofa).toBeGreaterThan(r + SOFA_CAPSULE_R);
      expect(Math.hypot(p.x - PAD.x, p.z - PAD.z)).toBeGreaterThan(r + padColliderR(walkerR));
      expect(Math.hypot(p.x - 1.2, p.z - 1.05)).toBeGreaterThan(r); // the side table
    });
  }
  it('the Jupiter-unit solid matches the avatar-height collider', () => {
    const s = rocketSolid(ROCKET_PORTRAIT, 0.3);
    expect(s.x).toBeCloseTo(ROCKET_PORTRAIT.x * HERO_H); expect(s.z).toBeCloseTo(ROCKET_PORTRAIT.z * HERO_H);
    expect(s.r).toBeCloseTo(rocketColliderR(ROCKET_PORTRAIT, 0.3) * HERO_H); expect(s.half).toBe(0);
  });
  it('a friend anchor inside the footprint is pushed out, one far away stays', () => {
    const p = ROCKET_WIDE, cx = p.x * HERO_H, cz = p.z * HERO_H;
    const a = avoidRocket(cx + 0.2, cz, 0.5, HERO_H, p);
    expect(Math.hypot(a.ax - cx, a.az - cz)).toBeGreaterThanOrEqual(p.h * ROCKET.footR * HERO_H + 0.5);
    expect(avoidRocket(cx + 30, cz, 0.5, HERO_H, p)).toEqual({ ax: cx + 30, az: cz });
  });
});
describe('rocket facing and idle', () => {
  it('the porthole faces the default camera', () => {
    const p = ROCKET_WIDE, yaw = rocketYawToward(p, DEFAULT_CAM_XZ.x, DEFAULT_CAM_XZ.z);
    const faceAngle = yaw + ROCKET.portholeRad; // where the porthole points (angle from +z toward +x)
    expect(faceAngle).toBeCloseTo(Math.atan2(DEFAULT_CAM_XZ.x - p.x, DEFAULT_CAM_XZ.z - p.z));
  });
  it('the idle is tiny, bounded and still under reduced motion', () => {
    for (let t = 0; t < 60; t += 0.37) { const i = rocketIdle(t); expect(Math.abs(i.rx)).toBeLessThan(0.012); expect(Math.abs(i.rz)).toBeLessThan(0.012); expect(i.dy).toBeGreaterThanOrEqual(0); expect(i.dy).toBeLessThan(0.004); }
    expect(rocketIdle(5, true)).toEqual({ rx: 0, rz: 0, dy: 0 });
  });
});
