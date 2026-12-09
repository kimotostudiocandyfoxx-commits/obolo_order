import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { isFullBodyFigure } from './look.service';

const img = (w: number, h: number, alpha: boolean) =>
  sharp({ create: { width: w, height: h, channels: alpha ? 4 : 3, background: alpha ? { r: 0, g: 0, b: 0, alpha: 0 } : { r: 255, g: 255, b: 255 } } }).png().toBuffer();

describe('client 2026-12-10: a full-body gacha look stands as it is (its standee is the look, its back keeps the outfit)', () => {
  it('a tall cut-out is a full-body figure', async () => {
    expect(await isFullBodyFigure(await img(624, 832, true))).toBe(true);
  });
  it('a square portrait (the Neo look) or a picture with no transparency is not', async () => {
    expect(await isFullBodyFigure(await img(512, 512, true))).toBe(false);
    expect(await isFullBodyFigure(await img(624, 832, false))).toBe(false);
    expect(await isFullBodyFigure(Buffer.from('nope'))).toBe(false);
  });
});
