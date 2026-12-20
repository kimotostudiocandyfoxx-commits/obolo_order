import { describe, expect, it } from 'vitest';
import { checkMotionSheet, decodedBytes, frameAt, frameRect, MOTION_LIMITS, pickPlaying, posterFrame, type MotionStickerSlot } from './spec';

const ok: MotionStickerSlot = { kind: 'motion', url: '/s.webp', still: '/s0.webp', frames: 24, cols: 6, cellW: 256, cellH: 384, durationMs: 2000, loop: false };
const info = (p: Partial<MotionStickerSlot> = {}, bytes = 266_716, sheetW = 1536, sheetH = 1536) => ({ slot: { ...ok, ...p }, bytes, sheetW, sheetH });

describe('checkMotionSheet', () => {
  it('accepts the sample sticker', () => expect(checkMotionSheet(info())).toEqual([]));
  it('rejects too long / too many frames / too fast', () => {
    expect(checkMotionSheet(info({ durationMs: 2500 }))).toContain('duration');
    expect(checkMotionSheet(info({ frames: 30, cols: 6 }, 1, 1536, 1920))).toContain('frames');
    expect(checkMotionSheet(info({ durationMs: 1000 }))).toContain('fps');
  });
  it('rejects oversize file, cell, grid mismatch, missing still', () => {
    expect(checkMotionSheet(info({}, 500 * 1024))).toContain('bytes');
    expect(checkMotionSheet(info({ cellW: 300 }, 1, 1800, 1536))).toContain('cell-size');
    expect(checkMotionSheet(info({}, 1, 1536, 1152))).toContain('grid');
    expect(checkMotionSheet(info({ still: '' }))).toContain('no-still');
  });
});
describe('frameAt / frameRect', () => {
  it('walks the frames and loops or clamps', () => {
    expect(frameAt(ok, 0)).toBe(0);
    expect(frameAt(ok, 1000)).toBe(12);
    expect(frameAt(ok, 5000)).toBe(23);
    expect(frameAt({ ...ok, loop: true }, 2000)).toBe(0);
    expect(frameAt(ok, -5)).toBe(0);
  });
  it('maps a frame to the grid', () => expect(frameRect(ok, 7)).toEqual({ sx: 256, sy: 384, sw: 256, sh: 384 }));
});
describe('memory + budget', () => {
  it('sample sheet decodes to 9.4 MB; 20 distinct ones would be about 189 MB', () => {
    expect(decodedBytes(ok)).toBe(1536 * 1536 * 4);
    expect(decodedBytes(ok) * 20).toBeGreaterThan(MOTION_LIMITS.maxDecodedBytes * 15);
  });
  it('plays only the newest few, none when reduced', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    expect([...pickPlaying(ids)]).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(pickPlaying(ids, 6, true).size).toBe(0);
  });
});

describe('posterFrame', () => {
  it('defaults to 0, accepts a frame inside the clip, ignores a bad index', () => {
    expect(posterFrame(ok)).toBe(0);
    expect(posterFrame({ ...ok, poster: 23 })).toBe(23);
    expect(posterFrame({ ...ok, poster: 24 })).toBe(0);
    expect(posterFrame({ ...ok, poster: -1 })).toBe(0);
    expect(posterFrame({ ...ok, poster: 2.5 })).toBe(0);
  });
});
