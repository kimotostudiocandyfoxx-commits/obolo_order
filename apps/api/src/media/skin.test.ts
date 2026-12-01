import { describe, expect, it } from 'vitest';
import { fromLab8, smoothSkin, toLab8, type Face } from './skin';

// client 2026-12-01: the local skin filter (flash-sheets.py skin_filter in the API). The face detector is a model
// (YuNet, fetched at run time); here the face is given, and the filter's own steps are checked on a synthetic face.
describe('the local skin filter', () => {
  it('OpenCV’s 8-bit Lab, there and back', () => {
    const o = new Float32Array(3);
    for (const c of [
      [250, 220, 200],
      [30, 40, 50],
      [200, 120, 110],
      [0, 0, 0],
      [255, 255, 255],
    ]) {
      toLab8(c[0], c[1], c[2], o, 0);
      const back = fromLab8(o[0], o[1], o[2]);
      for (let k = 0; k < 3; k++) expect(Math.abs(back[k] - c[k])).toBeLessThanOrEqual(1);
    }
    toLab8(255, 255, 255, o, 0);
    expect(o[0]).toBeCloseTo(255, 0);
    expect(o[1]).toBeCloseTo(128, 0);
  });

  /** a 200×240 figure: a skin-coloured face with grain (the photographic pores), two dark eyes, a dark mouth line */
  const face = () => {
    const W = 200;
    const H = 240;
    const px = new Uint8Array(W * H * 4);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const inFace = ((x - 100) / 70) ** 2 + ((y - 110) / 90) ** 2 <= 1;
        const eye = ((x - 75) / 9) ** 2 + ((y - 95) / 6) ** 2 <= 1 || ((x - 125) / 9) ** 2 + ((y - 95) / 6) ** 2 <= 1;
        const mouth = Math.abs(y - 150) <= 1 && x > 85 && x < 115;
        const g = rnd() * 14;
        const c = eye || mouth ? [40, 25, 25] : inFace ? [236 + g, 196 + g, 172 + g] : [60, 80, 160];
        px.set([...c.map((v) => Math.max(0, Math.min(255, Math.round(v)))), 255], i);
      }
    const f: Face = { x: 30, y: 30, w: 140, h: 160, score: 0.9, lm: [[75, 95], [125, 95], [100, 120], [88, 150], [112, 150]] };
    return { px, W, H, f };
  };
  const spread = (px: Uint8Array, W: number, x0: number, y0: number, x1: number, y1: number) => {
    const v: number[] = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) v.push(px[(y * W + x) * 4 + 1]);
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
  };

  it('smooths the grain of the cheeks; the eyes, the mouth line and what is not skin stay as they are', () => {
    const { px, W, H, f } = face();
    const before = px.slice();
    const g0 = spread(px, W, 60, 110, 90, 135);
    const share = smoothSkin(px, W, H, f);
    expect(share).toBeGreaterThan(0.05);
    expect(spread(px, W, 60, 110, 90, 135)).toBeLessThan(g0 * 0.6);
    for (const [x, y] of [
      [75, 95],
      [125, 95],
      [100, 150],
      [5, 5],
      [195, 230],
    ]) {
      const i = (y * W + x) * 4;
      expect(Array.from(px.subarray(i, i + 3))).toEqual(Array.from(before.subarray(i, i + 3)));
    }
  });

  it('too small a face, or no skin to sample: nothing done', () => {
    const { px, W, H, f } = face();
    const before = px.slice();
    expect(smoothSkin(px, W, H, { ...f, lm: [[100, 95], [102, 95], [101, 100], [100, 105], [102, 105]] })).toBe(0);
    for (let i = 3; i < px.length; i += 4) px[i] = 0;
    expect(smoothSkin(px, W, H, f)).toBe(0);
    for (let i = 0; i < px.length; i += 4) expect(px[i]).toBe(before[i]);
  });
});
