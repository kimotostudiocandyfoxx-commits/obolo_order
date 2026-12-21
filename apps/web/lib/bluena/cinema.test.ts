import { describe, expect, it } from 'vitest';
import { CINEMA, entranceDelay, entranceEndMs, entranceMs, liftStep, lightsWant, partK, rowK, scrimAlpha, stepLights } from './cinema';

describe('cinema entrance', () => {
  it('parts arrive in order: title, rows, strip; reduced = no delay and a short cross-fade', () => {
    expect(entranceDelay('title', false)).toBeLessThan(entranceDelay('rows', false));
    expect(entranceDelay('rows', false)).toBeLessThan(entranceDelay('strip', false));
    expect((['title', 'rows', 'strip'] as const).map((p) => entranceDelay(p, true))).toEqual([0, 0, 0]);
    expect(entranceMs(true)).toBeLessThan(entranceMs(false));
  });
  it('partK eases 0 -> 1 and clamps', () => {
    expect(partK(0, 300, 700)).toBe(0); expect(partK(300, 300, 700)).toBe(0); expect(partK(1000, 300, 700)).toBe(1); expect(partK(5000, 300, 700)).toBe(1);
    const mid = partK(650, 300, 700); expect(mid).toBeGreaterThan(0.4); expect(mid).toBeLessThan(0.6);
  });
  it('rows: the focused row first, the others a stagger later; reduced = all together', () => {
    const t = entranceDelay('rows', false) + 200;
    expect(rowK(t, 0, false)).toBeGreaterThan(rowK(t, 1, false)); expect(rowK(t, 1, false)).toBeGreaterThan(rowK(t, 2, false));
    expect(rowK(t, -1, false)).toBe(rowK(t, 1, false));
    expect(rowK(CINEMA.durMsReduced, 0, true)).toBe(1); expect(rowK(CINEMA.durMsReduced, 3, true)).toBe(1);
  });
  it('entranceEnd covers the last row and the strip', () => {
    expect(entranceEndMs(4, false)).toBeGreaterThanOrEqual(entranceDelay('rows', false) + 3 * CINEMA.rowStaggerMs + CINEMA.durMs);
    expect(entranceEndMs(1, false)).toBeGreaterThanOrEqual(entranceDelay('strip', false) + CINEMA.durMs);
    expect(entranceEndMs(4, true)).toBe(CINEMA.durMsReduced);
  });
});
describe('house lights', () => {
  it('want: down while lying / seated / leaving, up in the plaza', () => {
    expect(lightsWant('plaza', false, 0, 0, 0)).toBe(false);
    expect(lightsWant('seatedLoading', false, 0, 0, 0)).toBe(false); expect(lightsWant('seatedLoading', true, 0, 0.1, 0)).toBe(true);
    expect(lightsWant('seated', true, 1, 1, 1)).toBe(true);
    expect(lightsWant('leaving', true, 0.5, 1, 1)).toBe(true); expect(lightsWant('leaving', true, 0, 0, 0)).toBe(false);
  });
  it('the dim takes about 0.8 s (0.25 s reduced) and comes back at the same speed', () => {
    let k = 0, t = 0; while (k < 1 && t < 5) { k = stepLights(k, true, 1 / 60, false); t += 1 / 60; }
    expect(t).toBeGreaterThan(0.78); expect(t).toBeLessThan(0.85);
    let r = 0, rt = 0; while (r < 1 && rt < 5) { r = stepLights(r, true, 1 / 60, true); rt += 1 / 60; } expect(rt).toBeLessThan(0.3);
    let d = 1, dt = 0; while (d > 0 && dt < 5) { d = stepLights(d, false, 1 / 60, false); dt += 1 / 60; } expect(dt).toBeCloseTo(t, 1);
  });
  it('the scrim is dark but never black, and clears as the dome takes over', () => {
    expect(scrimAlpha(0, 0)).toBe(0); expect(scrimAlpha(1, 0)).toBeCloseTo(CINEMA.lightsMax); expect(CINEMA.lightsMax).toBeLessThan(1);
    expect(scrimAlpha(1, 0.5)).toBeLessThan(scrimAlpha(1, 0.2)); expect(scrimAlpha(1, 1)).toBe(0);
  });
});
describe('thumbnail lift', () => {
  it('eases toward the target, never overshoots, and lands exactly', () => {
    let k = 0; for (let i = 0; i < 6; i++) { const n = liftStep(k, 1, 1 / 60); expect(n).toBeGreaterThan(k); expect(n).toBeLessThanOrEqual(1); k = n; }
    for (let i = 0; i < 200; i++) k = liftStep(k, 1, 1 / 60); expect(k).toBe(1);
    for (let i = 0; i < 200; i++) k = liftStep(k, 0, 1 / 60); expect(k).toBe(0);
  });
});
