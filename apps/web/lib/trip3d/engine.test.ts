import { describe, expect, it } from 'vitest';
import { BL_ABSORB, BL_BACK, BL_OUT, capture, nearestTarget, rateWork, removeWork, startTrip, tripSummary, step, type TripState } from './engine';
import { isTap, steerFromFinger, stickVector, landscapeSide } from './controls';
import { JUPITER } from './skins';

const M = JUPITER.motion;
const run = (st: TripState, sec: number, inp = { hold: true, dx: 0, dy: 0 }) => {
  for (let t = 0; t < sec; t += 1 / 60) step(st, inp, 1 / 60, M);
  return st;
};

describe('trip engine', () => {
  it('moves forward only while held, and eases to a stop on release', () => {
    const st = startTrip(M, 6);
    run(st, 0.5, { hold: false, dx: 0, dy: 0 });
    expect(st.s).toBe(0);
    run(st, 2);
    expect(st.s).toBeGreaterThan(4);
    expect(st.speed).toBeLessThanOrEqual(M.speed + 1e-9);
    const s0 = st.s;
    run(st, 3, { hold: false, dx: 0, dy: 0 });
    expect(st.speed).toBe(0);
    expect(st.s - s0).toBeLessThan(M.speed * 0.8);
  });
  it('steers toward the finger and stays inside the band', () => {
    const st = startTrip(M, 6);
    run(st, 4, { hold: true, dx: 1, dy: 1 });
    expect(st.x).toBeCloseTo(M.xRange, 5);
    expect(st.y).toBeCloseTo(M.yRange[1], 5);
    run(st, 4, { hold: true, dx: -1, dy: -1 });
    expect(st.x).toBeCloseTo(-M.xRange, 5);
    expect(st.y).toBeCloseTo(M.yRange[0], 5);
  });
  it('lays items ahead inside the band, seeded', () => {
    const a = startTrip(M, 6, 3).items;
    const b = startTrip(M, 6, 3).items;
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(20);
    for (const it of a) {
      expect(Math.abs(it.x)).toBeLessThanOrEqual(M.xRange);
      expect(it.y).toBeGreaterThanOrEqual(M.yRange[0]);
      expect(it.y).toBeLessThanOrEqual(M.yRange[1]);
      expect(it.z).toBeLessThan(0);
    }
  });
  it('collects with Bluena: out → absorb (item taken) → back, one at a time', () => {
    const st = startTrip(M, 6);
    const first = st.items[0];
    expect(capture(st, first.id, M)).toBe(true);
    expect(capture(st, st.items[1].id, M)).toBe(false); // Bluena is busy
    for (let t = 0; t < BL_OUT + 0.02; t += 1 / 60) step(st, { hold: false, dx: 0, dy: 0 }, 1 / 60, M);
    expect(first.taken).toBe(true);
    expect(st.collected).toEqual([]);
    for (let t = 0; t < BL_ABSORB + BL_BACK + 0.05; t += 1 / 60) step(st, { hold: false, dx: 0, dy: 0 }, 1 / 60, M);
    expect(st.collected.map((c) => c.work)).toEqual([first.work]);
    expect(st.collected[0]).toMatchObject({ stars: 0, removed: false });
    expect(st.bl.phase).toBe('idle');
    expect(capture(st, first.id, M)).toBe(false); // already taken
  });
  it('cannot collect what is out of reach or behind', () => {
    const st = startTrip(M, 6);
    const far = st.items.find((i) => -i.z > M.captureRange + 1)!;
    expect(capture(st, far.id, M)).toBe(false);
  });
  it('the collect button picks the nearest reachable item', () => {
    const st = startTrip(M, 6);
    const t = nearestTarget(st, M);
    expect(t?.id).toBe(st.items[0].id);
  });
  it('ends at the trip length', () => {
    const st = startTrip(M, 6);
    run(st, M.length / M.speed + 5);
    expect(st.ended).toBe(true);
    expect(st.s).toBe(M.length);
  });
  it('collected works can be rated and deleted later, and the summary counts the rest', () => {
    const st = startTrip(M, 4, 1);
    st.collected.push({ work: 1, itemId: 5, at: 1, stars: 0, removed: false }, { work: 2, itemId: 6, at: 2, stars: 0, removed: false });
    st.collected = rateWork(st.collected, 5, 3);
    expect(st.collected[0].stars).toBe(3);
    st.collected = removeWork(st.collected, 6);
    expect(tripSummary(st)).toMatchObject({ count: 1, works: [1] });
  });
});

describe('trip controls', () => {
  it('tells a tap from a hold', () => {
    expect(isTap(120, 4)).toBe(true);
    expect(isTap(400, 2)).toBe(false);
    expect(isTap(100, 30)).toBe(false);
  });
  it('steers toward the finger with a dead zone, capped at 1', () => {
    expect(steerFromFinger(100, 100, 100, 100, 200)).toEqual({ dx: 0, dy: 0 });
    const r = steerFromFinger(600, 100, 100, 100, 200);
    expect(r.dx).toBeCloseTo(1, 5);
    expect(r.dy).toBeCloseTo(0, 5);
    const up = steerFromFinger(100, 0, 100, 100, 200);
    expect(up.dy).toBeGreaterThan(0);
  });
  it('stick clamps to its radius', () => {
    const v = stickVector(100, 100, 300, 100, 50);
    expect(v.dx).toBeCloseTo(1, 5);
    expect(v.knobX).toBeCloseTo(150, 5);
    expect(landscapeSide(10, 800)).toBe('stick');
    expect(landscapeSide(700, 800)).toBe('button');
  });
});
