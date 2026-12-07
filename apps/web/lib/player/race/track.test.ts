import { describe, expect, it } from 'vitest';
import {
  barsPerRow,
  buildCourse,
  camFollow,
  chooseRow,
  curveAt,
  HILL_MAX,
  hillAt,
  isJust,
  LANES,
  laneOf,
  laneXs,
  makeRow,
  onBeat,
  project,
  roadHalf,
  rng,
  rowReached,
  SEG_LEN,
  steer,
  toBar,
  X_MAX,
} from './track';

describe('Saturn record race: the course', () => {
  it('is the same for the same seed and different for another; starts straight and flat; curves both ways, gates, labels', () => {
    const a = buildCourse(7);
    const b = buildCourse(7);
    const c = buildCourse(8);
    expect(a.map((s) => s.curve)).toEqual(b.map((s) => s.curve));
    expect(a.map((s) => s.curve)).not.toEqual(c.map((s) => s.curve));
    expect(a.slice(0, 40).every((s) => s.curve === 0 && s.hill === 0)).toBe(true);
    expect(a.some((s) => s.curve > 1)).toBe(true);
    expect(a.some((s) => s.curve < -1)).toBe(true);
    expect(a.filter((s) => s.gate).length).toBeGreaterThan(5);
    expect(a.filter((s) => s.label).length).toBeGreaterThan(2);
    expect(curveAt(a, 0)).toBe(0);
  });

  it('has gentle hills: within ±HILL_MAX, no sudden steps, back to flat at the lap end', () => {
    for (const seed of [1, 7, 42, 999]) {
      const c = buildCourse(seed);
      expect(c.some((s) => Math.abs(s.hill) > 150)).toBe(true);
      for (let i = 1; i < c.length; i++) {
        expect(Math.abs(c[i].hill)).toBeLessThanOrEqual(HILL_MAX);
        expect(Math.abs(c[i].hill - c[i - 1].hill)).toBeLessThan(15);
      }
      expect(Math.abs(c[c.length - 1].hill)).toBeLessThan(20);
      expect(hillAt(c, SEG_LEN * 10.5)).toBe(0);
    }
  });

  it('projects near → far: y rises toward the horizon, the road narrows, every screen shape', () => {
    const c = buildCourse();
    for (const [W, H] of [[375, 667], [393, 852], [412, 915], [844, 390], [1920, 1080], [1000, 1000], [3440, 1440]]) {
      const horizon = H * 0.4;
      const p = project(c, 1234, 0, W, H, horizon);
      expect(p[0].y).toBeGreaterThan(p[10].y);
      expect(p[0].w).toBeGreaterThan(p[10].w);
      expect(p[0].y).toBeGreaterThan(H * 0.8);
      expect(p[2].w * 2).toBeGreaterThan(Math.min(W, H * 1.3) * 0.5);
    }
  });

  it('the road is never a giant on a wide screen, and sideways screens follow the kart less', () => {
    expect(roadHalf(844, 390)).toBeLessThanOrEqual(390 * 0.65 + 1);
    expect(roadHalf(390, 844)).toBeCloseTo((844 * 0.62) / 2);
    expect(camFollow(844, 390)).toBeLessThan(camFollow(390, 844));
  });

  it('a straight keeps the road centred under the camera; a camera on the right sees it slide left', () => {
    const c = buildCourse();
    const mid = project(c, 0, 0, 400, 800, 320);
    expect(Math.abs(mid[5].x - 200)).toBeLessThan(1);
    const right = project(c, 0, 0.5, 400, 800, 320);
    expect(right[5].x).toBeLessThan(200);
  });
});

describe('Saturn record race: rows of kororins (a choice line)', () => {
  it('three different singers, the unheard first, filled with heard ones only when needed', () => {
    const r = rng(5);
    const row = chooseRow(12, new Set(), 0, r);
    expect(row.length).toBe(3);
    expect(new Set(row).size).toBe(3);
    const heard = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const late = chooseRow(12, heard, 0, r);
    expect(late).toContain(11);
    expect(new Set(late).size).toBe(3);
    // going round from the cursor: everyone gets offered
    const offered = new Set<number>();
    for (let k = 0; k < 4; k++) chooseRow(12, new Set(), k * 3, r).forEach((i) => offered.add(i));
    expect(offered.size).toBe(12);
    expect(chooseRow(2, new Set(), 0, r).length).toBe(2);
    expect(chooseRow(1, new Set(), 0, r)).toEqual([0]);
  });

  it('the lanes: 3 across, 2 at the sides, 1 in the centre; the nearest lane is the pick', () => {
    expect(laneXs(3)).toEqual([...LANES]);
    expect(laneXs(2)).toEqual([LANES[0], LANES[2]]);
    expect(laneXs(1)).toEqual([0]);
    const row = makeRow(10000, [4, 7, 9]);
    expect(laneOf(row, -0.6).lane).toBe(0);
    expect(laneOf(row, 0.05).lane).toBe(1);
    expect(laneOf(row, 0.7).lane).toBe(2);
    expect(isJust(laneOf(row, 0.65).off)).toBe(true);
    expect(isJust(laneOf(row, 0.4).off)).toBe(false);
    expect(rowReached(row, 9000)).toBe(false);
    expect(rowReached(row, 10000)).toBe(true);
  });

  it('rows come every few seconds on bar lines, whatever the tempo', () => {
    for (const bpm of [82, 89, 128, 140]) {
      const barS = (60 / bpm) * 4;
      const gap = barsPerRow(barS) * barS;
      expect(gap).toBeGreaterThan(2.6);
      expect(gap).toBeLessThan(6.1);
    }
    expect(toBar(10, 8, 0.5, 2)).toBeCloseTo(3);
    expect(onBeat(0.05)).toBe(true);
    expect(onBeat(0.95)).toBe(true);
    expect(onBeat(0.5)).toBe(false);
  });
});

describe('Saturn record race: steering', () => {
  it('the assist only settles you onto the nearest lane when you let go — it never picks a kororin for you', () => {
    let x = 0.4;
    for (let k = 0; k < 240; k++) x = steer({ x, input: 0, dt: 1 / 60, speed: 1, curve: 0, idle: 1 });
    expect(Math.abs(x - 0.62)).toBeLessThan(0.05);
    let y = 0.2;
    for (let k = 0; k < 240; k++) y = steer({ x: y, input: 0, dt: 1 / 60, speed: 1, curve: 0, idle: 1 });
    expect(Math.abs(y)).toBeLessThan(0.05);
    // no assist while the finger moves or just after
    expect(steer({ x: 0.4, input: 0, dt: 1 / 60, speed: 1, curve: 0, idle: 0.1 })).toBe(0.4);
    let z = 0;
    for (let k = 0; k < 600; k++) z = steer({ x: z, input: 1, dt: 1 / 60, speed: 1, curve: 0, idle: 0 });
    expect(z).toBeLessThanOrEqual(X_MAX);
  });
});
