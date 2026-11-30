import { describe, expect, it } from 'vitest';
import { cardCode, rasterize } from './code';
import { cardTokenFromPixels, shrink, type Pixels } from './readImage';

const URL_ = 'https://obolo.example/dachi/AbCdEfGhIjKlMnOpQrStUvWx';

/** the code drawn into a bigger night-blue picture at (ox, oy), like a saved card or a screenshot of one */
function inPicture(scale: number, W: number, H: number, ox: number, oy: number): Pixels {
  const code = rasterize(cardCode(URL_), scale);
  const data = new Uint8ClampedArray(W * H * 4);
  for (let k = 0; k < W * H; k++) data.set([18, 16, 48, 255], k * 4);
  for (let y = 0; y < code.height; y++)
    for (let x = 0; x < code.width; x++) {
      const s = (y * code.width + x) * 4;
      const d = ((y + oy) * W + (x + ox)) * 4;
      data.set(code.data.subarray(s, s + 4), d);
    }
  return { width: W, height: H, data };
}

describe('オボロカード read from a picture that was sent (M-R366)', () => {
  it('finds the round code anywhere in a card-sized picture', () => {
    expect(cardTokenFromPixels(inPicture(6, 1080, 1500, 220, 640))).toBe('AbCdEfGhIjKlMnOpQrStUvWx');
  });
  it('reads a big photo-sized picture through a smaller copy', () => {
    const big = inPicture(14, 2400, 3000, 400, 900);
    expect(shrink(big, 1024).width).toBeLessThanOrEqual(1024);
    expect(cardTokenFromPixels(big)).toBe('AbCdEfGhIjKlMnOpQrStUvWx');
  });
  it('a picture with no card in it: null', () => {
    const W = 300;
    const H = 300;
    const data = new Uint8ClampedArray(W * H * 4);
    for (let k = 0; k < W * H; k++) data.set([(k * 7) % 255, 40, 90, 255], k * 4);
    expect(cardTokenFromPixels({ width: W, height: H, data })).toBeNull();
  });
});
