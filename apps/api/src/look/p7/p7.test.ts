import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { fakeFaces } from './fake-faces';
import { p7Asset, p7LayFace } from './assets';
import { p7Compose } from './compose';
import { alignFace, cosine, similarity, yawOf } from './faceid';
import { close, components, dilate, ellipse, erode, gauss, kuwahara } from './ops';
import { p7CoverOf, p7FacePrompt, p7HeadPrompt, p7SwapPrompt } from './prompts';
import { P7_FACES } from '@obolo/shared';

describe('persona v7 image toolbox', () => {
  it('morphology, parts and blur', () => {
    const w = 20;
    const h = 20;
    const m = new Uint8Array(w * h);
    m[10 * w + 10] = 1;
    const d = dilate(m, w, h, 5);
    expect(d.reduce((a, b) => a + b, 0)).toBe(25);
    expect(erode(d, w, h, 5).reduce((a, b) => a + b, 0)).toBe(1);
    // two blobs → two parts; closing a 1-px gap joins them
    const two = new Uint8Array(w * h);
    for (let x = 2; x < 8; x++) two[5 * w + x] = 1;
    for (let x = 9; x < 15; x++) two[5 * w + x] = 1;
    expect(components(two, w, h).sizes.slice(1)).toEqual([6, 6]);
    expect(components(close(two, w, h, 3), w, h).sizes.length - 1).toBe(1);
    const g = gauss(Float32Array.from(m), w, h, 2);
    expect(g[10 * w + 10]).toBeGreaterThan(g[10 * w + 13]);
    expect(Math.abs(g.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(0.05);
    expect(ellipse(w, h, 10, 10, 3, 3).reduce((a, b) => a + b, 0)).toBeGreaterThan(25);
  });
  it('Kuwahara flattens noise and keeps a hard edge', () => {
    const w = 30;
    const h = 10;
    const rgb = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) rgb[(y * w + x) * 3 + c] = (x < 15 ? 0.2 : 0.8) + (((x * 7 + y * 3 + c) % 5) - 2) * 0.02;
    const k = kuwahara(rgb, w, h, 3);
    expect(Math.abs(k[(5 * w + 5) * 3] - 0.2)).toBeLessThan(0.03);
    expect(Math.abs(k[(5 * w + 25) * 3] - 0.8)).toBeLessThan(0.03);
  });
  it('the face alignment: a similarity onto the template; the eyes land on the template’s eyes', () => {
    const lm: [number, number][] = [
      [100, 120],
      [160, 118],
      [130, 150],
      [108, 180],
      [154, 178],
    ];
    const t = similarity(lm, lm);
    expect(t.c).toBeCloseTo(1, 5);
    expect(t.s).toBeCloseTo(0, 5);
    const px = new Uint8Array(300 * 300 * 3).fill(90);
    expect(alignFace(px, 300, 300, 3, lm)).toHaveLength(112 * 112 * 3);
    expect(cosine(Float32Array.from([1, 0]), Float32Array.from([1, 0]))).toBeCloseTo(1);
    expect(yawOf({ x: 0, y: 0, w: 1, h: 1, score: 1, lm })).toBeCloseTo(0, 1);
  });
  it('the painting words: the caption only, a kept head covering, the hood kept, the item on the face', () => {
    expect(p7CoverOf('long dark hair under a navy hijab')).toBe('hijab');
    expect(p7CoverOf('short hair, glasses')).toBeNull();
    expect(p7HeadPrompt('r', 'short hair')).toMatch(/three-quarter/);
    expect(p7SwapPrompt('f', 'long braids')).toMatch(/Keep the HOOD exactly/);
    expect(p7SwapPrompt('f', 'a turban')).toMatch(/turban stays on/);
    for (const f of P7_FACES) expect(p7FacePrompt(f)).toMatch(/Do NOT add a hood/);
  });
});

describe('persona v7 composite on a real body (c03-f)', () => {
  it('the template as the swap: the body is untouched, the gate fails only the likeness; a new face passes', async () => {
    const asset = await p7Asset('c03-f', 'stand');
    const bad = fakeFaces({ like: () => 0.1 });
    const c = await p7Compose({ asset, swap: asset.crop, faces: bad.faces, photo: { feature: bad.photo, skinL: null }, line: 0.48 });
    expect(c.w).toBe(asset.meta.w);
    expect(c.qa.leak).toBeLessThan(0.05);
    expect(c.qa.cut).toBeLessThan(0.05);
    expect(c.qa.fails).toContain('like');
    expect(c.qa.pass).toBe(false);
    // the figure's own alpha (the background is transparent)
    expect(c.rgba[3]).toBe(0);
    const good = fakeFaces({ like: () => 0.9 });
    const ok = await p7Compose({ asset, swap: asset.crop, faces: good.faces, photo: { feature: good.photo, skinL: null }, line: 0.48 });
    expect(ok.qa.like).toBeCloseTo(0.9, 2);
    expect(ok.qa.fails).not.toContain('like');
    expect(ok.score).toBeGreaterThan(c.score);
  }, 30_000);
  it('a swap that repainted the whole crop leaks past the hair zone and fails', async () => {
    const asset = await p7Asset('c03-f', 'stand');
    const f = fakeFaces({ like: () => 0.9 });
    const loud = await sharp({ create: { width: 1024, height: 1536, channels: 3, background: { r: 250, g: 20, b: 200 } } }).png().toBuffer();
    const c = await p7Compose({ asset, swap: loud, faces: f.faces, photo: { feature: f.photo, skinL: null }, line: 0.48 });
    expect(c.qa.fails).toContain('leak');
  }, 30_000);
  it('a face layer painted once on a body is laid over in code: its shadow darkens the skin around it, the item covers', () => {
    // 3 pixels: untouched, in the item's shadow (×0.5), under the item (half opaque, white)
    const px = new Uint8Array([100, 80, 60, 255, 100, 80, 60, 255, 100, 80, 60, 255]);
    const rgba = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 128]);
    const shade = new Uint8Array([128, 64, 128]);
    p7LayFace(px, { rgba, shade });
    expect([...px.slice(0, 3)]).toEqual([100, 80, 60]);
    expect([...px.slice(4, 7)]).toEqual([50, 40, 30]);
    expect(px[8]).toBeGreaterThan(170);
    expect(px[8]).toBeLessThan(185);
    // no shade picture: the item alone
    const p2 = new Uint8Array([10, 10, 10, 255]);
    p7LayFace(p2, { rgba: new Uint8Array([200, 0, 0, 255]), shade: null });
    expect([...p2.slice(0, 3)]).toEqual([200, 0, 0]);
  });
});
