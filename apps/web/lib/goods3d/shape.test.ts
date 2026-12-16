import { describe, expect, it } from 'vitest';
import { areaOf, fitArt, maskOf, outlineOf, simplify } from './shape';

describe('3D goods: the art in a print area', () => {
  it('contain keeps the whole art inside the area', () => {
    const f = fitArt({ w: 2000, h: 1000 }, { w: 1, h: 1 }, 'contain');
    expect(f.w).toBeCloseTo(1);
    expect(f.h).toBeCloseTo(0.5);
    expect(f.uv).toEqual({ x: 0, y: 0, w: 1, h: 1 });
    const t = fitArt({ w: 600, h: 900 }, { w: 1, h: 1 }, 'contain');
    expect(t.h).toBeCloseTo(1);
    expect(t.w).toBeCloseTo(600 / 900);
  });
  it('cover fills the area and crops evenly from both ends', () => {
    const wide = fitArt({ w: 2000, h: 1000 }, { w: 1, h: 1 }, 'cover');
    expect(wide).toMatchObject({ w: 1, h: 1 });
    expect(wide.uv.w).toBeCloseTo(0.5);
    expect(wide.uv.x).toBeCloseTo(0.25);
    const tall = fitArt({ w: 500, h: 1000 }, { w: 2, h: 1 }, 'cover');
    expect(tall.uv.h).toBeCloseTo(0.25);
    expect(tall.uv.y).toBeCloseTo(0.375);
  });
});

describe('3D goods: the die-cut outline of a cut-out art', () => {
  const disc = (w: number, h: number, r: number) => {
    const a = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = (x - w / 2) ** 2 + (y - h / 2) ** 2 < r * r ? 255 : 0;
    return a;
  };
  it('grows the art by the margin and fills holes inside it', () => {
    const w = 40;
    const a = disc(w, w, 10);
    a[20 * w + 20] = 0; // a hole in the middle
    const m = maskOf(a, w, w, 3);
    expect(m[20 * w + 20]).toBe(1);
    expect(m[20 * w + 20 + 12]).toBe(1); // r 10 + margin 3 reaches x = 32
    expect(m[20 * w + 20 + 16]).toBe(0);
  });
  it('traces one closed outline round the largest blob, ignoring specks', () => {
    const w = 64;
    const a = disc(w, w, 20);
    a[2 * w + 2] = 255; // a speck in the corner
    const m = maskOf(a, w, w, 0);
    const p = outlineOf(m, w, w, 0.8);
    expect(p.length).toBeGreaterThan(12);
    expect(p.length).toBeLessThan(120);
    // the outline's area is about the disc's
    expect(Math.abs(areaOf(p))).toBeGreaterThan(Math.PI * 20 * 20 * 0.85);
    expect(Math.abs(areaOf(p))).toBeLessThan(Math.PI * 21 * 21 * 1.15);
    // every point sits near the disc's edge, none near the speck
    for (const [x, y] of p) {
      const r = Math.hypot(x - 32, y - 32);
      expect(r).toBeGreaterThan(17);
      expect(r).toBeLessThan(23);
    }
  });
  it('an empty mask gives no outline', () => {
    expect(outlineOf(new Uint8Array(16), 4, 4)).toEqual([]);
  });
  it('simplify keeps a square to its corners', () => {
    const sq: [number, number][] = [];
    for (let i = 0; i < 10; i++) sq.push([i, 0]);
    for (let i = 0; i < 10; i++) sq.push([10, i]);
    for (let i = 10; i > 0; i--) sq.push([i, 10]);
    for (let i = 10; i > 0; i--) sq.push([0, i]);
    const s = simplify(sq, 0.5);
    expect(s.length).toBe(4);
  });
});
