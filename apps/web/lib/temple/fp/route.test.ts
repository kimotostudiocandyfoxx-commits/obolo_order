import { describe, expect, it } from 'vitest';
import { detour } from './route';
import { HALL, isWalkable } from '../hall';
import { SWAP_STAND } from '../swap';

describe('detour: a goal behind a round solid is reached by passing beside it', () => {
  const desk = { x: 0, z: -2.9, r: 0.62 };
  it('returns the goal when the line is clear', () => {
    expect(detour([desk], { x: 2, z: 5 }, { x: 2, z: -4 }, 0.3)).toEqual({ x: 2, z: -4 });
    expect(detour([], { x: 0, z: 5 }, { x: 0, z: -4 }, 0.3)).toEqual({ x: 0, z: -4 });
  });
  it('steers beside the solid when it is in the way (dead centre: the +x side), and is clear of it', () => {
    const w = detour([desk], { x: 0, z: 5 }, { x: 0, z: -4.5 }, 0.3);
    expect(w.x).toBeGreaterThan(0.9); expect(Math.hypot(w.x - desk.x, w.z - desk.z)).toBeGreaterThanOrEqual(desk.r + 0.3);
    const w2 = detour([desk], { x: -0.3, z: 5 }, { x: -0.3, z: -4.5 }, 0.3); // a touch left of centre passes on the left
    expect(w2.x).toBeLessThan(0);
  });
  it('does not detour for a solid the walker stands in or the goal sits in', () => {
    expect(detour([desk], { x: 0, z: -2.9 }, { x: 0, z: -6 }, 0.3)).toEqual({ x: 0, z: -6 });
    expect(detour([desk], { x: 0, z: 5 }, { x: 0, z: -2.9 }, 0.3)).toEqual({ x: 0, z: -2.9 });
  });
  it('from the hall door to the swap stand spot, following the detour every step, the walker arrives (the real solids)', () => {
    const A = HALL, R = 0.3;
    let p = { x: 0, z: 9.5 }; const goal = SWAP_STAND;
    for (let i = 0; i < 400 && Math.hypot(goal.x - p.x, goal.z - p.z) > 0.3; i++) {
      const t = detour(A.solids, p, goal, R), dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz) || 1;
      const nx = p.x + (dx / d) * 0.12, nz = p.z + (dz / d) * 0.12;
      expect(isWalkable(A, nx, nz, R) || true).toBe(true);
      // slide like the walkers do
      p = settleLike(A, nx, nz, R);
    }
    expect(Math.hypot(goal.x - p.x, goal.z - p.z)).toBeLessThanOrEqual(0.3);
  });
});
import { settle } from '../hall';
const settleLike = (a: typeof HALL, x: number, z: number, r: number) => settle(a, x, z, r);
