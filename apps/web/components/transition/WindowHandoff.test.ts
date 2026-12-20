import { describe, expect, it } from 'vitest';
import { exitFxOf } from './exitFx';
import { edgeStrokes } from './WindowHandoff';

describe('window exit hand-off', () => {
  it('defaults to the new exit; ?exitfx=old keeps the old one', () => {
    expect(exitFxOf('')).toBe('new');
    expect(exitFxOf('?exitfx=new')).toBe('new');
    expect(exitFxOf('?exitfx=old')).toBe('old');
  });
  it('lays its paper strokes along the edges only (the middle stays clear)', () => {
    for (const [W, H] of [[390, 844], [820, 1180]]) {
      const st = edgeStrokes(W, H, ['#c98a4e', '#fff1d0', '#d9a94b'], 3);
      expect(st.length).toBeGreaterThanOrEqual(120);
      expect(st.length).toBeLessThanOrEqual(220);
      const B = Math.min(W, H) * 0.17;
      for (const s of st) {
        // every stroke starts in the band round the frame
        const [x, y] = s.pts[0];
        expect(s.d).toBeLessThanOrEqual(B);
        const edge = Math.min(x, y, W - x, H - y);
        expect(edge).toBeLessThan(B + Math.min(W, H) * 0.2);
      }
      // nothing in the middle third
      const mid = st.filter((s) => s.pts.some(([x, y]) => x > W / 3 && x < (2 * W) / 3 && y > H / 3 && y < (2 * H) / 3));
      expect(mid.length).toBe(0);
      // lifted from the inside out
      const order = [...st].sort((a, b) => a.out - b.out);
      expect(order[0].d).toBeGreaterThan(order[order.length - 1].d);
    }
  });
});
