import { describe, expect, it } from 'vitest';
import { GRID_VERTS, GRID_X, GRID_Y, hold, makeSlime, oldHop, poke, poseOf, slimeMesh, stepSlime, STILL, widthFor } from './slime';

const run = (seed: number, seconds: number, each?: (k: ReturnType<typeof makeSlime>) => void) => {
  const k = makeSlime(seed);
  for (let i = 0; i < seconds * 60; i++) {
    stepSlime(k, 1 / 60);
    each?.(k);
  }
  return k;
};

describe('コロリンのスライムの動き', () => {
  it('hops by itself, lands on the ground and never sinks under it', () => {
    let top = 0;
    let landings = 0;
    let last = -9;
    run(3, 12, (k) => {
      expect(k.y).toBeGreaterThanOrEqual(0);
      top = Math.max(top, k.y);
      if (k.landedAt !== last) {
        last = k.landedAt;
        landings++;
      }
    });
    expect(top).toBeGreaterThan(0.15);
    expect(top).toBeLessThan(0.9);
    expect(landings).toBeGreaterThanOrEqual(3);
  });

  it('squats before the hop, stretches in the air and squashes hard on the landing', () => {
    let squat = 0;
    let stretch = 0;
    let splat = 0;
    run(5, 12, (k) => {
      if (k.phase === 'squat') squat = Math.min(squat, k.s);
      if (k.phase === 'air') stretch = Math.max(stretch, k.s);
      if (k.phase === 'land') splat = Math.min(splat, k.s);
    });
    expect(squat).toBeLessThan(-0.08);
    expect(stretch).toBeGreaterThan(0.12);
    expect(splat).toBeLessThan(-0.15);
  });

  it('the landing rings 2–3 times and then settles (a damped spring)', () => {
    const k = makeSlime(9);
    // a plain landing: dropped from the air
    k.phase = 'air';
    k.y = 0.4;
    k.vy = 0;
    k.bounce = false;
    const s: number[] = [];
    let landed = false;
    for (let i = 0; i < 60 * 1.2; i++) {
      stepSlime(k, 1 / 60);
      if ((k.phase as string) === 'land') landed = true;
      if (landed) s.push(k.s);
    }
    let flips = 0;
    for (let i = 1; i < s.length; i++) if (Math.sign(s[i]) !== Math.sign(s[i - 1]) && Math.abs(s[i] - s[i - 1]) > 0.004) flips++;
    expect(flips).toBeGreaterThanOrEqual(3);
    expect(flips).toBeLessThanOrEqual(9);
    expect(Math.abs(s[s.length - 1])).toBeLessThan(0.08);
  });

  it('keeps the volume: wide when low, thin when tall', () => {
    expect(widthFor(0.7)).toBeGreaterThan(1.15);
    expect(widthFor(1.3)).toBeLessThan(0.9);
    expect(widthFor(1)).toBe(1);
  });

  it('two kororins never move together (seeded)', () => {
    const a = run(1, 6);
    const b = run(2, 6);
    expect(Math.abs(a.landedAt - b.landedAt)).toBeGreaterThan(0.01);
  });

  it('a poke presses it and makes it jump; a drag stretches toward the finger and snaps back', () => {
    const k = makeSlime(4);
    stepSlime(k, 0.05);
    poke(k, 0.6, 0.9);
    let low = 0;
    let air = false;
    for (let i = 0; i < 60; i++) {
      stepSlime(k, 1 / 60);
      low = Math.min(low, k.s);
      air = air || k.phase === 'air';
    }
    expect(low).toBeLessThan(-0.1);
    expect(air).toBe(true);

    const d = makeSlime(6);
    hold(d, [0.6, 0.5]);
    for (let i = 0; i < 40; i++) stepSlime(d, 1 / 60);
    expect(d.l).toBeGreaterThan(0.2);
    expect(d.s).toBeGreaterThan(0.15);
    hold(d, null);
    let back = 1;
    for (let i = 0; i < 30; i++) {
      stepSlime(d, 1 / 60);
      back = Math.min(back, d.l);
    }
    expect(back).toBeLessThan(0); // it overshoots past the middle
  });

  it('the top (hood, ears) follows late: it differs from the body right after a landing', () => {
    const k = makeSlime(9);
    k.phase = 'air';
    k.y = 0.4;
    k.bounce = false;
    let gap = 0;
    for (let i = 0; i < 80; i++) {
      stepSlime(k, 1 / 60);
      gap = Math.max(gap, Math.abs(k.ts - k.s));
    }
    expect(gap).toBeGreaterThan(0.05);
  });

  it('the grid at rest is the plain picture; squashed it stays on the ground and gets wider at the bottom', () => {
    const out = new Float32Array(GRID_VERTS * 2);
    slimeMesh(STILL, 100, 120, out);
    expect(out[0]).toBeCloseTo(-50);
    expect(out[1]).toBeCloseTo(0);
    expect(out[(GRID_VERTS - 1) * 2]).toBeCloseTo(50);
    expect(out[(GRID_VERTS - 1) * 2 + 1]).toBeCloseTo(120);
    slimeMesh({ ...STILL, s: -0.3, ts: -0.3 }, 100, 120, out);
    const bottomW = out[GRID_X * 2] - out[0];
    const topRow = GRID_Y * (GRID_X + 1) * 2;
    const topW = out[topRow + GRID_X * 2] - out[topRow];
    expect(out[1]).toBeCloseTo(0);
    expect(bottomW).toBeGreaterThan(topW);
    expect(out[topRow + 1]).toBeCloseTo(120 * 0.7);
  });

  it('the old hop is the 2.6 s loop it replaces', () => {
    expect(oldHop(0, 0).sy).toBeCloseTo(0.86);
    expect(oldHop(2.6 * 0.84, 0).y).toBeCloseTo(0.3);
    expect(poseOf(makeSlime(1)).y).toBe(0);
  });
});
