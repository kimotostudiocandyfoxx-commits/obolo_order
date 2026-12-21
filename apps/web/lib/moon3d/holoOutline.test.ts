import { describe, expect, it } from 'vitest';
import { OUTLINE, boundaryPoints, discOffsets, groundMark, strokeDabs } from './holoOutline';

const W = 60, H = 80;
const disc = () => { const a = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x - 30, y - 40) < 20) a[y * W + x] = 255; return a; };

describe('holo outline generator', () => {
  it('finds only boundary pixels, inside the bounds', () => {
    const pts = boundaryPoints(disc(), W, H, 1);
    expect(pts.length).toBeGreaterThan(40);
    for (const p of pts) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThan(W); expect(Math.abs(Math.hypot(p.x - 30, p.y - 40) - 20)).toBeLessThan(2); }
  });
  it('is deterministic for a seed and differs between seeds', () => {
    const pts = boundaryPoints(disc(), W, H);
    expect(strokeDabs(pts, 4)).toEqual(strokeDabs(pts, 4));
    expect(strokeDabs(pts, 4)).not.toEqual(strokeDabs(pts, 5));
  });
  it('dab radii stay in range, vary (thick-thin) and some dry gaps drop dabs', () => {
    const pts = boundaryPoints(disc(), W, H, 1);
    const d = strokeDabs(pts, 7);
    const rs = d.map((x) => x.r);
    expect(Math.min(...rs)).toBeGreaterThanOrEqual(OUTLINE.minR * 0.8);
    expect(Math.max(...rs)).toBeLessThanOrEqual(OUTLINE.maxR * 1.2);
    expect(Math.max(...rs) - Math.min(...rs)).toBeGreaterThan(0.8);
    expect(d.length).toBeLessThan(pts.length);
    for (const q of d) { expect(q.x).toBeGreaterThan(-2); expect(q.x).toBeLessThan(W + 2); }
  });
  it('disc offsets lie on the circle; the ground mark is flat and seeded', () => {
    for (const o of discOffsets(6)) expect(Math.hypot(o.x, o.y)).toBeCloseTo(6, 5);
    const g = groundMark(128, 340, 70, 3);
    expect(g).toEqual(groundMark(128, 340, 70, 3));
    for (const s of g) { expect(s.x1 - s.x0).toBeGreaterThan(80); expect(Math.abs(s.y - 340)).toBeLessThan(6); }
  });
});
