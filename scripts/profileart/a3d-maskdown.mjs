// halve the mask atlases (1024 -> 512) with a per-channel 2x2 box average (sharp's resize would premultiply the alpha channel):  node scripts/profileart/a3d-maskdown.mjs <dir> <animal...>
import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [dir, ...animals] = process.argv.slice(2);
for (const a of animals) for (const m of ['maskA', 'maskB']) {
  const f = `${dir}/${a}.${m}.png`; const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); if (info.width <= 512) continue;
  const W = info.width, w = W / 2, out = Buffer.alloc(w * w * 4);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) { let s = 0; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) s += data[((2 * y + dy) * W + 2 * x + dx) * 4 + c]; out[(y * w + x) * 4 + c] = Math.round(s / 4); }
  await sharp(out, { raw: { width: w, height: w, channels: 4 } }).png({ compressionLevel: 9 }).toFile(f); console.log(a, m, '->', w);
}
