// P1 catalogue sheets (iPhone portrait: 2 columns of 390 pt = 780 px, labelled).  node hparts-sheets-p1.mjs <human-parts dir> <out dir> [root]
import { makeHumanComposer, SKIN, EARS, ROBES, HAIR } from './hparts-compose.mjs';
import { sharp } from './hparts-lib.mjs';
import { LOOKS, LOOK_JA } from './hparts-looks.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
const [dir, out, root = '.'] = process.argv.slice(2); mkdirSync(out, { recursive: true }); const T = 390, LH = 22;
const H = await makeHumanComposer(dir, root); const cat = JSON.parse(readFileSync(`${dir}/puffy/catalog.json`, 'utf8')); const P = cat.parts;
const ids = (slot) => Object.keys(P).filter((k) => P[k].slot === slot);
const HEAD = { left: 32, top: 40, width: 960, height: 800 };
const lbl = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const tile = async (spec, label, crop = HEAD) => { const b = await H.compose({ contour: 'round', robe: 'sky', ...spec }); const h = Math.round(T * crop.height / crop.width); return { img: await sharp(b).extract(crop).resize(T, h, { kernel: 'lanczos3' }).png().toBuffer(), label, h }; };
const sheet = async (tiles, file, cols = 2) => {
  const th = Math.max(...tiles.map((t) => t.h)) + LH, rows = Math.ceil(tiles.length / cols), comps = [];
  tiles.forEach((t, i) => { const x = (i % cols) * T, y = Math.floor(i / cols) * th; comps.push({ input: t.img, left: x, top: y }); comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${LH}"><text x="6" y="16" font-family="sans-serif" font-size="13" fill="#333">${lbl(t.label)}</text></svg>`), left: x, top: y + t.h }); });
  await sharp({ create: { width: T * cols, height: th * rows, channels: 3, background: '#fdfcf6' } }).composite(comps).webp({ quality: 80 }).toFile(`${out}/${file}`); console.log(file);
};
let seed = 20261229; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); const pick = (a) => a[Math.floor(rnd() * a.length)];
const chunks = (a, n) => { const r = []; for (let i = 0; i < a.length; i += n) r.push(a.slice(i, i + n)); return r; };
const TONES = [2, 5, 9, 11, 7, 3];
// 1) all hairstyles, 10 per sheet (skin / colour / ears rotate)
let k = 0; const hairs = ids('hair');
for (const [n, c] of chunks(hairs, 10).entries()) { const t = []; for (const id of c) { k++; t.push(await tile({ skin: TONES[k % 6], ears: EARS[k % 8], hair: { id, c: [1, 2, 0, 3, 5, 8][k % 6] } }, id.slice(5) + `  ${EARS[k % 8]}`)); } await sheet(t, `p1-hair-${n + 1}.webp`); }
// 2) beards (with a short hair so it reads as a person) + coverings
k = 0; { const t = []; for (const id of ids('beard')) { k++; t.push(await tile({ skin: TONES[k % 6], ears: EARS[(k + 3) % 8], hair: k % 2 ? null : { id: 'hair-short', c: 1 }, beard: { id, c: 'same' } }, id.slice(6) + `  ${EARS[(k + 3) % 8]}`)); } await sheet(t, 'p1-beards.webp'); }
k = 0; { const t = []; for (const id of ids('cover')) { k++; t.push(await tile({ skin: TONES[k % 6], ears: EARS[(k + 1) % 8], cover: { id, c: [5, 8, 4, 2, 0, 9][k % 6] }, hair: P[id].hidesHair === false ? { id: 'hair-wavy', c: 1 } : null }, id.replace('cover-', '') + `  ${EARS[(k + 1) % 8]}`)); } await sheet(t, 'p1-covers.webp'); }
// 3) skin marks: each on 3 tones
{ const t = []; for (const id of ids('mark')) for (const sk of [1, 6, 10]) t.push(await tile({ skin: sk, ears: 'cat', marks: [{ id }] }, `${id.slice(5)}  tone ${sk}`)); await sheet(t.slice(0, 8), 'p1-marks-1.webp'); await sheet(t.slice(8), 'p1-marks-2.webp'); }
// 4) 150 random combinations (12 skins, 3 contours, 3 looks, 8 ears, 14 hair colours, all part kinds)
const covers = ids('cover'), beards = ids('beard');
const rand = () => { const cover = rnd() < 0.3 ? pick(covers) : null, hair = pick(hairs); const sp = { skin: Math.floor(rnd() * 12), robe: pick(ROBES), ears: pick(EARS), contour: pick(['round', 'wide', 'slim']), look: pick([undefined, 'soft', 'normal', 'bold']) };
  if (cover) sp.cover = { id: cover, c: pick([0, 3, 5, 8, 9, 'robe']) }; if (!cover || P[cover].hidesHair === false) sp.hair = { id: hair, c: Math.floor(rnd() * 14) }; if (rnd() < 0.3) sp.beard = { id: pick(beards), c: rnd() < 0.5 ? 'same' : Math.floor(rnd() * 14) }; if (rnd() < 0.25) sp.marks = [{ id: pick(ids('mark')) }]; return sp; };
const sit = (s) => `${s.ears} ${(s.cover?.id ?? s.hair?.id ?? 'bald').replace(/^(hair|cover)-/, '')}${s.beard ? '+' + s.beard.id.slice(6) : ''} s${s.skin} ${s.contour[0]}${s.look ? ' ' + s.look : ''}`;
for (let s = 0; s < 8; s++) { const t = []; for (let i = 0; i < 20 && s * 20 + i < 150; i++) { const sp = rand(); t.push(await tile(sp, sit(sp), { left: 140, top: 60, width: 740, height: 620 })); } await sheet(t, `p1-150-${String(s + 1).padStart(2, '0')}.webp`); }
// 5) close-ups (3x) of the hard cases
const CC = { left: 200, top: 60, width: 620, height: 520 };
{ const t = []; for (const [i, id] of ['hair-locs', 'hair-boxbraids', 'hair-twists', 'hair-puffs', 'hair-cornrows', 'hair-bun'].entries()) t.push(await tile({ skin: [9, 7, 10, 8, 11, 4][i], ears: EARS[i], hair: { id, c: 1 } }, `close ${id.slice(5)}`, CC)); await sheet(t, 'p1-closeup-hair.webp'); }
{ const t = []; for (const [i, id] of ['cover-beanie', 'cover-beret', 'cover-bandana', 'cover-skullcap', 'cover-headband', 'cover-cap'].entries()) t.push(await tile({ skin: [5, 9, 3, 7, 10, 2][i], ears: EARS[(i + 2) % 8], cover: { id, c: [5, 8, 4, 2, 0, 9][i] }, hair: P[id]?.hidesHair === false ? { id: 'hair-bob', c: 1 } : null }, `close ${id.slice(6)}`, CC)); await sheet(t, 'p1-closeup-covers.webp'); }
{ const t = []; for (const [i, id] of beards.entries()) t.push(await tile({ skin: [5, 9, 3, 7, 10, 2, 6, 8][i % 8], ears: 'dog', beard: { id, c: 'same' } }, `close ${id.slice(6)}`, { left: 260, top: 300, width: 500, height: 330 })); await sheet(t.slice(0, 8), 'p1-closeup-beards.webp'); }
