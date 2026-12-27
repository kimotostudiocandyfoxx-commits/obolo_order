// E1 sheets: iPhone-portrait friendly (2 columns, 780 px = 390 pt @2x). node scripts/profile/hparts-sheets.mjs <human-parts dir> <out dir> [root]
import { makeComposer, SKIN, HAIR, EARS, ROBES } from './hparts-compose.mjs';
import { sharp } from './hparts-lib.mjs';
const [dir, out, root = '.'] = process.argv.slice(2);
const C = await makeComposer(dir, root);
let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); const pick = (a) => a[Math.floor(rnd() * a.length)];
const T = 390, LH = 22;
const HEAD = { left: 112, top: 0, width: 800, height: 800 };
const tile = async (spec, label, full = false) => {
  const buf = await C.compose(spec);
  const img = full ? sharp(buf).resize(T, Math.round(T * 1.5)) : sharp(buf).extract(HEAD).resize(T, T);
  return { img: await img.png().toBuffer(), label, h: full ? Math.round(T * 1.5) : T };
};
const sheet = async (tiles, file, cols = 2) => {
  const th = Math.max(...tiles.map((t) => t.h)) + LH, rows = Math.ceil(tiles.length / cols);
  const comps = [];
  tiles.forEach((t, i) => { const x = (i % cols) * T, y = Math.floor(i / cols) * th; comps.push({ input: t.img, left: x, top: y }); comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${LH}"><text x="6" y="16" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" fill="#3b2f2a">${t.label}</text></svg>`), left: x, top: y + t.h }); });
  await sharp({ create: { width: T * cols, height: th * rows, channels: 3, background: '#fdfcf6' } }).composite(comps).webp({ quality: 82 }).toFile(`${out}/${file}`);
};
const HAIRS = ['hair-long', 'hair-curls', 'hair-short', 'hair-braids'];
const specStr = (s) => `${s.ears} ${s.hair?.id?.slice(5) ?? s.cover?.id ?? 'bald'}${s.beard ? '+beard' : ''} s${s.skin} h${s.hair?.c ?? '-'} ${s.robe}`;
const times = [];
// 1) 200 random combinations: 4 hair x 3 skin x beard/none x hijab/turban/none x 8 ears x 3 hair colours
const SK = [0, 5, 11], HC = [1, 3, 9]; // darkest-hair / chestnut / white
const combos = [];
for (let i = 0; i < 200; i++) {
  const cover = pick([null, null, { id: 'hijab', c: pick([0, 3, 5, 8]) }, { id: 'turban', c: pick([2, 4, 9, 'robe']) }]);
  combos.push({ skin: pick(SK), hair: { id: pick(HAIRS), c: pick(HC) }, beard: rnd() < 0.35 ? { id: 'beard-full', c: 'same' } : null, cover, ears: pick(EARS), robe: pick(ROBES) });
}
for (let s = 0; s < 10; s++) {
  const tiles = [];
  for (const sp of combos.slice(s * 20, s * 20 + 20)) { const t0 = performance.now(); tiles.push(await tile(sp, specStr(sp))); times.push(performance.now() - t0); }
  await sheet(tiles, `e1-200-${String(s + 1).padStart(2, '0')}.webp`); console.log('sheet', s + 1);
}
// 2) ears on the risky covers (bald / afro / hijab / turban x 8 ears), mid skin
const earTiles = [];
for (const ears of EARS) for (const v of [{ hair: null, cover: null }, { hair: { id: 'hair-curls', c: 1 }, cover: null }, { hair: null, cover: { id: 'hijab', c: 2 } }, { hair: null, cover: { id: 'turban', c: 4 } }]) { const sp = { skin: 4, ...v, beard: null, ears, robe: 'sky' }; earTiles.push(await tile(sp, specStr(sp))); }
await sheet(earTiles.slice(0, 16), 'e1-ears-1.webp'); await sheet(earTiles.slice(16), 'e1-ears-2.webp');
// 3) 14 hair colours on the lightest and darkest skin (4 hair styles rotating)
const hc = [];
for (const skin of [0, 11]) for (let c = 0; c < 14; c++) { const sp = { skin, hair: { id: HAIRS[c % 4], c }, beard: c % 5 === 0 ? { id: 'beard-full', c: 'same' } : null, cover: null, ears: EARS[c % 8], robe: ROBES[c % 8] }; hc.push(await tile(sp, `hair colour ${c} on skin ${skin}`)); }
await sheet(hc.slice(0, 14), 'e1-haircolours-light.webp'); await sheet(hc.slice(14), 'e1-haircolours-dark.webp');
// 4) 12 skin tones (same person)
const sk = []; for (let s = 0; s < 12; s++) { const sp = { skin: s, hair: { id: 'hair-short', c: 1 }, beard: null, cover: null, ears: 'dog', robe: 'mint' }; sk.push(await tile(sp, `skin ${s}`, true)); }
await sheet(sk, 'e1-skins-12.webp');
// 5) close-ups at 390 css px (780 px) wide: a few characters, head + shoulders, one column pairs
const cl = [
  { skin: 11, hair: { id: 'hair-curls', c: 0 }, beard: null, cover: null, ears: 'koala', robe: 'coral' },
  { skin: 0, hair: { id: 'hair-long', c: 7 }, beard: null, cover: null, ears: 'rabbit', robe: 'fuji' },
  { skin: 7, hair: null, beard: { id: 'beard-full', c: 1 }, cover: { id: 'turban', c: 4 }, ears: 'wolf', robe: 'ruri' },
  { skin: 3, hair: null, beard: null, cover: { id: 'hijab', c: 1 }, ears: 'deer', robe: 'wakaba' },
  { skin: 9, hair: { id: 'hair-braids', c: 10 }, beard: null, cover: null, ears: 'hamster', robe: 'tamago' },
  { skin: 1, hair: { id: 'hair-short', c: 5 }, beard: { id: 'beard-full', c: 'same' }, cover: null, ears: 'sheep', robe: 'sakura' },
];
for (let i = 0; i < cl.length; i += 2) {
  const t = []; for (const sp of cl.slice(i, i + 2)) { const b = await C.compose(sp); t.push({ img: await sharp(b).extract({ left: 150, top: 20, width: 724, height: 700 }).resize(T, Math.round(T * 700 / 724)).png().toBuffer(), label: specStr(sp), h: Math.round(T * 700 / 724) }); }
  await sheet(t, `e1-closeup-${i / 2 + 1}.webp`);
}
// full-body strip for 4 people
const fb = []; for (const sp of cl.slice(0, 4)) fb.push(await tile(sp, specStr(sp), true)); await sheet(fb, 'e1-fullbody.webp');
// timing: warm compose of 30 random specs (everything cached) vs cold
const warm = []; for (let i = 0; i < 30; i++) { const sp = combos[i]; const t0 = performance.now(); await C.compose(sp); warm.push(performance.now() - t0); }
warm.sort((a, b) => a - b); console.log('warm compose ms: median', warm[15].toFixed(0), 'max', warm[29].toFixed(0));
console.log('first-time tile compose ms: median', times.sort((a, b) => a - b)[100].toFixed(0), 'max', times[199].toFixed(0));
