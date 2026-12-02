import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { FLAT_MIN, keyFlatness } from './keying';

/** a 300×400 picture on `bg(x, y)` with a dark figure in the middle */
async function pic(bg: (x: number, y: number) => [number, number, number]) {
  const W = 300;
  const H = 400;
  const px = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const inFig = x > 110 && x < 190 && y > 90 && y < 310;
      const c = inFig ? ([60, 40, 90] as const) : bg(x, y);
      px.set(c, (y * W + x) * 3);
    }
  return sharp(px, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
}

describe('keyFlatness (client 2026-12-02: a busy background is painted flat before the cut)', () => {
  it('a flat key background is flat', async () => {
    expect(await keyFlatness(await pic(() => [0, 255, 0]), 'green')).toBeGreaterThanOrEqual(FLAT_MIN);
  });
  it('a gradient or a glow is not', async () => {
    const grad = await pic((x, y) => [Math.round((x / 300) * 160), 255 - Math.round((y / 400) * 140), Math.round((y / 400) * 120)]);
    expect(await keyFlatness(grad, 'green')).toBeLessThan(FLAT_MIN);
    const other = await pic(() => [255, 0, 255]);
    expect(await keyFlatness(other, 'green')).toBeLessThan(0.1);
  });
});
