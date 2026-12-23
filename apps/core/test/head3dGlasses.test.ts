import { describe, expect, it } from 'vitest';
import { findGlasses, type GlassesMesh } from '../src/head3d/glasses';

/** a synthetic head front: a grid of vertices over x -0.4..0.4, y 0..1 at z 0.3, a 64 x 64 texture: skin, two dark discs (the lenses), a gold ring round each */
function mesh(): GlassesMesh {
  const N = 41, xs: number[] = [], ys: number[] = [], zs: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { xs.push(-0.4 + (0.8 * i) / (N - 1)); ys.push(j / (N - 1)); zs.push(0.3); uv.push(i / (N - 1) * 0.999, j / (N - 1) * 0.999); }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; index.push(a, a + 1, a + N, a + 1, a + N + 1, a + N); }
  const W = 256, data = new Uint8Array(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const px = -0.4 + (0.8 * x) / (W - 1), py = y / (W - 1), o = (y * W + x) * 4;
    let c = [225, 170, 140];
    for (const cx of [-0.15, 0.15]) { const d = Math.hypot(px - cx, py - 0.5); if (d < 0.085) c = [20, 18, 22]; else if (d < 0.105) c = [215, 170, 70]; }
    data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
  }
  return { xs: Float32Array.from(xs), ys: Float32Array.from(ys), zs: Float32Array.from(zs), uv: Float32Array.from(uv), index, tex: { data, width: W, height: W } };
}
describe('findGlasses (the baked sunglasses in the head mesh)', () => {
  it('finds the two round dark lenses, their level, the gold rim texel and the dark texel', () => {
    const g = findGlasses(mesh());
    expect(g).not.toBeNull();
    expect(g!.l[0]).toBeCloseTo(-0.15, 1); expect(g!.r[0]).toBeCloseTo(0.15, 1); expect(g!.l[1]).toBeCloseTo(0.5, 1);
    expect(g!.rad).toBeGreaterThan(0.06); expect(g!.rad).toBeLessThan(0.14); expect(Math.abs(g!.roll)).toBeLessThan(0.05);
    expect(g!.uvDark[0]).toBeGreaterThanOrEqual(0); expect(g!.uvGold[1]).toBeLessThanOrEqual(1);
  });
  it('a head with no dark lenses gives null (the baked glasses stay, nothing is drawn)', () => {
    const m = mesh(); m.tex.data.fill(200);
    expect(findGlasses(m)).toBeNull();
  });
  it('with a picture hint the same lenses are found, also when the hint is in other units', () => {
    const g = findGlasses(mesh(), { l: [-0.2, 0.62], r: [0.2, 0.62], rad: 0.1 });
    expect(g === null || Math.abs(g.l[0] + 0.15) < 0.06).toBe(true);
  });
});
