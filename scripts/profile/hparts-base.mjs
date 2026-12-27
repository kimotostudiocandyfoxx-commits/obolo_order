// Build the fixed 1024x1536 BASE from the source figure + the edited (bald, ear-less) head crop.
//   node scripts/profile/hparts-base.mjs <source full image> <edited head crop 1024> <out base png>
// The edited crop is scaled back to 768 and pasted at CROP; only rows above SEAM (crop space) are taken from the edit (head + neck), the rest of the body stays the source pixels.
import { sharp, CROP, W, H } from './hparts-lib.mjs';
const [src, ed, out] = process.argv.slice(2);
const SEAM = 668, FEATHER = 24; // crop space (1024)
const s = CROP.s, k = s / 1024;
const edited = await sharp(ed).resize(s, s, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer();
const base = await sharp(src).ensureAlpha().raw().toBuffer();
const diffs = [];
for (let y = 0; y < s; y++) {
  const cy = y / k; const wgt = cy < SEAM - FEATHER ? 1 : cy > SEAM ? 0 : (SEAM - cy) / FEATHER;
  for (let x = 0; x < s; x++) {
    const bi = ((y + CROP.y) * W + x + CROP.x) * 4, ei = (y * s + x) * 4;
    for (let c = 0; c < 3; c++) base[bi + c] = Math.round(base[bi + c] * (1 - wgt) + edited[ei + c] * wgt);
  }
}
await sharp(base, { raw: { width: W, height: H, channels: 4 } }).png().toFile(out);
console.log('base written', out);
