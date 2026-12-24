// QA sheets for the looks.  M3D_TOOLS=<dir with sharp> node scripts/profile/looks-sheets.mjs [outDir]  (default design/spec/moon-core/profile-default/qa-looks)
//   closeups-<colour>-<a>.jpg : head close-ups, 4 animals x 3 looks (ふんわり / ふつう / きりっと) for two colours
//   contact-64x3.jpg          : all 8 animals x 8 colours x 3 looks (three 8x8 blocks), low-res heads
import { mkdirSync } from 'node:fs';
import { ANIMALS, COLOURS, ROOT, loadAnimal, sharp, statsArray, tintsFor } from './io.mjs';
import { recolourPixels } from './recolour-core.mjs';
import { LOOK_IDS, LOOK_JA, compositePlacements, placementsFor } from './looks-core.mjs';
import { loadSprites, looksData } from './looks.mjs';

const OUT = process.argv[2] ?? `${ROOT}/design/spec/moon-core/profile-default/qa-looks`; mkdirSync(OUT, { recursive: true });
const BG = '#fbfdf3'; const D = looksData(); const sprites = await loadSprites();
const NAMES = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
const CLOSE = ['sakura', 'ruri', 'wakaba']; const CL_COLOURS = process.env.CLOSE_COLOURS ? process.env.CLOSE_COLOURS.split(',') : CLOSE;
const closeCrop = { left: 150, top: 90, width: 720, height: 640 };
const contactCrop = { left: 150, top: 90, width: 720, height: 640 };
const label = (t, w, h, size) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="6" y="${h - 6}" font-family="sans-serif" font-size="${size}" font-weight="bold" fill="#3a3a3a">${t}</text></svg>`);
const png = (rgba, w, h, crop, tw, th) => sharp(Buffer.from(rgba.buffer), { raw: { width: w, height: h, channels: 4 } }).extract(crop).resize(tw, th).png().toBuffer();

const close = {}; const contact = {}; // contact[look][animal][colour] = png buffer
for (const l of LOOK_IDS) contact[l] = {};
for (const animal of ANIMALS) {
  const base = await loadAnimal(animal); for (const l of LOOK_IDS) contact[l][animal] = {};
  for (const colour of COLOURS) {
    const tints = tintsFor(animal, colour); const byName = {}; NAMES.forEach((n, i) => { if (tints[i]) byName[n] = tints[i]; });
    const rec = recolourPixels(base.rgba, base.w, base.h, base.labels, statsArray(animal), tints);
    for (const look of LOOK_IDS) {
      const px = compositePlacements(rec, base.w, base.h, placementsFor(D.anchors[animal], D.looks[look]), sprites, D.ppu, byName);
      contact[look][animal][colour] = await png(px, base.w, base.h, contactCrop, 130, 116);
      if (CL_COLOURS.includes(colour)) (close[`${colour}|${animal}|${look}`] = await png(px, base.w, base.h, closeCrop, 330, 293));
    }
  }
  console.log('done', animal);
}
// close-ups: per colour, 2 sheets of 4 animals (rows) x 3 looks (columns)
const TW = 330, TH = 293, LH = 26;
for (const colour of CL_COLOURS) for (let g = 0; g < 2; g++) {
  const list = ANIMALS.slice(g * 4, g * 4 + 4); const comps = [];
  list.forEach((a, ri) => LOOK_IDS.forEach((l, ci) => {
    comps.push({ input: close[`${colour}|${a}|${l}`], left: ci * TW, top: ri * (TH + LH) + LH });
    comps.push({ input: label(`${a}-${colour} ${LOOK_JA[l]} (${l})`, TW, LH, 16), left: ci * TW, top: ri * (TH + LH) });
  }));
  await sharp({ create: { width: TW * 3, height: (TH + LH) * 4, channels: 3, background: BG } }).composite(comps).jpeg({ quality: 86 }).toFile(`${OUT}/closeups-${colour}-${g ? 'wolf-koala' : 'dog-sheep'}.jpg`);
}
// contact: three 8x8 blocks (rows = animals, columns = colours)
const CW = 130, CH = 116, HEAD = 24, GAP = 14; const BW = CW * 8, BH = CH * 8 + HEAD; const comps = [];
LOOK_IDS.forEach((l, bi) => {
  const x0 = bi * (BW + GAP); comps.push({ input: label(`${LOOK_JA[l]} (${l})`, BW, HEAD, 18), left: x0, top: 0 });
  ANIMALS.forEach((a, ri) => COLOURS.forEach((c, ci) => comps.push({ input: contact[l][a][c], left: x0 + ci * CW, top: HEAD + ri * CH })));
});
await sharp({ create: { width: BW * 3 + GAP * 2, height: BH, channels: 3, background: BG } }).composite(comps).jpeg({ quality: 82 }).toFile(`${OUT}/contact-64x3.jpg`);
console.log('sheets in', OUT);
