import { describe, expect, it } from 'vitest';
import { buildCourse, curveAt, hits, LANES, layPickups, nextAhead, passed, project, relay, SEG_LEN, steer } from './track';

describe('Saturn record race: the course', () => {
  it('is the same for the same seed, starts straight, has curves both ways, gates and labels', () => {
    const a = buildCourse(7);
    const b = buildCourse(7);
    expect(a.map((s) => s.curve)).toEqual(b.map((s) => s.curve));
    expect(a.slice(0, 40).every((s) => s.curve === 0)).toBe(true);
    expect(a.some((s) => s.curve > 1)).toBe(true);
    expect(a.some((s) => s.curve < -1)).toBe(true);
    expect(a.filter((s) => s.gate).length).toBeGreaterThan(5);
    expect(a.filter((s) => s.label).length).toBeGreaterThan(2);
    expect(curveAt(a, 0)).toBe(0);
  });

  it('projects near → far: y rises toward the horizon, the road narrows, every phone shape', () => {
    const c = buildCourse();
    for (const [W, H] of [[375, 667], [393, 852], [412, 915], [844, 390], [1920, 1080], [1000, 1000]]) {
      const horizon = H * 0.4;
      const p = project(c, 1234, 0, W, H, horizon);
      expect(p[0].y).toBeGreaterThan(p[10].y);
      expect(p[0].w).toBeGreaterThan(p[10].w);
      expect(p[p.length - 1].y).toBeGreaterThan(horizon - 1);
      // the near road is on the screen and wide enough to read lanes
      expect(p[0].y).toBeGreaterThan(H * 0.8);
      expect(p[2].w * 2).toBeGreaterThan(W * 0.5);
    }
  });

  it('a straight keeps the road centred under the camera; a player on the right sees it slide left', () => {
    const c = buildCourse();
    const mid = project(c, 0, 0, 400, 800, 320);
    expect(Math.abs(mid[5].x - 200)).toBeLessThan(1);
    const right = project(c, 0, 0.5, 400, 800, 320);
    expect(right[5].x).toBeLessThan(200);
  });
});

describe('Saturn record race: the kororins', () => {
  it('one per singer, ahead and spaced, never the same lane three times', () => {
    const ps = layPickups(12, 1000, 5000);
    expect(ps.map((p) => p.who)).toEqual([...Array(12).keys()]);
    for (let i = 1; i < ps.length; i++) expect(ps[i].z - ps[i - 1].z).toBe(5000);
    for (let i = 2; i < ps.length; i++) expect(ps[i].x === ps[i - 1].x && ps[i].x === ps[i - 2].x).toBe(false);
    expect(ps.every((p) => (LANES as readonly number[]).includes(p.x))).toBe(true);
  });

  it('a hit needs the same lane and the same place; a pass is behind the kart; a miss comes back later', () => {
    const p = { who: 0, z: 10000, x: 0.62, got: false };
    expect(hits(p, 10000, 0.6)).toBe(true);
    expect(hits(p, 10000, 0)).toBe(false);
    expect(hits(p, 9000, 0.62)).toBe(false);
    expect(passed(p, 10000 + SEG_LEN * 2)).toBe(true);
    const r = relay(p, 12000, 5000, 1);
    expect(r.z).toBeGreaterThan(12000);
    expect(r.x).not.toBe(p.x);
  });

  it('the assist pulls toward the next kororin when the player lets go, never off the record', () => {
    let x = 0;
    for (let k = 0; k < 120; k++) x = steer({ x, input: 0, dt: 1 / 60, speed: 1, curve: 0, assistTo: 0.62 });
    expect(x).toBeGreaterThan(0.5);
    let y = 0;
    for (let k = 0; k < 600; k++) y = steer({ x: y, input: 1, dt: 1 / 60, speed: 1, curve: 0, assistTo: -0.62 });
    expect(y).toBeLessThanOrEqual(1.05);
    const ps = layPickups(3, 0, 1000);
    expect(nextAhead(ps, 0, 1500)?.who).toBe(0);
    expect(nextAhead(ps, 2500, 400)).toBeNull();
  });
});
