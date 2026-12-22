import { describe, expect, it } from 'vitest';
import { ARRIVE_KEY, ARRIVE_MAX_AGE_MS, COVER_S, DEFAULT_PALETTE, UNCOVER_S, arrivalSet, arrivalTake, coverProgress, coverageAt, dabsDrawn, dabsErased, underCover, underReveal } from './brushCover';

describe('the cover is fed by progress, SceneWipe style', () => {
  it('no dab at k = 0, all of them a little before k = 1, never fewer as k grows', () => {
    expect(dabsDrawn(0, 700)).toBe(0); expect(dabsDrawn(1, 700)).toBe(700); expect(dabsDrawn(0.93, 700)).toBe(700);
    let p = 0; for (let k = 0; k <= 1.0001; k += 0.01) { const d = dabsDrawn(k, 700); expect(d).toBeGreaterThanOrEqual(p); p = d; }
  });
  it('the underpaint comes in from 35 % and is full at the end; peeling it goes first (done at 40 % of the uncover) and never exceeds where it began', () => {
    expect(underCover(0.3)).toBe(0); expect(underCover(1)).toBe(1); expect(underReveal(0)).toBe(1); expect(underReveal(0.4)).toBe(0); expect(underReveal(0, 0.5)).toBe(0.5);
    expect(dabsErased(0, 700)).toBe(0); expect(dabsErased(1, 700)).toBe(700);
  });
});
describe('coverage of the screen over time', () => {
  it('0 at the start, 1 at the end, never decreasing, and about half in the middle', () => {
    expect(coverageAt(0)).toBe(0); expect(coverageAt(1)).toBeCloseTo(1, 3);
    let prev = 0; for (let k = 0; k <= 1.0001; k += 0.02) { const c = coverageAt(k); expect(c).toBeGreaterThanOrEqual(prev - 1e-9); prev = c; }
    expect(coverageAt(0.5)).toBeGreaterThan(0.3); expect(coverageAt(0.5)).toBeLessThan(0.75);
  });
  it('the time ease reaches 0 and 1 and is steady (no flash): each step of 0.1 s moves by less than 12 %', () => {
    expect(coverProgress(0)).toBe(0); expect(coverProgress(COVER_S)).toBeCloseTo(1); let p = 0;
    for (let t = 0.1; t <= COVER_S + 1e-9; t += 0.1) { const c = coverProgress(t); expect(c - p).toBeLessThan(0.12); expect(c).toBeGreaterThanOrEqual(p); p = c; }
    expect(COVER_S).toBeGreaterThanOrEqual(2.5); expect(COVER_S).toBeLessThanOrEqual(3.5); expect(UNCOVER_S).toBeGreaterThanOrEqual(1.5); expect(UNCOVER_S).toBeLessThanOrEqual(2);
  });
});
describe('the hand-over flag to the arrival page', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }; };
  it('is read once, for its own planet, and cleared', () => {
    const st = mem(); arrivalSet(st, 'jupiter', DEFAULT_PALETTE, 1000);
    expect(arrivalTake(st, 'mercury', 2000)).toBeNull(); expect(st.m.has(ARRIVE_KEY)).toBe(true); // somebody else's page does not eat it
    expect(arrivalTake(st, 'jupiter', 2000)?.palette.length).toBe(DEFAULT_PALETTE.length); expect(st.m.has(ARRIVE_KEY)).toBe(false); expect(arrivalTake(st, 'jupiter', 2000)).toBeNull();
  });
  it('a stale or broken flag is ignored and removed', () => {
    const st = mem(); arrivalSet(st, 'jupiter', DEFAULT_PALETTE, 0); expect(arrivalTake(st, 'jupiter', ARRIVE_MAX_AGE_MS + 5)).toBeNull(); expect(st.m.has(ARRIVE_KEY)).toBe(false);
    st.setItem(ARRIVE_KEY, '{nope'); expect(arrivalTake(st, 'jupiter')).toBeNull();
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} }; expect(arrivalSet(bad, 'jupiter', DEFAULT_PALETTE)).toBe(false); expect(arrivalTake(bad, 'jupiter')).toBeNull();
  });
});
