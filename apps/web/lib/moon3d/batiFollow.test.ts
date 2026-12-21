import { describe, expect, it } from 'vitest';
import { BATI_FOLLOW, followTarget, inSafe, offsetAt, safeRect, stepFollow, type Project } from './batiFollow';

// a simple top-down-ish camera behind the hero looking along +z: screen x = centre + x*s, screen y falls as z grows (farther = higher), near = lower
const view = { W: 390, H: 844 };
const project: Project = (x, z) => ({ x: view.W / 2 + x * 60, y: view.H * 0.75 - z * 55, ok: z > -8 });

describe('screen clamp', () => {
  it('the safe frame keeps 12% off the edges and 90 px above the bottom on a phone', () => {
    const r = safeRect(view);
    expect(r.l).toBeCloseTo(390 * 0.12); expect(r.r).toBeCloseTo(390 * 0.88); expect(r.t).toBeCloseTo(844 * 0.12);
    expect(r.b).toBeLessThanOrEqual(844 - 90);
    expect(safeRect({ W: 1180, H: 820 }).b).toBeLessThanOrEqual(820 - 110);
  });
  it('inSafe rejects points outside the frame or behind the camera', () => {
    expect(inSafe({ x: 195, y: 400, ok: true }, view)).toBe(true);
    expect(inSafe({ x: 10, y: 400, ok: true }, view)).toBe(false);
    expect(inSafe({ x: 195, y: 840, ok: true }, view)).toBe(false);
    expect(inSafe({ x: 195, y: 400, ok: false }, view)).toBe(false);
  });
  it('the preferred spot is beside the hero (right), a little behind, about 1.2 hero heights away', () => {
    const o = offsetAt(0, 2, 1, 1); // yaw 0: forward +z, right +x
    expect(o.x).toBeCloseTo(BATI_FOLLOW.side * 2); expect(o.z).toBeCloseTo(-BATI_FOLLOW.back * 2);
    const d = Math.hypot(o.x, o.z) / 2; expect(d).toBeGreaterThan(1.1); expect(d).toBeLessThan(1.5);
    const o2 = offsetAt(Math.PI / 2, 2, 1, 1); // facing +x: right is -z
    expect(o2.z).toBeLessThan(-1);
  });
  it('the target is the preferred spot when it is on screen, else it comes closer, else the other side, and is always on screen', () => {
    const hero = { x: 0, z: 0 };
    const t = followTarget(hero, 0, 2, project, view);
    expect(inSafe(project(t.x, t.z), view)).toBe(true);
    // a hero near the right edge: the right side would leave the frame
    const edge = { x: 2.7, z: 0 };
    const te = followTarget(edge, 0, 2, project, view);
    expect(inSafe(project(te.x, te.z), view)).toBe(true);
    expect(Math.hypot(te.x - edge.x, te.z - edge.z)).toBeLessThanOrEqual(Math.hypot(...Object.values(offsetAt(0, 2, 1, 1))) + 1e-9);
  });
  it('never farther than ~2.5 hero heights, and jumps back when off screen', () => {
    const hero = { x: 0, z: 0 }, hk = 2;
    let cur = { x: 30, z: 0 };
    const target = followTarget(hero, 0, hk, project, view);
    const r = stepFollow(cur, target, hero, hk, 1 / 60, 1, project, view);
    expect(Math.hypot(r.pos.x - hero.x, r.pos.z - hero.z)).toBeLessThanOrEqual(BATI_FOLLOW.maxLag * hk + 1e-9);
    expect(r.snapped).toBe(true);
    // a long run: the hero moves far each step, Bati keeps up and stays on screen (the camera follows the hero, so the hero is at the same screen spot)
    cur = { x: 1, z: -1 };
    let h = { x: 0, z: 0 };
    for (let i = 0; i < 600; i++) {
      h = { x: h.x + 0.2, z: h.z + 0.05 };
      const shifted: Project = (x, z) => project(x - h.x, z - h.z);
      const tg = followTarget(h, 0.3, hk, shifted, view);
      cur = stepFollow(cur, tg, h, hk, 1 / 60, 1, shifted, view).pos;
      expect(Math.hypot(cur.x - h.x, cur.z - h.z)).toBeLessThanOrEqual(BATI_FOLLOW.maxLag * hk + 1e-6);
    }
    const shifted: Project = (x, z) => project(x - h.x, z - h.z);
    expect(inSafe(shifted(cur.x, cur.z), view)).toBe(true);
  });
  it('catches up faster when the hero runs', () => {
    const hero = { x: 0, z: 0 }, target = { x: 2, z: -1 }, cur = { x: 0, z: 0 };
    const slow = stepFollow(cur, target, hero, 2, 0.1, 0, project, view).pos, fast = stepFollow(cur, target, hero, 2, 0.1, 1, project, view).pos;
    expect(Math.hypot(fast.x, fast.z)).toBeGreaterThan(Math.hypot(slow.x, slow.z));
  });
});
