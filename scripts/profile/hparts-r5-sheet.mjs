// ROUND 5 verification sheet: the 2D unified mochi head next to the 3D human and the 3D animals, all scaled to the SAME figure height (so head size, glasses size and glasses height can be compared by eye).
//   M3D_TOOLS=<dir with node_modules/sharp> node scripts/profile/hparts-r5-sheet.mjs <out.webp> [fig height px, default 520] [specs: name,name...]
// columns (each 1 figure, 3D from design/spec/moon-core/profile-human-3d/human-vs-animal.jpg): 3D human (dog ears) | 2D mochi (NEW, 3D-matched) | 2D mochi-big (round 4, scale 1.45) | 3D dog | 2D round-3 (puffy)
import { makeComposer } from './hparts-compose.mjs'; import { sharp } from './hparts-lib.mjs';
const [out, FH0 = '520'] = process.argv.slice(2); const FH = Number(FH0), D0 = 'design/concepts/moon/human-parts';
const BG = { r: 229, g: 213, b: 177 };
const fig = async (png) => { const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let y0 = 1e9, y1 = -1, x0 = 1e9, x1 = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) { const o = (y * info.width + x) * 4; const d = Math.abs(data[o] - BG.r) + Math.abs(data[o + 1] - BG.g) + Math.abs(data[o + 2] - BG.b); if (d > 40 && data[o + 3] > 128) { if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x; } }
  return { y0, y1, x0, x1 }; };
const asFig = async (buf, W) => { const b = await sharp(buf).flatten({ background: BG }).png().toBuffer(); const f = await fig(b); const crop = await sharp(b).extract({ left: Math.max(0, f.x0 - 2), top: f.y0, width: Math.min(f.x1 - f.x0 + 5, (await sharp(b).metadata()).width - Math.max(0, f.x0 - 2)), height: f.y1 - f.y0 + 1 }).resize({ height: FH }).png().toBuffer(); const m = await sharp(crop).metadata(); return sharp({ create: { width: W, height: FH, channels: 3, background: BG } }).composite([{ input: crop, left: Math.round((W - m.width) / 2), top: 0 }]).png().toBuffer(); };
const sheet3d = await sharp('design/spec/moon-core/profile-human-3d/human-vs-animal.jpg').png().toBuffer();
const panel = (x0, x1) => sharp(sheet3d).extract({ left: x0, top: 0, width: x1 - x0, height: 422 }).png().toBuffer();
const COLW = 390, specs = [
  { skin: 8, hair: { id: 'hair-short', c: 1 }, ears: 'dog', robe: 'ruri', look: 'normal' },
  { skin: 3, hair: { id: 'hair-bob', c: 2 }, ears: 'cat', robe: 'sakura', look: 'normal' },
];
const bakes = { mochi: 'puffy-mochi', big: 'puffy-mochi-big', puffy: 'puffy' };
const C = {}; for (const [k, d] of Object.entries(bakes)) C[k] = await makeComposer(`${D0}/${d}`, '.');
const rows = [];
for (const sp of specs) {
  const cols = [];
  cols.push(await asFig(await panel(7, 188), COLW));
  for (const k of ['mochi', 'big', 'puffy']) cols.push(await asFig(await C[k].compose(sp, { bg: { ...BG, alpha: 1 } }), COLW));
  cols.splice(3, 0, await asFig(await panel(195, 385), COLW));
  rows.push(cols);
  break;   // the 3D reference is the dog-ear human: one row (the 3D panels are fixed)
}
const names = ['3D human (dog ears)', '2D mochi NEW', '2D mochi-big (round 4)', '3D dog (animal)', '2D round 3'];
// portrait layout: 2 columns of 390 pt (iPhone), as many rows as needed
const cols = rows[0], NC = 2, NR = Math.ceil(cols.length / NC), TH = FH + 36, W = COLW * NC, H = TH * NR;
const comp = []; cols.forEach((c, i) => { const x = (i % NC) * COLW, y = Math.floor(i / NC) * TH; comp.push({ input: c, left: x, top: y }, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${COLW}" height="36"><rect width="100%" height="100%" fill="#fff"/><text x="8" y="24" font-family="sans-serif" font-size="18" fill="#222">${names[i]}</text></svg>`), left: x, top: y + FH }); });
await sharp({ create: { width: W, height: H, channels: 3, background: BG } }).composite(comp).webp({ quality: 90 }).toFile(out);
console.log('sheet', out, W, H);
