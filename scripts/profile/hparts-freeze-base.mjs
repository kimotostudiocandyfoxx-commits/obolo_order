// freeze the base: RGBA webp + flat-background head crop (input of every part job)
//   node scripts/profile/hparts-freeze-base.mjs <base png> <outdir>
import { sharp, W, H, cropOf, PA } from './hparts-lib.mjs';
import { matte, BG } from './hparts-matte.mjs';
const [inp, outd = PA] = process.argv.slice(2);
const rgba = await matte(inp);
const png = await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
await sharp(png).webp({ quality: 95, alphaQuality: 100 }).toFile(`${outd}/hparts-base.webp`);
const flat = await sharp({ create: { width: W, height: H, channels: 3, background: { r: BG[0], g: BG[1], b: BG[2] } } }).composite([{ input: png }]).png().toBuffer();
await cropOf(flat).webp({ quality: 95 }).toFile(`${outd}/hparts-in-base.webp`);
console.log('ok');
