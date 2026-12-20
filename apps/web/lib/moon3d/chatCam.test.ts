import { describe, expect, it } from 'vitest';
import { CAM_CLEAR, circlesOfSolids, detourOffset, pickChatCamera, type Circle } from './chatCam';

const bound = { centre: { x: 0, z: 0 }, r: 14 };
const sofa: Circle[] = [{ x: 0, z: 0, r: 3.2 }];
const d = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('chat camera side', () => {
  it('open ground: the camera takes the hero side, at the requested distance, and the friend turns toward it', () => {
    const p = pickChatCamera({ friend: { x: 8, z: 8 }, hero: { x: 8, z: 14 }, dist: 2.6, circles: sofa, bound });
    expect(p.clear).toBe(true); expect(d(p.cam, { x: 8, z: 8 })).toBeCloseTo(2.6, 6);
    expect(p.dir.z).toBeGreaterThan(0.8); // toward the hero (+z)
    expect(Math.sin(p.yaw)).toBeCloseTo(p.dir.x, 6); expect(Math.cos(p.yaw)).toBeCloseTo(p.dir.z, 6);
  });
  it('never inside an obstacle, never through the sofa, never inside the hero, always inside the plaza (many friend / hero places)', () => {
    for (let fa = 0; fa < 360; fa += 30) for (const fr of [4.2, 6, 9, 12.5]) for (let ha = 0; ha < 360; ha += 90) {
      const friend = { x: Math.sin((fa * Math.PI) / 180) * fr, z: Math.cos((fa * Math.PI) / 180) * fr };
      const hero = { x: Math.sin((ha * Math.PI) / 180) * 9, z: Math.cos((ha * Math.PI) / 180) * 9 };
      if (d(friend, hero) < 1) continue;
      const p = pickChatCamera({ friend, hero, dist: 2.6, circles: sofa, bound });
      expect(p.clear).toBe(true);
      expect(Math.hypot(p.cam.x, p.cam.z) - 3.2).toBeGreaterThanOrEqual(CAM_CLEAR - 1e-9);
      expect(d(p.cam, hero)).toBeGreaterThan(0.3);
      expect(Math.hypot(p.cam.x, p.cam.z)).toBeLessThanOrEqual(bound.r + 1e-9);
    }
  });
  it('a friend next to the sofa on the far side from the hero: the camera does not go through the sofa', () => {
    const friend = { x: 0, z: -4.2 }, hero = { x: 0, z: 10 }; // the sofa is between them
    const p = pickChatCamera({ friend, hero, dist: 2.6, circles: sofa, bound });
    expect(p.clear).toBe(true);
    for (let t = 0.2; t <= 1; t += 0.1) expect(Math.hypot(friend.x + p.dir.x * 2.6 * t, friend.z + p.dir.z * 2.6 * t)).toBeGreaterThan(3.2);
  });
  it('a friend at the plaza edge: the camera comes from the inside, not from outside the plaza', () => {
    const p = pickChatCamera({ friend: { x: 0, z: 13.5 }, hero: { x: 0, z: 18 }, dist: 2.6, circles: sofa, bound });
    expect(Math.hypot(p.cam.x, p.cam.z)).toBeLessThanOrEqual(14 + 1e-9);
    expect(p.dir.z).toBeLessThan(0.5);
  });
  it('a cramped spot shortens the distance instead of failing', () => {
    const tight: Circle[] = [{ x: 0, z: 0, r: 3.2 }, { x: 4, z: 0, r: 1.5 }, { x: -4, z: 0, r: 1.5 }, { x: 0, z: 4.5, r: 1.5 }];
    const p = pickChatCamera({ friend: { x: 0, z: 2.8 + 3.2 - 1.7 }, hero: { x: 0, z: 9 }, dist: 2.6, circles: tight, bound });
    expect(Number.isFinite(p.cam.x)).toBe(true);
    expect(p.dist).toBeLessThanOrEqual(2.6);
  });
  it('the friend is not moved: the pick depends only on where things are (deterministic)', () => {
    const a = pickChatCamera({ friend: { x: 5, z: 5 }, hero: { x: 0, z: 12 }, dist: 2.6, circles: sofa, bound });
    const b = pickChatCamera({ friend: { x: 5, z: 5 }, hero: { x: 0, z: 12 }, dist: 2.6, circles: sofa, bound });
    expect(a).toEqual(b);
  });
  it('capsule solids become circles along their axis in avatar heights', () => {
    const c = circlesOfSolids([{ x: 0, z: 0, yaw: 0, half: 2.9, r: 2.9 }], 1 / 2.9);
    expect(c.length).toBeGreaterThanOrEqual(2); expect(c.every((k) => Math.abs(k.r - 1) < 1e-9)).toBe(true);
    expect(Math.min(...c.map((k) => k.x))).toBeCloseTo(-1, 6); expect(Math.max(...c.map((k) => k.x))).toBeCloseTo(1, 6);
  });
  it('the camera way bulges round an obstacle on the line, and stays straight when the line is clear', () => {
    const a = { x: 0, z: 20 }, b = { x: 0, z: -9 };
    const straight = detourOffset(a, b, [{ x: 20, z: 0, r: 2 }]);
    expect(straight).toEqual({ x: 0, z: 0 });
    const c = detourOffset(a, b, sofa, 1.2);
    for (let i = 0; i <= 20; i++) { const k = i / 20; const p = { x: a.x + (b.x - a.x) * k + 4 * k * (1 - k) * c.x, z: a.z + (b.z - a.z) * k + 4 * k * (1 - k) * c.z }; expect(Math.hypot(p.x, p.z) - 3.2).toBeGreaterThanOrEqual(1.2 - 0.12); }
    expect(Math.abs(c.x)).toBeGreaterThan(1);
  });
});
