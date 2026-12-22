import { describe, expect, it } from 'vitest';
import { HERO_H } from './feel';
import { PAD, padColliderR } from './summon';
import { DEFAULT_CAM_XZ, ROCKET, ROCKET_PORTRAIT, ROCKET_PORTRAIT_SIZES, ROCKET_TABLET_SIZES, ROCKET_WIDE, ROCKET_WIDE_SIZES, DEFAULT_SIZE, detourPath, rocketSizeFrom, screenClass, avoidRocket, rocketColliderR, rocketIdle, rocketOn, rocketOverrideFrom, rocketPlaceFor, rocketSolid, rocketYawToward } from './rocket';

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
  it('sizes 1 / 2 / 3 grow, on every screen class', () => { for (const T of [ROCKET_PORTRAIT_SIZES, ROCKET_TABLET_SIZES, ROCKET_WIDE_SIZES]) { expect(T[1].h).toBeLessThan(T[2].h); expect(T[2].h).toBeLessThan(T[3].h); } });
  it('?rocketsize picks a size, junk falls back to the default', () => { expect(rocketSizeFrom('1')).toBe(1); expect(rocketSizeFrom('3')).toBe(3); expect(rocketSizeFrom('x')).toBe(DEFAULT_SIZE); expect(rocketSizeFrom(null)).toBe(DEFAULT_SIZE); });
  it('screen classes', () => { expect(screenClass(390, 844)).toBe('phone'); expect(screenClass(768, 1024)).toBe('tablet'); expect(screenClass(1180, 820)).toBe('wide'); });
});
describe('rocket collider and clearances', () => {
  const walkerR = 0.31, HERO_START = { x: 0.5, z: 5.17 };
  for (const [cls, T] of [['phone', ROCKET_PORTRAIT_SIZES], ['tablet', ROCKET_TABLET_SIZES], ['wide', ROCKET_WIDE_SIZES]] as const) for (const size of [1, 2, 3] as const) {
    it(`${cls} size ${size}: clear of the sofa, the summon pad, the table and the hero's start`, () => {
      const p = T[size], r = rocketColliderR(p, walkerR);
      const cx = Math.max(-0.4, Math.min(0.4, p.x)), dSofa = Math.hypot(p.x - cx, p.z - 0);
      expect(dSofa).toBeGreaterThan(r + SOFA_CAPSULE_R);
      expect(Math.hypot(p.x - PAD.x, p.z - PAD.z)).toBeGreaterThan(r + padColliderR(walkerR) - (cls === 'wide' ? 0 : 0.01));
      expect(Math.hypot(p.x - 1.2, p.z - 1.05)).toBeGreaterThan(r);
      expect(Math.hypot(p.x - HERO_START.x, p.z - HERO_START.z)).toBeGreaterThan(r);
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
describe('detourPath', () => {
  it('bends a leg that crosses the circle, leaves a clear one alone', () => {
    const c = { x: 0, z: 0, r: 1 };
    expect(detourPath({ x: 5, z: 5 }, [{ x: 6, z: 6 }], c)).toEqual([{ x: 6, z: 6 }]);
    const out = detourPath({ x: -3, z: 0.2 }, [{ x: 3, z: 0.2 }], c);
    expect(out.length).toBeGreaterThan(1); expect(out[out.length - 1]).toEqual({ x: 3, z: 0.2 });
    for (let i = 0; i < out.length - 1; i++) { const a = i ? out[i - 1] : { x: -3, z: 0.2 }, b = out[i]; for (let k = 0; k <= 20; k++) { const t = k / 20; expect(Math.hypot(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)).toBeGreaterThan(0.95); } }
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
