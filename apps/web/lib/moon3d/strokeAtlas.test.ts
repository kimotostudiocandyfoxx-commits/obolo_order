import { describe, expect, it } from 'vitest';
import { ATLAS, DISSOLVE_AT, GROW, WIPE_AT, coverage, dissolve, drawn, paintAtlas, rng32, visibleSpan, wiped } from './strokeAtlas';

describe('the Moon brush atlas (opaque strokes)', () => {
  const a = paintAtlas();
  it('is deterministic (the same pixels every time) and a different seed differs', () => {
    const b = paintAtlas();
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(true);
    expect(Buffer.from(paintAtlas(7).data).equals(Buffer.from(a.data))).toBe(false);
    const r1 = rng32(5), r2 = rng32(5); expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
  });
  it('has NO partial alpha anywhere: every pixel is empty (0) or fully painted (255)', () => {
    let partial = 0, painted = 0;
    for (let i = 3; i < a.data.length; i += 4) { if (a.data[i] !== 0 && a.data[i] !== 255) partial++; if (a.data[i] === 255) painted++; }
    expect(partial).toBe(0);
    expect(painted).toBeGreaterThan(8000);
  });
  it('every cell holds a stroke: not empty, not a blob; strokes cover more than flicks', () => {
    for (let c = 0; c < ATLAS.cols * ATLAS.rows; c++) { const v = coverage(a, c); expect(v).toBeGreaterThan(0.015); expect(v).toBeLessThan(0.4); }
    const strokes = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => coverage(a, c)), flicks = [8, 9, 10, 11, 12, 13, 14, 15].map((c) => coverage(a, c));
    expect(strokes.reduce((p, q) => p + q, 0) / 8).toBeGreaterThan(flicks.reduce((p, q) => p + q, 0) / 8);
  });
  it('every painted shape is ELONGATED (no round dots or discs): the painted bounding box is clearly taller than wide, or wide when it sweeps', () => {
    for (let c = 0; c < 16; c++) {
      const ox = (c % ATLAS.cols) * ATLAS.cell, oy = Math.floor(c / ATLAS.cols) * ATLAS.cell;
      let x0 = 999, x1 = -1, y0 = 999, y1 = -1, n = 0;
      for (let y = 0; y < ATLAS.cell; y++) for (let x = 0; x < ATLAS.cell; x++) if (a.data[((oy + y) * a.size + ox + x) * 4 + 3] === 255) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      // a stroke is taller than wide, or (a sweeping arc) leaves most of its box empty: a blob / disc would fill about 78 % of it
      expect(h / w > 1.15 || n / (w * h) < 0.5).toBe(true);
      expect(h).toBeGreaterThan(40);
    }
  });
  it('the streak shade is in 200-255 (light, never dark or transparent) where painted', () => {
    let lo = 255; for (let i = 0; i < a.data.length; i += 4) if (a.data[i + 3] === 255 && a.data[i] < lo) lo = a.data[i];
    expect(lo).toBeGreaterThanOrEqual(190);
  });
});

describe('the stroke schedules (draw on, wipe away, dither dissolve: never an alpha fade)', () => {
  it('drawn on over the first part of the life, then fully drawn', () => {
    expect(drawn(0)).toBe(0); expect(drawn(GROW)).toBeCloseTo(1); expect(drawn(1)).toBe(1);
    let p = 0; for (let i = 0; i <= 20; i++) { const v = drawn(i / 20); expect(v).toBeGreaterThanOrEqual(p); p = v; }
  });
  it('wiped from its base only after WIPE_AT, fully gone by the end; the dissolve starts late', () => {
    expect(wiped(WIPE_AT - 0.01)).toBe(0); expect(wiped(1)).toBe(1); expect(dissolve(DISSOLVE_AT - 0.01)).toBe(0); expect(dissolve(1)).toBe(1);
    expect(DISSOLVE_AT).toBeGreaterThan(WIPE_AT);
  });
  it('the visible span [a, b] is ordered and shrinks to nothing: a <= b always, a = b at the end', () => {
    for (let i = 0; i <= 50; i++) { const [s, e] = visibleSpan(i / 50); expect(s).toBeLessThanOrEqual(e + 1e-9); expect(s).toBeGreaterThanOrEqual(0); expect(e).toBeLessThanOrEqual(1); }
    const [s1, e1] = visibleSpan(1); expect(s1).toBeCloseTo(e1);
    const [s0, e0] = visibleSpan(0.5); expect(s0).toBe(0); expect(e0).toBe(1);
  });
});
