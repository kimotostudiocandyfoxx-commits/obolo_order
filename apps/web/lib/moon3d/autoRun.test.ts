import { describe, expect, it } from 'vitest';
import { RUN, idleRun, planRun, segDist, startRun, stepRun, stopPointFor } from './autoRun';
import type { Circle } from './chatCam';

const bound = { centre: { x: 0, z: 0 }, r: 14 };
const sofa: Circle = { x: 0, z: 0, r: 3.2 };
const d = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('stop point (the conversation distance, on the hero\'s side, clear ground)', () => {
  it('open ground: exactly dist from the friend on the hero side', () => {
    const r = stopPointFor({ friend: { x: 8, z: 8 }, hero: { x: 8, z: 14 }, dist: 2.5, circles: [sofa], bound });
    expect(r.ok).toBe(true); expect(r.turn).toBe(0); expect(d(r.p, { x: 8, z: 8 })).toBeCloseTo(2.5, 6); expect(r.p.z).toBeGreaterThan(9);
  });
  it('friend beside the sofa / dome: the spot turns round to clear ground, never inside the sofa', () => {
    for (let a = 0; a < 360; a += 30) {
      const friend = { x: Math.sin((a * Math.PI) / 180) * 5.4, z: Math.cos((a * Math.PI) / 180) * 5.4 };
      const r = stopPointFor({ friend, hero: { x: 0, z: 0.2 }, dist: 2.5, circles: [sofa], bound }); // the hero on the far side of the sofa
      expect(r.ok, `a=${a}`).toBe(true); expect(d(r.p, sofa)).toBeGreaterThanOrEqual(3.2 + RUN.margin - 1e-9);
    }
  });
  it('a friend at the plaza edge: the spot is inside the plaza', () => {
    const r = stopPointFor({ friend: { x: 0, z: 13.4 }, hero: { x: 0, z: 22 }, dist: 2.5, circles: [sofa], bound });
    expect(d(r.p, bound.centre)).toBeLessThanOrEqual(14 + 1e-9); expect(r.ok).toBe(true); expect(r.turn).toBeGreaterThan(0);
  });
  it('two friends close together: the spot keeps clear of the second', () => {
    const other: Circle = { x: 8, z: 10.2, r: 0.8 };
    const r = stopPointFor({ friend: { x: 8, z: 8 }, hero: { x: 8, z: 16 }, dist: 2.5, circles: [sofa, other], bound });
    expect(r.ok).toBe(true); expect(d(r.p, other)).toBeGreaterThanOrEqual(0.8 + RUN.margin - 1e-9);
  });
  it('the hero already beside the friend (same spot) still gives a valid point', () => {
    const r = stopPointFor({ friend: { x: 6, z: 6 }, hero: { x: 6, z: 6 }, dist: 2.5, circles: [sofa], bound });
    expect(Number.isFinite(r.p.x)).toBe(true); expect(d(r.p, { x: 6, z: 6 })).toBeCloseTo(2.5, 6);
  });
});
describe('run path', () => {
  it('straight when clear, a sidestep round a blocking obstacle (the way stays out of it)', () => {
    expect(planRun({ x: -8, z: 0 }, { x: 8, z: 0 }, [{ x: 0, z: 9, r: 1 }])).toEqual([{ x: 8, z: 0 }]);
    const wp = planRun({ x: -8, z: 0 }, { x: 8, z: 0 }, [sofa]);
    expect(wp.length).toBeGreaterThan(1);
    let a = { x: -8, z: 0 };
    for (const b of wp) { expect(segDist(sofa, a, b) - sofa.r).toBeGreaterThanOrEqual(RUN.margin - 0.05); a = b; }
    expect(wp[wp.length - 1]).toEqual({ x: 8, z: 0 });
  });
  it('two obstacles in a row are both passed', () => {
    const wp = planRun({ x: -10, z: 0 }, { x: 10, z: 0 }, [{ x: -3, z: 0, r: 1 }, { x: 3, z: 0.2, r: 1 }]);
    let a = { x: -10, z: 0 };
    for (const b of wp) { for (const c of [{ x: -3, z: 0, r: 1 }, { x: 3, z: 0.2, r: 1 }]) expect(segDist(c, a, b) - c.r).toBeGreaterThan(0.2); a = b; }
  });
});
describe('the autoRun state (cannot latch)', () => {
  const sim = (s0: ReturnType<typeof startRun>, speed: number, o: { stopAt?: number; pointerAt?: number } = {}) => {
    let s = s0, pos = { x: -8, z: 0 }, glideAt = -1, t = 0;
    for (; t < 10; t += 0.05) {
      const r = stepRun(s, { dt: 0.05, pos, pointer: o.pointerAt != null && t >= o.pointerAt });
      s = r.s;
      if (r.glide && glideAt < 0) glideAt = t;
      if (r.dir) pos = { x: pos.x + r.dir.x * speed * 0.05, z: pos.z + r.dir.z * speed * 0.05 };
      if (s.phase !== 'running') break;
    }
    return { s, pos, glideAt, t };
  };
  it('runs to the stop point, glides when close, arrives', () => {
    const r = sim(startRun({ x: -8, z: 0 }, { x: 4, z: 0 }, []), 2.5);
    expect(r.s.phase).toBe('arrived'); expect(d(r.pos, { x: 4, z: 0 })).toBeLessThanOrEqual(RUN.arriveR + 0.2);
    expect(r.glideAt).toBeGreaterThan(0); expect(r.glideAt).toBeLessThan(r.t);
  });
  it('a new pointerdown aborts at once', () => { const r = sim(startRun({ x: -8, z: 0 }, { x: 4, z: 0 }, []), 2.5, { pointerAt: 1 }); expect(r.s.phase).toBe('aborted'); expect(r.pos.x).toBeLessThan(-4); });
  it('never runs longer than the limit (8 s) (a stuck hero times out)', () => { const r = sim(startRun({ x: -8, z: 0 }, { x: 4, z: 0 }, []), 0.01); expect(r.s.phase).toBe('timeout'); expect(r.t).toBeLessThanOrEqual(RUN.maxS + 0.1); });
  it('idle / finished states give no direction; abort flag works', () => {
    expect(stepRun(idleRun(), { dt: 0.05, pos: { x: 0, z: 0 } }).dir).toBeNull();
    expect(stepRun(startRun({ x: 0, z: 0 }, { x: 5, z: 0 }, []), { dt: 0.05, pos: { x: 0, z: 0 }, abort: true }).s.phase).toBe('aborted');
  });
});

describe('stepRun options for the two-shot (a larger glide radius, an early hand-over to the settle)', () => {
  const s0 = startRun({ x: 0, z: 0 }, { x: 10, z: 0 }, []);
  it('glide starts at the given radius instead of RUN.glideR', () => {
    expect(stepRun(s0, { dt: 0.016, pos: { x: 7, z: 0 } }).glide).toBe(false);
    expect(stepRun(s0, { dt: 0.016, pos: { x: 7, z: 0 }, glideR: 4 }).glide).toBe(true);
  });
  it('arrives at the given radius (the hero never has to hit the exact spot while running)', () => {
    expect(stepRun(s0, { dt: 0.016, pos: { x: 9.2, z: 0 } }).s.phase).toBe('running');
    expect(stepRun(s0, { dt: 0.016, pos: { x: 9.2, z: 0 }, arriveR: 1 }).s.phase).toBe('arrived');
  });
});

import { pathLeftFrom } from './autoRun';
describe('the glide / hand-over waits for the way round, not the straight line', () => {
  it('pathLeftFrom sums the legs from the next waypoint', () => {
    expect(pathLeftFrom({ x: 0, z: 0 }, [{ x: 0, z: 3 }, { x: 4, z: 3 }], 0)).toBeCloseTo(7, 9);
    expect(pathLeftFrom({ x: 0, z: 3 }, [{ x: 0, z: 3 }, { x: 4, z: 3 }], 1)).toBeCloseTo(4, 9);
  });
  it('a hero 2 from the goal in a straight line but with a detour of 7 does not start the glide', () => {
    const s = startRun({ x: 0, z: 0 }, { x: 2, z: 0 }, [{ x: 1, z: 0, r: 0.6 }]);
    expect(s.wp.length).toBeGreaterThan(1);
    expect(stepRun(s, { dt: 0.016, pos: { x: 0, z: 0 }, glideR: 2.05 }).glide).toBe(false);
  });
});
