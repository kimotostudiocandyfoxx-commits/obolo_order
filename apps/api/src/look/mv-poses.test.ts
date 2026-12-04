import { MV_POSES, MV_POSES_KEY, MV_POSE_TRIES, mvPoseRecordOf, mvPosesOf, mvPosesToMake } from '@obolo/shared';
import { mvPosePrompt } from '@obolo/ai';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { biggestBlob, erode, greenKeyCut } from './mv-poses';

/** a w×h picture on flat #00FF00 with filled rectangles [x, y, w, h, [r, g, b]] */
async function picture(w: number, h: number, rects: [number, number, number, number, [number, number, number]][], bg: [number, number, number] = [0, 255, 0]) {
  const data = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) data.set(bg, i * 3);
  for (const [x0, y0, rw, rh, c] of rects) for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) data.set(c, (y * w + x) * 3);
  return sharp(data, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
}

describe('M-R398: the green key of the Saturn MV pose pictures', () => {
  it('cuts the figure out, trimmed to it, opaque inside and clear outside; only the biggest blob is kept', async () => {
    // a body, and a small speck far from it (dropped)
    const png = await picture(200, 320, [
      [60, 40, 80, 240, [200, 120, 90]],
      [10, 10, 6, 6, [255, 255, 255]],
    ]);
    const cut = await greenKeyCut(png);
    expect(cut).not.toBeNull();
    // eroded by 3 px each side, then feathered back a little by the blur
    expect(cut!.width).toBeGreaterThanOrEqual(72);
    expect(cut!.width).toBeLessThanOrEqual(80);
    expect(cut!.height).toBeGreaterThanOrEqual(232);
    expect(cut!.height).toBeLessThanOrEqual(240);
    const { data, info } = await sharp(cut!.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => data[(y * info.width + x) * 4 + 3];
    expect(at(Math.floor(info.width / 2), Math.floor(info.height / 2))).toBe(255);
    expect(at(0, 0)).toBeLessThan(140);
  });
  it('gives up on a figure cut by the picture edge, on a picture that is not on green, and on an empty one', async () => {
    expect(await greenKeyCut(await picture(200, 320, [[0, 40, 80, 240, [200, 120, 90]]]))).toBeNull();
    expect(await greenKeyCut(await picture(200, 320, [[60, 40, 80, 240, [200, 120, 90]]], [240, 240, 240]))).toBeNull();
    expect(await greenKeyCut(await picture(200, 320, []))).toBeNull();
  });
  it('takes the green spill out of the edge (G ≤ max(R, B)·1.05 + 0.02)', async () => {
    const cut = await greenKeyCut(await picture(200, 320, [[60, 40, 80, 240, [100, 200, 100]]]));
    // a greenish (but not key-green: m = 0.39 > 0.15 would be keyed — so use a mild one)
    expect(cut).toBeNull();
    const mild = await greenKeyCut(await picture(200, 320, [[60, 40, 80, 240, [120, 140, 110]]]));
    const { data, info } = await sharp(mild!.png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const i = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4;
    expect(data[i + 1]).toBeLessThanOrEqual(Math.round(120 * 1.05 + 0.02 * 255) + 1);
  });
  it('erodes with a square window and finds the biggest blob', () => {
    const a = new Float32Array(25).fill(1);
    a[12] = 0;
    const e = erode(a, 5, 5, 1);
    expect(e[6]).toBe(0);
    expect(e[0]).toBe(1);
    const b = new Float32Array([1, 1, 0, 0, 0, 0, 0, 0, 1]);
    const blob = biggestBlob(b, 3, 3, 0.5)!;
    expect(blob.size).toBe(2);
    expect([blob.x0, blob.y0, blob.x1, blob.y1]).toEqual([0, 0, 1, 0]);
  });
});

describe('M-R398: the pose record', () => {
  it('reads the record kept in onboarding_json and shows only known poses with a URL', () => {
    const j = { [MV_POSES_KEY]: JSON.stringify({ of: 'L', poses: { smile: 'a.webp', run: '', nope: 'x' }, tries: { smile: 1 } }) };
    expect(mvPoseRecordOf(j)?.of).toBe('L');
    expect(mvPosesOf(j)).toEqual({ smile: 'a.webp' });
    expect(mvPosesOf({})).toBeNull();
    expect(mvPosesOf({ [MV_POSES_KEY]: '{bad' })).toBeNull();
  });
  it('paints what is missing, within the tries, never a pose given up; a record of another look starts over', () => {
    expect(mvPosesToMake(null, 'L')).toEqual([...MV_POSES]);
    const r = { of: 'L', poses: { smile: 'a' }, tries: { run: MV_POSE_TRIES, dance: 1 }, failed: ['wave' as const] };
    expect(mvPosesToMake(r, 'L')).toEqual(['dance', 'jump', 'surprised', 'cheer', 'dj']);
    expect(mvPosesToMake(r, 'other')).toEqual([...MV_POSES]);
  });
  it('the prompt keeps the production rules: the first reference is the look, flat green, eye level, margins, bare hands', () => {
    const p = mvPosePrompt('cheer');
    for (const w of ['FIRST reference', '#00FF00', 'eye-level', 'margin', 'NO gloves', 'No sparkles', 'cheering']) expect(p).toContain(w);
    expect(p.length).toBeLessThan(3000);
  });
});
