// Face close-up before/after sheet for chosen combos (blush / cheek-mark QA).
//   M3D_TOOLS=<dir with sharp> node scripts/profile/face-compare.mjs <git-ref-of-old-palettes> <out.jpg> [animal-colour ...]
import { execSync } from 'node:child_process';
import { ROOT, loadAnimal, sharp, statsArray } from './io.mjs';
import { recolourPixels } from './recolour-core.mjs';
import { mergeTints, readJson } from './palette-data.mjs';

const [ref, out, ...ids] = process.argv.slice(2);
const old = (f) => JSON.parse(execSync(`git -C ${ROOT} show ${ref}:apps/web/lib/profile/${f}`, { maxBuffer: 1 << 26 }).toString());
const oldPal = old('palettes.json').colours, oldOv = old('palette-overrides.json').overrides ?? {};
const newPal = readJson('apps/web/lib/profile/palettes.json').colours, newOv = readJson('apps/web/lib/profile/palette-overrides.json').overrides ?? {};
const CROP = { left: 200, top: 130, width: 630, height: 400 }, TW = 360, TH = Math.round((TW * CROP.height) / CROP.width);
const label = (t, w, h) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="6" y="${h - 7}" font-family="sans-serif" font-size="17" font-weight="bold" fill="#3a3a3a">${t}</text></svg>`);
const cache = {}; const comps = []; const COLS = 3, LH = 26;
for (let i = 0; i < ids.length; i++) {
  const [animal, colour] = ids[i].split('-'); const base = (cache[animal] ??= await loadAnimal(animal));
  const col = i % COLS, row = Math.floor(i / COLS), x0 = col * (TW * 2 + 12), y0 = row * (TH + LH);
  for (const [k, tints] of [['before', mergeTints(oldPal[colour].tints, oldOv[`${animal}:${colour}`])], ['after', mergeTints(newPal[colour].tints, newOv[`${animal}:${colour}`])]]) {
    const px = recolourPixels(base.rgba, base.w, base.h, base.labels, statsArray(animal), tints);
    const img = await sharp(Buffer.from(px.buffer, px.byteOffset, px.length), { raw: { width: base.w, height: base.h, channels: 4 } }).extract(CROP).resize(TW, TH).png().toBuffer();
    comps.push({ input: img, left: x0 + (k === 'after' ? TW : 0), top: y0 + LH });
    comps.push({ input: label(`${animal}-${colour} ${k}`, TW, LH), left: x0 + (k === 'after' ? TW : 0), top: y0 });
  }
}
const W = COLS * (TW * 2 + 12), H = Math.ceil(ids.length / COLS) * (TH + LH);
await sharp({ create: { width: W, height: H, channels: 3, background: '#fbfdf3' } }).composite(comps).jpeg({ quality: 88 }).toFile(out);
