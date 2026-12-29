import { describe, expect, it } from 'vitest';
import { CADENCE_CAP, WALK_DEFAULT, WalkDriver, figureScaleOf, gaitScaleOf, naturalCadence, walkVariantOf, wrapPi } from './walkRig';
import { GATE_SPEED_K, HALL_SPEED_K } from './hall';

describe('walk variants', () => {
  it('?walk= picks A, B or C, C is the default', () => {
    expect(WALK_DEFAULT).toBe('C');
    expect(walkVariantOf('')).toBe('C');
    expect(walkVariantOf('?walk=c')).toBe('C');
    expect(walkVariantOf('?walk=zzz')).toBe('C');
    expect(walkVariantOf('?walk=B')).toBe('B');
    expect(walkVariantOf('?x=1&walk=b')).toBe('B');
    expect(walkVariantOf('?walk=a')).toBe('A');
  });
  it('A draws the figure K times larger, B keeps its size', () => {
    expect(figureScaleOf('A', HALL_SPEED_K)).toBe(1.8);
    expect(figureScaleOf('A', GATE_SPEED_K)).toBe(1.8); // capped: 2.36 would be a third of the screen high
    expect(figureScaleOf('B', GATE_SPEED_K)).toBe(1);
    expect(figureScaleOf('A', 0.5)).toBe(1);
    // C: a little smaller than A in the hall, capped at 1.5 at the gate, B's quick feet via the gait scale
    expect(figureScaleOf('C', HALL_SPEED_K)).toBeCloseTo(1.5, 3);
    expect(figureScaleOf('C', HALL_SPEED_K)).toBeLessThan(figureScaleOf('A', HALL_SPEED_K));
    expect(figureScaleOf('C', GATE_SPEED_K)).toBe(1.5); // the cap
    expect(figureScaleOf('C', 0.5)).toBe(1);
    expect(gaitScaleOf('C', HALL_SPEED_K)).toBeCloseTo(1.5, 3);
    expect(gaitScaleOf('A', HALL_SPEED_K)).toBe(1); expect(gaitScaleOf('B', HALL_SPEED_K)).toBe(1);
  });
  it('A puts the walking speed back to the Moon pace in figure heights, B keeps the fast one', () => {
    // the Moon plaza: 1.737 world units/s walking with a 1.257 unit hero = 1.38 figure heights/s (speed-compare.mjs: heroLengthsPerSec 1.382, run 2.125)
    const MOON_WALK_U = 1.737, figH = 1.257, moonH = MOON_WALK_U / figH;
    for (const K of [HALL_SPEED_K, GATE_SPEED_K]) {
      const worldSpeed = MOON_WALK_U * K; // the temple world speed (hall.ts: the Moon's on-screen speed)
      const dA = new WalkDriver().step(0.016, worldSpeed, 0, figH * figureScaleOf('A', K));
      const dB = new WalkDriver().step(0.016, worldSpeed, 0, figH * figureScaleOf('B', K));
      expect(dA.v).toBeCloseTo(moonH * K / figureScaleOf('A', K), 6); // 1.38 in the hall, 1.81 at the gate (the scale is capped)
      expect(dB.v).toBeCloseTo(moonH * K, 6);
      expect(dB.v).toBeGreaterThan(2.4);
    }
  });
});

describe('C: the same quick feet as B in a larger figure', () => {
  it('cadence and run mix follow the natural-size speed (v * scale); the stride in figure heights is 1 / scale of B\'s', async () => {
    const { gaitParams, runMixOf } = await import('@/lib/animal3d-rig/gait');
    const d = { L1: 0.3, L2: 0.3 } as never;
    const gs = figureScaleOf('C', HALL_SPEED_K);
    for (const vB of [2.58, 3.87]) {
      const gB = gaitParams(vB, runMixOf(vB), d), gC = gaitParams(vB / gs, runMixOf(vB / gs, gs), d, gs);
      expect(gC.f).toBeCloseTo(gB.f, 6); expect(runMixOf(vB / gs, gs)).toBeCloseTo(runMixOf(vB), 6);
      expect(gC.halfStride * gs).toBeCloseTo(gB.halfStride, 6);
    }
    expect(gaitParams(3.87 / gs, 1, d, gs).f).toBeGreaterThan(5); // 5.2 Hz running
    expect(gaitParams(1, 0, d).f).toBe(gaitParams(1, 0, d, 1).f); // gs = 1 is the old gait
  });
});

describe('the yaw rate', () => {
  it('wraps through pi and is signed (+ = left)', () => {
    expect(wrapPi(Math.PI * 3)).toBeCloseTo(Math.PI, 6);
    const d = new WalkDriver({ rate: 1000 });
    d.step(0.1, 0, Math.PI - 0.05, 1);
    const o = d.step(0.1, 0, -Math.PI + 0.05, 1); // +0.1 rad through the seam
    expect(o.omega).toBeGreaterThan(0.9); expect(o.omega).toBeLessThan(1.1);
    const o2 = new WalkDriver({ rate: 1000 }); o2.step(0.1, 0, 0.3, 1);
    expect(o2.step(0.1, 0, 0.1, 1).omega).toBeCloseTo(-2, 1);
  });
  it('is smoothed, clamped, zero at rest and after a reset', () => {
    const d = new WalkDriver();
    d.step(0.016, 0, 0, 1);
    const o = d.step(0.016, 0, 3, 1); // a one-frame jump of 3 rad: a bounded, smoothed rate
    expect(o.omega).toBeLessThan(7); expect(o.omega).toBeGreaterThan(0);
    for (let i = 0; i < 90; i++) d.step(0.016, 0, 3, 1);
    expect(d.step(0.016, 0, 3, 1).omega).toBe(0);
    d.reset(); expect(d.step(0.016, 0, 1, 1).omega).toBe(0);
  });
});

describe('cadence', () => {
  it('the natural cadence tops out at the cap, B at the temple speed is past the natural stride range', () => {
    expect(naturalCadence(1.74)).toBeCloseTo(0.95 + 0.7 * 1.74, 6);
    expect(naturalCadence(10)).toBe(CADENCE_CAP);
  });
});

describe('the hall with the booth on the dais swap (TEMPLE-START.md section 18)', () => {
  it('the hero can walk from the booth exit (on its deck) to the swap stand spot: the booth solids leave the way out free', async () => {
    const { HALL, isWalkable } = await import('./hall');
    const { SWAP_AT, SWAP_STAND } = await import('./swap');
    const { BOOTH_SOLIDS, BOOTH_EXIT } = await import('@/components/temple/fp/fittingRoom');
    // the booth is up: the dais' solid is gone, the booth's three round solids stand in its place
    const A = { ...HALL, solids: [...HALL.solids.filter((x) => !(x.x === SWAP_AT.x && x.z === SWAP_AT.z)), ...BOOTH_SOLIDS] };
    const R = 0.34, N = 0.05, x0 = -2.8, z0 = -12.5, nx = Math.round(5.6 / N), nz = Math.round(24 / N);
    const ok = (i: number, j: number) => isWalkable(A, x0 + i * N, z0 + j * N, R);
    const si = Math.round((BOOTH_EXIT.x - x0) / N), sj = Math.round((BOOTH_EXIT.z - z0) / N);
    expect(ok(si, sj)).toBe(true);
    const seen = new Set<number>([si * 10000 + sj]); const q: [number, number][] = [[si, sj]];
    while (q.length) {
      const [i, j] = q.pop()!;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a > nx || b > nz) continue; const k = a * 10000 + b; if (seen.has(k) || !ok(a, b)) continue; seen.add(k); q.push([a, b]); }
    }
    const ti = Math.round((SWAP_STAND.x - x0) / N), tj = Math.round((SWAP_STAND.z - z0) / N);
    expect(seen.has(ti * 10000 + tj)).toBe(true);
    // the exit is on the deck (inside the pit's circle) and the stand spot outside it
    const { CUT_R } = await import('./swap');
    expect(Math.hypot(BOOTH_EXIT.x - SWAP_AT.x, BOOTH_EXIT.z - SWAP_AT.z)).toBeLessThan(CUT_R);
    expect(Math.hypot(SWAP_STAND.x - SWAP_AT.x, SWAP_STAND.z - SWAP_AT.z)).toBeGreaterThan(CUT_R);
  });
  it('while a swap runs the whole pit is a solid: a walker is pushed out of the hole', async () => {
    const { HALL, settle } = await import('./hall');
    const { SWAP_AT, HOLE_SOLID_R } = await import('./swap');
    const A = { ...HALL, solids: [...HALL.solids.filter((x) => !(x.x === SWAP_AT.x && x.z === SWAP_AT.z)), { x: SWAP_AT.x, z: SWAP_AT.z, r: HOLE_SOLID_R }] };
    const p = settle(A, SWAP_AT.x, SWAP_AT.z + 1.0, 0.32);
    expect(Math.hypot(p.x - SWAP_AT.x, p.z - SWAP_AT.z)).toBeGreaterThanOrEqual(HOLE_SOLID_R + 0.32 - 0.02);
  });
});
