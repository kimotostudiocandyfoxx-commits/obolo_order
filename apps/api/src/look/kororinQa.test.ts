import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { checkKororin, colourOfWords, type FaceFinder, KORORIN_HUMAN_PROMPT, skinShare, SKIN_ONLY_LIMIT, tintedKororin } from './kororinQa';

const solid = (r: number, g: number, b: number) => sharp({ create: { width: 64, height: 64, channels: 3, background: { r, g, b } } }).png().toBuffer();
const MASTER = readFileSync(resolve(__dirname, '../../assets/kororin-k1-master.png'));

describe('client 2026-12-13: the kororin ball human check', () => {
  it('measures the skin-toned share, ignoring the key colour and white', async () => {
    expect(await skinShare(await solid(224, 172, 140))).toBeGreaterThan(0.9);
    expect(await skinShare(await solid(70, 110, 220))).toBe(0);
    expect(await skinShare(await solid(0, 255, 0), [0, 255, 0])).toBe(0);
    expect(await skinShare(await solid(250, 250, 250))).toBe(0);
  });
  it('the face detector refuses a small or sure face (a head peeking out) before anything else; the big soft mascot face passes', async () => {
    const blue = { data: await solid(70, 110, 220), mime: 'image/png' };
    const at = (w: number, score: number): FaceFinder => ({ face: async () => ({ x: 0, y: 0, w, h: w, score, lm: [] }) });
    const ok = { perceive: async () => 'OK' };
    // the measured cases of 2026-12-13 on 512 px balls (here a 64 px picture, the same shares): MIKIE's hair 65 px / 0.80,
    // LONG-G's heads 29 px / 0.90, KAISER's mascot face 189 px / 0.62
    expect(await checkKororin(blue, ok, undefined, at(64 * (65 / 512), 0.8))).toMatchObject({ ok: false, by: 'face' });
    expect(await checkKororin(blue, ok, undefined, at(64 * (29 / 512), 0.9))).toMatchObject({ ok: false, by: 'face' });
    expect(await checkKororin(blue, ok, undefined, at(40, 0.9))).toMatchObject({ ok: false, by: 'face' });
    expect(await checkKororin(blue, ok, undefined, at(64 * (189 / 512), 0.62))).toMatchObject({ ok: true, by: 'vision' });
    // without a model: skin alone is no proof (an orange ball), skin with a face is
    const skin = { data: await solid(224, 172, 140), mime: 'image/png' };
    expect(await checkKororin(skin, null)).toMatchObject({ ok: true, by: 'skin' });
    expect(await checkKororin(skin, null, undefined, at(40, 0.62))).toMatchObject({ ok: false, by: 'skin' });
    expect(await checkKororin(blue, null, undefined, at(40, 0.62))).toMatchObject({ ok: true, by: 'skin' });
  });
  it('the vision model decides the rest; an unclear answer falls back to the skin share', async () => {
    const skin = { data: await solid(224, 172, 140), mime: 'image/png' };
    const blue = { data: await solid(70, 110, 220), mime: 'image/png' };
    let asked = '';
    const ng = { perceive: async (_i: unknown, p: string) => ((asked = p), 'NG: a face in the glass') };
    expect(await checkKororin(blue, ng)).toMatchObject({ ok: false, by: 'vision', reason: 'a face in the glass' });
    expect(asked).toBe(KORORIN_HUMAN_PROMPT);
    expect(await checkKororin(skin, { perceive: async () => 'OK' })).toMatchObject({ ok: true, by: 'vision' });
    expect(await checkKororin(blue, { perceive: async () => 'hmm' })).toMatchObject({ ok: true, by: 'skin' });
    expect(SKIN_ONLY_LIMIT).toBeGreaterThan(0.1);
  });
  it('the K1 master itself passes the skin check (the fallback must)', async () => {
    expect(await skinShare(MASTER)).toBeLessThan(SKIN_ONLY_LIMIT);
  });
  it("reads the first colour of the member's words; the tinted ball is the master in that colour on the key", async () => {
    expect(colourOfWords('emerald green and copper, from a green coat')).toEqual([70, 178, 110]);
    expect(colourOfWords('ivory white and gold')).toEqual([190, 200, 220]);
    expect(colourOfWords('nothing named')).toBeNull();
    const t = await tintedKororin(MASTER, [214, 58, 72], [0, 255, 0], 256);
    const { data, info } = await sharp(t.data).raw().toBuffer({ resolveWithObject: true });
    expect(info.width).toBe(256);
    const at = (x: number, y: number) => Array.from(data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3));
    expect(at(2, 2)).toEqual([0, 255, 0]);
    const [r, g, b] = at(128, 128);
    expect(r).toBeGreaterThan(g);
    expect(r).toBeGreaterThan(b);
  });
});
