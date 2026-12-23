import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { compositeRobe, register, type Rgba } from '../src/figure/robeRepaint';

const DIR = resolve(process.cwd(), '../../design/style-ac/planetmini/e2e-fig/out/frontal/frontal') + '/';
const have = existsSync(DIR);
const dec = async (b: Buffer, w?: number, h?: number): Promise<Rgba> => { const { data, info } = await sharp(b).ensureAlpha().resize(w && h ? { width: w, height: h, fit: 'fill' } : { width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
/** a stand-in for the image model's repaint: the figure on white, a different size and shifted (the model re-frames), the robe's red turned to blue by swapping channels */
async function fakeRepaint(file: string): Promise<Rgba> {
  const buf = readFileSync(file);
  const small = await sharp(buf).ensureAlpha().resize({ width: 1024, height: 1024, fit: 'inside' }).toBuffer();
  const big = await sharp(small).resize({ width: 900, height: 940, fit: 'inside' }).toBuffer();
  const flat = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#fff' } }).composite([{ input: big, left: 60, top: 40 }]).raw().toBuffer({ resolveWithObject: true });
  const d = new Uint8Array(1024 * 1024 * 4);
  const ch = flat.info.channels;
  for (let i = 0; i < 1024 * 1024; i++) { d[i * 4] = flat.data[i * ch + 2]; d[i * 4 + 1] = flat.data[i * ch + 1]; d[i * 4 + 2] = flat.data[i * ch]; d[i * 4 + 3] = 255; }
  return { data: d, width: 1024, height: 1024 };
}

describe.skipIf(!have)('robe repaint compositing: only the robe changes, on every test figure', () => {
  const files = have ? readdirSync(DIR).filter((f) => f.endsWith('.webp')).sort() : [];
  it('there are at least 18 figures', () => { expect(files.length).toBeGreaterThanOrEqual(18); });
  it.each(files)('%s: registered, nothing outside the robe mask changes, the robe changes, the face does not', async (f) => {
    const orig = await dec(readFileSync(DIR + f), 512, 768), rep = await fakeRepaint(DIR + f);
    const t0 = Date.now();
    const r = compositeRobe(orig, rep);
    expect(r).not.toBeNull();
    const { stats, out } = r!;
    expect(stats.iou).toBeGreaterThan(0.95);
    expect(stats.changedOutside).toBe(0);
    expect(stats.coverage).toBeGreaterThan(0.06); expect(stats.coverage).toBeLessThan(0.3);
    expect(Date.now() - t0).toBeLessThan(6000);
    // the top 28 % of the picture (hair, ears, face above the chin) is byte-identical
    let diffHead = 0; for (let i = 0; i < 512 * 215 * 4; i++) if (out[i] !== orig.data[i]) diffHead++;
    expect(diffHead).toBe(0);
    // the robe really changed (the red was turned blue): the mean blue-minus-red inside the changed pixels went up
    let n = 0, db = 0; for (let i = 0; i < 512 * 768; i++) if (out[i * 4] !== orig.data[i * 4] || out[i * 4 + 2] !== orig.data[i * 4 + 2]) { n++; db += out[i * 4 + 2] - out[i * 4] - (orig.data[i * 4 + 2] - orig.data[i * 4]); }
    expect(n).toBeGreaterThan(3000); expect(db / n).toBeGreaterThan(20);
  }, 20000);
  it('a picture that is not this figure (no overlap) is refused: the code recolour stays', async () => {
    const orig = await dec(readFileSync(DIR + files[0]), 512, 768);
    const blank: Rgba = { data: new Uint8Array(256 * 256 * 4).fill(255), width: 256, height: 256 };
    expect(compositeRobe(orig, blank)).toBeNull();
    const other = await fakeRepaint(DIR + files[5]); // a different person's picture: the silhouettes differ too much
    const r = compositeRobe(orig, other, { minIou: 0.97 });
    expect(r === null || r.stats.iou >= 0.97).toBe(true);
    expect(register(orig, blank)).toBeNull();
  });
});
