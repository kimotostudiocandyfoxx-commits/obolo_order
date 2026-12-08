import { describe, expect, it } from 'vitest';
import { JUPITER_BEATS, REVEAL_BARS, approach, barSeconds, catchRadius, caught, netOffset, flyerAt, flyerGone, nextBar, pickWave, reach, rng, showBudget, wave, waveAt } from './show';

const mode = JUPITER_BEATS[0].mode;
const bar = barSeconds(mode.beat);

describe('Jupiter ショータイム (client 2026-12-07): the timing', () => {
  it('a wave arrives on the bar line after the reveal ended, never sooner than a breath', () => {
    expect(nextBar(0, 0, bar)).toBe(0);
    expect(nextBar(0.01, 0, bar)).toBeCloseTo(bar);
    const ended = 3 * bar + 0.1;
    const at = waveAt(ended, 0, mode);
    expect(at).toBeGreaterThanOrEqual(ended + 0.6 - 1e-9);
    expect(Math.abs(((at / bar) % 1) - 0) < 1e-6 || Math.abs(((at / bar) % 1) - 1) < 1e-6).toBe(true);
  });
  it('a reveal lasts whole bars', () => {
    expect(REVEAL_BARS).toBeGreaterThanOrEqual(1);
  });
  it('every beat has a tempo and a placeholder groove', () => {
    for (const b of JUPITER_BEATS) {
      expect(b.mode.beat.bpm).toBeGreaterThan(60);
      // client 2026-12-07: placeholder tracks (ACE-Step) in a pool, the first one as the default
      expect(b.mode.beat.src).toMatch(/^\/planets\/beats\/(ace|ride)\/.+\.mp3$/);
      expect(b.mode.beats?.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('Jupiter ショータイム: the waves', () => {
  it('offers the least-offered artworks first, never more than three', () => {
    const offered = new Map([[0, 2], [1, 0], [2, 1], [3, 0], [4, 0]]);
    const w = pickWave([0, 1, 2, 3, 4], offered, rng(3));
    expect(w.length).toBe(3);
    expect(w).not.toContain(0);
  });
  it('a wave with fewer artworks left is smaller', () => {
    expect(pickWave([7], new Map(), rng(1))).toEqual([7]);
    expect(pickWave([], new Map(), rng(1))).toEqual([]);
  });
  it("a wave's butterflies keep apart and stay on screen while catchable", () => {
    for (const m of ['sky', 'tree'] as const) {
      const fs = wave([1, 2, 3], m, 10, rng(9));
      for (let i = 0; i < fs.length; i++)
        for (let j = i + 1; j < fs.length; j++) expect(Math.hypot(fs[i].hx - fs[j].hx, fs[i].hy - fs[j].hy)).toBeGreaterThan(0.12);
      for (const f of fs)
        for (let t = 10 + 1.5; t < 10 + 6; t += 0.25) {
          const p = flyerAt(f, t, m, 0.5, 8);
          expect(p.x).toBeGreaterThan(0);
          expect(p.x).toBeLessThan(1);
          expect(p.y).toBeGreaterThan(0.05);
          expect(p.y).toBeLessThan(0.95);
        }
    }
  });
  it('a butterfly glides in from the right (A) / the top (B) and is gone after its life', () => {
    const [a] = wave([1], 'sky', 0, rng(2));
    expect(flyerAt(a, 0, 'sky', 0.5, 8).x).toBeGreaterThan(1);
    const [b] = wave([1], 'tree', 0, rng(2));
    expect(flyerAt(b, 0, 'tree', 0.5, 8).y).toBeLessThan(0);
    expect(flyerGone(a, 3, 0.5, 8)).toBe(false);
    expect(flyerGone(a, 20, 0.5, 8)).toBe(true);
  });
});

describe('Jupiter ショータイム: flying', () => {
  it('the net catches within a generous radius', () => {
    const r = catchRadius(390, 844);
    expect(r).toBeGreaterThanOrEqual(34);
    expect(caught(100, 100, 100 + r * 0.9, 100, r)).toBe(true);
    expect(caught(100, 100, 100 + r * 1.1, 100, r)).toBe(false);
  });
  it('the reach keeps the plane off the header (A) and in the lower half (B)', () => {
    expect(reach('sky').y0).toBeGreaterThan(0.1);
    expect(reach('tree').y0).toBeGreaterThanOrEqual(0.4);
    // the net (bigger plane, client 2026-12-07) still reaches every wave spot in both modes
    for (const m of ['sky', 'tree'] as const) {
      const r = reach(m);
      const n = netOffset(m, false);
      for (const f of wave([0, 1, 2], m, 0, rng(3))) {
        expect(f.hy).toBeGreaterThanOrEqual(r.y0 + n.dy - 0.08);
        expect(f.hy).toBeLessThanOrEqual(r.y1 + n.dy + 0.08);
        expect(f.hx).toBeGreaterThanOrEqual(r.x0 + n.dx - 0.08);
        expect(f.hx).toBeLessThanOrEqual(r.x1 + n.dx + 0.08);
      }
    }
  });
  it('approach is smooth and never overshoots', () => {
    let v = 0;
    for (let k = 0; k < 60; k++) {
      const n = approach(v, 1, 1 / 60, 0.12);
      expect(n).toBeGreaterThanOrEqual(v);
      expect(n).toBeLessThanOrEqual(1);
      v = n;
    }
    expect(v).toBeGreaterThan(0.99);
  });
  it('the canvas budget stays near 2.4 MP on an iPad', () => {
    const k = showBudget(1024, 1366, 2);
    expect(1024 * 1366 * k * k).toBeLessThanOrEqual(2.45e6);
    expect(showBudget(390, 844, 3)).toBe(2);
  });
});
