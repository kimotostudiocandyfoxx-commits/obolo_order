import { describe, expect, it } from 'vitest';
import { ARRIVE_KEY, ARRIVE_MAX_AGE_MS, COVER_S, DEFAULT_PALETTE, LAYER_START, STROKE_GROW, UNCOVER_S, arrivalSet, arrivalTake, coverProgress, coverageAt, hexToRgb, layerK, paletteFromPixels, strokeReveal, strokeStart, underAlpha } from './brushCover';

describe('stroke timing', () => {
  it('every stroke starts inside [0, 1 - grow], so it is fully painted by k = 1, and none is painted at k = 0', () => {
    for (let h = 0; h <= 1; h += 0.1) for (let s = 0; s <= 1; s += 0.1) { const t0 = strokeStart(h, s); expect(t0).toBeGreaterThanOrEqual(0); expect(t0).toBeLessThanOrEqual(1 - STROKE_GROW + 1e-9); expect(strokeReveal(h, s, 0)).toBe(0); expect(strokeReveal(h, s, 1)).toBeCloseTo(1); }
  });
  it('a stroke is painted gradually and only ever more', () => { let p = 0; for (let k = 0; k <= 1; k += 0.02) { const r = strokeReveal(0.4, 0.5, k); expect(r).toBeGreaterThanOrEqual(p - 1e-9); p = r; } });
  it('the three layers all reach 1 at the end and the big strokes lead', () => {
    for (const l of [0, 1, 2] as const) { expect(layerK(l, 1)).toBe(1); expect(layerK(l, 0)).toBe(0); }
    expect(layerK(0, 0.2)).toBeGreaterThan(layerK(1, 0.2)); expect(layerK(1, 0.3)).toBeGreaterThan(layerK(2, 0.3)); expect(LAYER_START[0]).toBe(0);
  });
});
describe('coverage of the screen over time', () => {
  it('0 at the start, 1 at the end, never decreasing, the first strokes show early, and it is about half somewhere in the middle', () => {
    expect(coverageAt(0)).toBe(0); expect(coverageAt(1)).toBeCloseTo(1, 3);
    let prev = 0; for (let k = 0; k <= 1.0001; k += 0.02) { const c = coverageAt(k); expect(c).toBeGreaterThanOrEqual(prev - 1e-9); prev = c; }
    expect(coverageAt(0.2)).toBeGreaterThan(0.01); expect(coverageAt(0.5)).toBeGreaterThan(0.25); expect(coverageAt(0.5)).toBeLessThan(0.75); expect(coverageAt(0.9)).toBeGreaterThan(0.85);
  });
  it('the underpainting is only the last resort (it comes in after 78 %)', () => { expect(underAlpha(0.7)).toBe(0); expect(underAlpha(1)).toBe(1); });
  it('the time ease reaches 0 and 1 and is steady (no flash): each step of 0.1 s moves by less than 12 %', () => {
    expect(coverProgress(0)).toBe(0); expect(coverProgress(COVER_S)).toBeCloseTo(1); let p = 0;
    for (let t = 0.1; t <= COVER_S + 1e-9; t += 0.1) { const c = coverProgress(t); expect(c - p).toBeLessThan(0.12); expect(c).toBeGreaterThanOrEqual(p); p = c; }
    expect(COVER_S).toBeGreaterThanOrEqual(2.5); expect(COVER_S).toBeLessThanOrEqual(3.5); expect(UNCOVER_S).toBeGreaterThanOrEqual(1.5); expect(UNCOVER_S).toBeLessThanOrEqual(2);
  });
});
describe('palette', () => {
  it('takes 5 colours from the disc picture (pale to deep) and appends navy, indigo and cream', () => {
    const w = 32, px = new Uint8ClampedArray(w * w * 4);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, band = Math.floor(y / 8); const c = [[240, 220, 170], [200, 130, 80], [130, 160, 90], [60, 70, 140]][band]; px.set([c[0], c[1], c[2], 255], i); }
    const p = paletteFromPixels(px, w, w); expect(p.length).toBe(8); for (const c of p) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    const lum = (h: string) => { const [r, g, b] = hexToRgb(h); return 0.3 * r + 0.59 * g + 0.11 * b; };
    for (let i = 1; i < 5; i++) expect(lum(p[i])).toBeGreaterThanOrEqual(lum(p[i - 1]) - 1e-9);
    expect(p.slice(5)).toEqual(DEFAULT_PALETTE.slice(5));
  });
  it('an unreadable picture falls back to a usable palette', () => { expect(paletteFromPixels(new Uint8ClampedArray(0), 0, 0).length).toBe(8); });
});
describe('the hand-over flag to the arrival page', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }; };
  it('is read once, for its own planet, and cleared', () => {
    const st = mem(); arrivalSet(st, 'jupiter', DEFAULT_PALETTE, 1000);
    expect(arrivalTake(st, 'mercury', 2000)).toBeNull(); expect(st.m.has(ARRIVE_KEY)).toBe(true); // somebody else's page does not eat it
    expect(arrivalTake(st, 'jupiter', 2000)?.palette.length).toBe(8); expect(st.m.has(ARRIVE_KEY)).toBe(false); expect(arrivalTake(st, 'jupiter', 2000)).toBeNull();
  });
  it('a stale or broken flag is ignored and removed', () => {
    const st = mem(); arrivalSet(st, 'jupiter', DEFAULT_PALETTE, 0); expect(arrivalTake(st, 'jupiter', ARRIVE_MAX_AGE_MS + 5)).toBeNull(); expect(st.m.has(ARRIVE_KEY)).toBe(false);
    st.setItem(ARRIVE_KEY, '{nope'); expect(arrivalTake(st, 'jupiter')).toBeNull();
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} }; expect(arrivalSet(bad, 'jupiter', DEFAULT_PALETTE)).toBe(false); expect(arrivalTake(bad, 'jupiter')).toBeNull();
  });
});
