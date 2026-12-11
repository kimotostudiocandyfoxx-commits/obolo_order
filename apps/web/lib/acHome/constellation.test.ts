import { describe, expect, it } from 'vitest';
import { outlineStars } from './constellation';

describe('outlineStars', () => {
  it('traces a solid shape: the head, down the left, up the right', () => {
    const w = 20;
    const h = 40;
    const a = new Uint8Array(w * h);
    // a figure: a head (rows 2-9, cols 8-11), a body (rows 10-39, cols 4-15)
    for (let y = 2; y < h; y++) for (let x = y < 10 ? 8 : 4; x <= (y < 10 ? 11 : 15); x++) a[y * w + x] = 255;
    const p = outlineStars(a, w, h, 6);
    expect(p[0]).toEqual([8 / w, 2 / h]);
    const xs = p.slice(1).map(([x]) => x);
    expect(Math.min(...xs)).toBeCloseTo(4 / w);
    expect(Math.max(...xs)).toBeCloseTo(15 / w);
    expect(p.length).toBe(1 + 6 + 6);
  });
  it('nothing solid: no stars', () => {
    expect(outlineStars(new Uint8Array(100), 10, 10)).toEqual([]);
  });
});
