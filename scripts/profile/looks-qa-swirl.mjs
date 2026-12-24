// QA sheets for the swirl-cheek / blush-off / lash-off round (iPhone-portrait width tiles: 390 px).
//   M3D_TOOLS=<dir with sharp> node scripts/profile/looks-qa-swirl.mjs [outDir]
//   swirl-before-after-<colour>.jpg  : きりっと, animals with swirl cheeks, BEFORE (HEAD~ data: pink blush + temple marks + painted lashes) | AFTER
//   chosen-vs-not-<colour>.jpg       : きりっと of all 8 animals, swirl ones marked
//   normal-before-after-<colour>.jpg : ふつう, BEFORE | AFTER (no blush, no lashes) for the animals with painted lashes + dog
//   soft-lashes-<colour>.jpg         : ふんわり, BEFORE (long lashes) | AFTER (shorter, narrower)
// BEFORE data: BEFORE_REF (default: git show of the commit before this round) -> looks.json + sprites (temple / old lash) from that commit.
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { ANIMALS, ROOT, loadAnimal, sharp } from './io.mjs';
import { applyLook, loadSprites, looksData } from './looks.mjs';

const OUT = process.argv[2] ?? `${ROOT}/design/spec/moon-core/profile-default/qa-looks`; mkdirSync(OUT, { recursive: true });
const REF = process.env.BEFORE_REF ?? 'HEAD';
const git = (p) => execSync(`git -C ${ROOT} show ${REF}:${p}`, { maxBuffer: 1 << 26 });
const oldData = JSON.parse(git('apps/web/lib/profile/looks.json').toString()); const newData = looksData();
async function spritesAt(data, fromRef) {
  const out = {};
  for (const name of Object.keys(data.sprites)) { const buf = fromRef ? git(`design/spec/moon-core/profile-default/looks/${name}.png`) : `${ROOT}/design/spec/moon-core/profile-default/looks/${name}.png`;
    const { data: px, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); out[name] = { w: info.width, h: info.height, data: new Uint8ClampedArray(px.buffer, px.byteOffset, px.length) }; }
  return out;
}
const oldSprites = await spritesAt(oldData, true), newSprites = await spritesAt(newData, false);
const SWIRL = ANIMALS.filter((a) => newData.anchors[a].swirl);
const TW = 390, CROP = { left: 200, top: 215, width: 620, height: 460 }, TH = Math.round((TW * CROP.height) / CROP.width), LH = 26, BG = '#fbfdf3';
const label = (t, w, h, size = 15) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="6" y="${h - 7}" font-family="sans-serif" font-size="${size}" font-weight="bold" fill="#3a3a3a">${t}</text></svg>`);
const tile = async (r) => sharp(Buffer.from(r.rgba.buffer), { raw: { width: r.w, height: r.h, channels: 4 } }).extract(CROP).resize(TW, TH).png().toBuffer();
const bases = {}; const base = async (a) => (bases[a] ??= await loadAnimal(a));
async function sheet(file, rows, cols) { // rows: [{ text, cells: [{ png, text }] }]
  const comps = []; rows.forEach((row, ri) => row.forEach((c, ci) => { comps.push({ input: c.png, left: ci * TW, top: ri * (TH + LH) + LH }); comps.push({ input: label(c.text, TW, LH), left: ci * TW, top: ri * (TH + LH) }); }));
  await sharp({ create: { width: TW * cols, height: (TH + LH) * rows.length, channels: 3, background: BG } }).composite(comps).jpeg({ quality: 88 }).toFile(`${OUT}/${file}`); console.log(file);
}
for (const colour of (process.env.CLOSE_COLOURS ?? 'sakura,ruri,wakaba').split(',')) {
  const rows = [], rows2 = [], rows3 = [], rows4 = [];
  for (const a of ANIMALS) {
    const b = await base(a);
    const nb = await tile(applyLook(a, colour, 'bold', b, newSprites, newData));
    if (SWIRL.includes(a)) rows.push([{ png: await tile(applyLook(a, colour, 'bold', b, oldSprites, oldData)), text: `${a}-${colour} bold BEFORE` }, { png: nb, text: `${a}-${colour} bold AFTER (swirl)` }]);
    if (newData.anchors[a].paintedLash || a === 'dog') rows3.push([{ png: await tile(applyLook(a, colour, 'normal', b, oldSprites, oldData)), text: `${a}-${colour} normal BEFORE` }, { png: await tile(applyLook(a, colour, 'normal', b, newSprites, newData)), text: `${a}-${colour} normal AFTER` }]);
    rows4.push([{ png: await tile(applyLook(a, colour, 'soft', b, oldSprites, oldData)), text: `${a}-${colour} soft BEFORE` }, { png: await tile(applyLook(a, colour, 'soft', b, newSprites, newData)), text: `${a}-${colour} soft AFTER` }]);
    rows2.push({ png: nb, text: `${a} ${SWIRL.includes(a) ? 'SWIRL' : 'no swirl, no blush'}` });
  }
  await sheet(`swirl-before-after-${colour}.jpg`, rows, 2);
  await sheet(`chosen-vs-not-${colour}.jpg`, [0, 1, 2, 3].map((i) => [rows2.filter((c) => c.png)[i * 2], rows2.filter((c) => c.png)[i * 2 + 1]]), 2);
  await sheet(`normal-before-after-${colour}.jpg`, rows3, 2);
  await sheet(`soft-lashes-${colour}.jpg`, rows4, 2);
}
