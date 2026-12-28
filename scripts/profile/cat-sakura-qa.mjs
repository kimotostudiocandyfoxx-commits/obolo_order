// QA for the cat blossom removal: before / after chest close-ups of the cat in all 8 colours x 3 looks (the app's own pipeline: recolour + look composite on the cut-out base + public region map).
//   M3D_TOOLS=<dir with sharp> node scripts/profile/cat-sakura-qa.mjs <beforeDir> [outDir]
//   <beforeDir> holds the OLD cat.webp + cat.region.png (git show of the commit before the removal).
// Writes: cat-sakura-ba-iphone.jpg (8 colours x before|after, iPhone-portrait scale: 390 css px wide tile at 3x), cat-sakura-8colours.jpg (after: whole cat x 8 colours + chest crops),
//         cat-sakura-looks.jpg (24 combos, chest, after), cat-sakura-fringe.jpg (8x zoom of the patch, 3 colours, before / after + difference to the old art),
// and prints: number of chest pixels that differ between the 3 looks (the looks only touch the face: 0).
import { mkdirSync, readFileSync } from 'node:fs';
import { COLOURS, ROOT, sharp, readJson, statsArray, tintsFor } from './io.mjs';
import { LOOK_IDS, LOOK_JA } from './looks-core.mjs';
import { applyLook, loadSprites, looksData } from './looks.mjs';

// FULL_DIR=<dir> additionally writes the 24 full-size composites (cat-<colour>-<look>.png) for the phone-viewport check (scripts/profile/cat-sakura-phone.mjs).
const BEFORE = process.argv[2]; const OUT = process.argv[3] ?? `${ROOT}/design/spec/moon-core/profile-default/qa-cat-sakura`; mkdirSync(OUT, { recursive: true });
const PUB = `${ROOT}/apps/web/public/profile-default`;
async function load(webp, map) {
  const { data, info } = await sharp(webp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = await sharp(map).removeAlpha().toColourspace('srgb').raw().toBuffer();
  const labels = new Uint8Array(info.width * info.height); for (let i = 0; i < labels.length; i++) labels[i] = Math.max(0, Math.round((m[i * 3] - 20) / 26));
  return { rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), w: info.width, h: info.height, labels };
}
const after = await load(`${PUB}/cat.webp`, `${PUB}/cat.region.png`); const before = await load(`${BEFORE}/cat.webp`, `${BEFORE}/cat.region.png`);
const D = looksData(); const sprites = await loadSprites();
const BG = [251, 253, 243];
const flat = (rgba, w, h) => { const o = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i++) { const a = rgba[i * 4 + 3] / 255; for (let k = 0; k < 3; k++) o[i * 3 + k] = Math.round(rgba[i * 4 + k] * a + BG[k] * (1 - a)); } return o; };
const crop = (rgba, w, h, c, tw, th) => sharp(flat(rgba, w, h), { raw: { width: w, height: h, channels: 3 } }).extract(c).resize(tw, th, { kernel: 'lanczos3' }).png().toBuffer();
const label = (t, w, h, s) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="6" y="${h - 7}" font-family="sans-serif" font-size="${s}" font-weight="bold" fill="#3a3a3a">${t}</text></svg>`);
// chest crop in art px; the phone shows the 1024 px art about 390 css px wide, so a 3x device screen = art x 1.14
const CH = { left: 330, top: 570, width: 360, height: 210 }; const S = 3 * 390 / 1024; const TW = Math.round(CH.width * S), TH = Math.round(CH.height * S);
const res = { before: {}, after: {} }; const same = [];
for (const colour of COLOURS) {
  const ref = {}; res.before[colour] = {}; res.after[colour] = {};
  for (const look of LOOK_IDS) {
    for (const [name, base] of [['before', before], ['after', after]]) {
      const px = applyLook('cat', colour, look, base, sprites, D).rgba;
      if (look === 'normal') res[name][colour].full = px;
      if (process.env.FULL_DIR && name === 'after') await sharp(Buffer.from(px.buffer), { raw: { width: base.w, height: base.h, channels: 4 } }).png().toFile(`${process.env.FULL_DIR}/cat-${colour}-${look}.png`);
      // chest identical in all looks?
      const sub = []; for (let y = CH.top; y < CH.top + CH.height; y++) for (let x = CH.left; x < CH.left + CH.width; x++) { const i = (y * base.w + x) * 4; sub.push(px[i], px[i + 1], px[i + 2], px[i + 3]); }
      const key = `${name}-${colour}`; if (!ref[key]) ref[key] = sub; else { let d = 0; for (let i = 0; i < sub.length; i++) if (sub[i] !== ref[key][i]) d++; same.push(d); }
      if (name === 'after') (res.after[colour].looks ??= {})[look] = await crop(px, base.w, base.h, CH, TW, TH);
    }
  }
}
console.log('chest pixels differing between looks (should be 0):', same.reduce((a, b) => a + b, 0));
const LH = 26; const GAP = 6;
// sheet 1: before | after, 8 colours (rows)
{ const comps = []; for (let i = 0; i < 8; i++) { const c = COLOURS[i]; const y = i * (TH + LH + GAP);
  comps.push({ input: await crop(res.before[c].full, before.w, before.h, CH, TW, TH), left: 0, top: y + LH }); comps.push({ input: await crop(res.after[c].full, after.w, after.h, CH, TW, TH), left: TW + GAP, top: y + LH });
  comps.push({ input: label(`cat-${c}  before`, TW, LH, 16), left: 0, top: y }); comps.push({ input: label(`cat-${c}  after`, TW, LH, 16), left: TW + GAP, top: y }); }
  await sharp({ create: { width: TW * 2 + GAP, height: (TH + LH + GAP) * 8, channels: 3, background: { r: 255, g: 255, b: 255 } } }).composite(comps).jpeg({ quality: 88 }).toFile(`${OUT}/cat-sakura-ba-iphone.jpg`); }
// sheet 2: whole cat x 8 colours (after) + chest crops
{ const FW = 256, FH = 384; const comps = []; for (let i = 0; i < 8; i++) { const c = COLOURS[i]; const x = (i % 4) * (FW + GAP), y = Math.floor(i / 4) * (FH + LH + TH * 0 + GAP + 150 + LH);
  comps.push({ input: await crop(res.after[c].full, after.w, after.h, { left: 0, top: 0, width: 1024, height: 1536 }, FW, FH), left: x, top: y + LH });
  comps.push({ input: await sharp(res.after[c].looks.normal).resize(FW, 150, { fit: 'cover' }).png().toBuffer(), left: x, top: y + LH + FH });
  comps.push({ input: label(`cat-${c}`, FW, LH, 16), left: x, top: y }); }
  await sharp({ create: { width: (FW + GAP) * 4, height: 2 * (FH + LH + 150 + LH + GAP), channels: 3, background: { r: 255, g: 255, b: 255 } } }).composite(comps).jpeg({ quality: 88 }).toFile(`${OUT}/cat-sakura-8colours.jpg`); }
// sheet 3: 8 colours x 3 looks (chest)
{ const w = Math.round(TW * 0.62), h = Math.round(TH * 0.62); const comps = [];
  for (let ri = 0; ri < 8; ri++) for (let ci = 0; ci < 3; ci++) comps.push({ input: await sharp(res.after[COLOURS[ri]].looks[LOOK_IDS[ci]]).resize(w, h).png().toBuffer(), left: ci * (w + 4), top: ri * (h + 4) });
  await sharp({ create: { width: 3 * (w + 4), height: 8 * (h + 4), channels: 3, background: { r: 255, g: 255, b: 255 } } }).composite(comps).jpeg({ quality: 88 }).toFile(`${OUT}/cat-sakura-looks.jpg`); }
// sheet 4: fringe check, 8x of the patch area for sakura / ruri / wakaba, before | after | |after - before| x4
{ const Z = { left: 506, top: 632, width: 86, height: 78 }; const K = 5; const comps = []; let row = 0;
  for (const c of ['sakura', 'ruri', 'wakaba']) { const b = await crop(res.before[c].full, before.w, before.h, Z, Z.width * K, Z.height * K); const a = await crop(res.after[c].full, after.w, after.h, Z, Z.width * K, Z.height * K);
    const bb = await sharp(b).raw().toBuffer(); const aa = await sharp(a).raw().toBuffer(); const dd = Buffer.alloc(aa.length); for (let i = 0; i < aa.length; i++) dd[i] = Math.min(255, Math.abs(aa[i] - bb[i]) * 4);
    const y = row++ * (Z.height * K + 4);
    comps.push({ input: b, left: 0, top: y }, { input: a, left: Z.width * K + 4, top: y }, { input: await sharp(dd, { raw: { width: Z.width * K, height: Z.height * K, channels: 3 } }).png().toBuffer(), left: (Z.width * K + 4) * 2, top: y }); }
  await sharp({ create: { width: (Z.width * K + 4) * 3, height: 3 * (Z.height * K + 4), channels: 3, background: { r: 255, g: 255, b: 255 } } }).composite(comps).jpeg({ quality: 90 }).toFile(`${OUT}/cat-sakura-fringe.jpg`); }
console.log('sheets in', OUT);
