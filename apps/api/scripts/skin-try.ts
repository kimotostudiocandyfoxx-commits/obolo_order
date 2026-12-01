/**
 * The local skin filter (src/media/skin.ts) on prototype pictures: each cut by its model mask, filtered, timed;
 * a before | after sheet per picture.   cd apps/api && npx --yes tsx@4.19.2 scripts/skin-try.ts <out dir> <jpg>…
 * (each jpg needs its mask beside it in design/look-lab/flash/masks/<name>.png)
 */
import { basename, join } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { SkinFilter } from '../src/media/skin';

async function main() {
const [out, ...files] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const f = new SkinFilter(process.env.LOOK_SKIN_MODEL_URL || undefined);
for (const file of files) {
  const name = basename(file, '.jpg');
  const mask = join(file, '..', 'masks', `${name}.png`);
  const a = await sharp(readFileSync(mask)).greyscale().resize(768, 1024, { fit: 'fill' }).raw().toBuffer();
  const rgb = await sharp(readFileSync(file)).resize(768, 1024, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const px = Buffer.alloc(768 * 1024 * 4);
  for (let i = 0; i < 768 * 1024; i++) (px[i * 4] = rgb[i * 3]), (px[i * 4 + 1] = rgb[i * 3 + 1]), (px[i * 4 + 2] = rgb[i * 3 + 2]), (px[i * 4 + 3] = a[i]);
  const png = await sharp(px, { raw: { width: 768, height: 1024, channels: 4 } }).png().toBuffer();
  await f.apply(png); // warm the model
  const r = await f.apply(png);
  console.log(name, `face ${r.face}, skin ${(r.skin * 100).toFixed(1)} %, ${r.ms} ms`);
  const face = await f.face(new Uint8Array(px), 768, 1024);
  if (!face) continue;
  const box = { left: Math.max(0, Math.round(face.x - face.w * 0.6)), top: Math.max(0, Math.round(face.y - face.h * 0.5)), width: Math.round(face.w * 2.2), height: Math.round(face.h * 2.0) };
  box.width = Math.min(box.width, 768 - box.left);
  box.height = Math.min(box.height, 1024 - box.top);
  const crop = (b: Buffer) => sharp(b).extract(box).resize(360).flatten({ background: '#26304a' }).png().toBuffer();
  const [b0, b1] = await Promise.all([crop(png), crop(r.png)]);
  const m0 = await sharp(b0).metadata();
  const sheet = await sharp({ create: { width: 730, height: m0.height!, channels: 3, background: '#111' } })
    .composite([{ input: b0, left: 0, top: 0 }, { input: b1, left: 370, top: 0 }])
    .jpeg({ quality: 85 })
    .toBuffer();
  writeFileSync(join(out, `${name}.jpg`), sheet);
}
}
void main();
