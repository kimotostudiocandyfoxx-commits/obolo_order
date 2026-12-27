// SUPERSEDED by hparts-regions2.py (round 2): kept for history.
// region map of the frozen human base: ids (same numbering idea as the animals, plus 9 = skin): 1 robe, 3 boot cuff, 7 blush, 9 skin. 0 = fixed.
//   node scripts/profile/hparts-regions.mjs <base.webp> <out region png> <out glasses png json>
import { sharp, W, H } from './hparts-lib.mjs';
import { rgbToOklab } from './recolour-core.mjs';
const [inp, outp] = process.argv.slice(2);
const { data } = await sharp(inp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const lab = new Uint8Array(W * H);
const inBox = (x, y, b) => x >= b[0] && x < b[2] && y >= b[1] && y < b[3];
const HANDS = [[200, 870, 320, 1020], [690, 870, 820, 1020]];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = (y * W + x) * 4; if (data[i + 3] < 128) continue;
  const inHead = ((x - 512) / 218) ** 2 + ((y - 362) / 208) ** 2 <= 1;
  const [L, a, b] = rgbToOklab(data[i], data[i + 1], data[i + 2]); const C = Math.hypot(a, b), h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  if (L < 0.55) { if (y < 500 && inBox(x, y, [474, 450, 552, 488]) && L < 0.5) lab[y * W + x] = 8; continue; } // dark = outlines / cloth stay fixed; the omega mouth ink is region 8 (own colour per skin tone)
  const head = inHead || inBox(x, y, [468, 540, 558, 650]) || HANDS.some((bx) => inBox(x, y, bx));
  if (head && h > 20 && h < 85 && C > 0.015 && L > 0.78) { lab[y * W + x] = (inHead && C > 0.045 && h < 40) ? 7 : 9; continue; }
  if (y >= 520 && !inHead && h > 72 && h < 118 && C > 0.052) lab[y * W + x] = y > 1255 ? 3 : 1;
}
const out = Buffer.alloc(W * H * 3); for (let p = 0; p < W * H; p++) { const v = lab[p] ? 20 + 26 * lab[p] : 0; out[p * 3] = v; out[p * 3 + 1] = v; out[p * 3 + 2] = v; }
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
const cnt = {}; for (const v of lab) cnt[v] = (cnt[v] || 0) + 1; console.log(cnt);
// debug picture
const dbg = Buffer.alloc(W * H * 3); const COL = { 0: [30, 30, 30], 8: [255, 255, 255], 1: [60, 60, 255], 3: [255, 200, 0], 7: [255, 0, 255], 9: [0, 220, 0] };
for (let p = 0; p < W * H; p++) { const c = COL[lab[p]] ?? [255, 0, 0]; dbg[p * 3] = c[0]; dbg[p * 3 + 1] = c[1]; dbg[p * 3 + 2] = c[2]; }
await sharp(dbg, { raw: { width: W, height: H, channels: 3 } }).resize(512, 768).jpeg({ quality: 70 }).toFile(outp.replace('.png', '.dbg.jpg'));
