import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findHands } from './mv-hands';

/** a 100×200 cut-out: a figure (opaque) in the middle column, transparent around it */
async function figure(): Promise<Buffer> {
  const w = 100;
  const h = 200;
  const px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const on = x >= 20 && x <= 80;
      px[i] = 200;
      px[i + 1] = 150;
      px[i + 2] = 100;
      px[i + 3] = on ? 255 : 0;
    }
  return sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
const answer = (points: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(points) }] } }] }), { status: 200 }));

describe('the hands of a pose cut-out (client 2026-12-03, the MV pompoms)', () => {
  afterEach(() => vi.restoreAllMocks());
  it('keeps points on the figure, as fractions [x, y] of the picture', async () => {
    answer([
      { label: 'left hand', point: [600, 300] },
      { label: 'right hand', point: [600, 700] },
    ]);
    expect(await findHands(await figure(), 'key')).toEqual({ l: [0.3, 0.6], r: [0.7, 0.6] });
  });
  it('drops a point on the transparent ground, and anything malformed', async () => {
    answer([
      { label: 'left hand', point: [500, 20] },
      { label: 'right hand', point: [500] },
    ]);
    expect(await findHands(await figure(), 'key')).toEqual({});
  });
  it('no key, or a failed call: nothing (never throws)', async () => {
    expect(await findHands(await figure(), undefined)).toEqual({});
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('down'));
    expect(await findHands(await figure(), 'key')).toEqual({});
  });
});
