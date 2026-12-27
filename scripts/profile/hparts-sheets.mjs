// E1 sheets (round 2): iPhone-portrait friendly (2 columns, 780 px = 390 pt @2x).
//   node scripts/profile/hparts-sheets.mjs <human-parts dir> <out dir> [root] ;  HP_OLD=<checkout of the round-1 commit> adds the before / after sheets
import { makeComposer, SKIN, EARS, ROBES } from './hparts-compose.mjs';
import { sharp } from './hparts-lib.mjs';
const [dir, out, root = '.'] = process.argv.slice(2);
const C = await makeComposer(dir, root);
let seed = 20261227; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); const pick = (a) => a[Math.floor(rnd() * a.length)];
const T = 390, LH = 22;
const HEAD = { left: 32, top: 0, width: 960, height: 840 };
const tileOf = async (comp, spec, label, full = false, crop = HEAD) => {
  const buf = await comp.compose(spec);
  const img = full ? sharp(buf).resize(T, Math.round(T * 1.5)) : sharp(buf).extract(crop).resize(T, Math.round(T * crop.height / crop.width));
  return { img: await img.png().toBuffer(), label, h: full ? Math.round(T * 1.5) : Math.round(T * crop.height / crop.width) };
};
const tile = (spec, label, full = false, crop) => tileOf(C, spec, label, full, crop);
const sheet = async (tiles, file, cols = 2) => {
  const th = Math.max(...tiles.map((t) => t.h)) + LH, rows = Math.ceil(tiles.length / cols);
  const comps = [];
  tiles.forEach((t, i) => { const x = (i % cols) * T, y = Math.floor(i / cols) * th; comps.push({ input: t.img, left: x, top: y }); comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${LH}"><text x="6" y="16" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" fill="#3b2f2a">${t.label}</text></svg>`), left: x, top: y + t.h }); });
  await sharp({ create: { width: T * cols, height: th * rows, channels: 3, background: '#fdfcf6' } }).composite(comps).webp({ quality: 82 }).toFile(`${out}/${file}`);
};
const HAIRS = ['hair-long', 'hair-curls', 'hair-short', 'hair-braids'];
const specStr = (s) => `${s.ears} ${s.hair?.id?.slice(5) ?? s.cover?.id ?? 'bald'}${s.beard ? '+beard' : ''} s${s.skin} h${s.hair?.c ?? '-'} ${s.robe}`;
const times = [];
// 1) 200 random combinations over ALL 12 skin tones: 4 hair x beard/none x hijab/turban/none x 8 ears x 6 hair colours x 8 robes
const HC = [0, 1, 3, 5, 6, 9];
const combos = [];
for (let i = 0; i < 200; i++) {
  const cover = pick([null, null, { id: 'hijab', c: pick([0, 3, 5, 8]) }, { id: 'turban', c: pick([2, 4, 9, 'robe']) }]);
  combos.push({ skin: i % 12, hair: { id: pick(HAIRS), c: pick(HC) }, beard: rnd() < 0.35 ? { id: 'beard-full', c: 'same' } : null, cover, ears: EARS[Math.floor(rnd() * 8)], robe: pick(ROBES) });
}
for (let s = 0; s < (process.env.HP_SKIP_MAIN ? 0 : 10); s++) {
  const tiles = [];
  for (const sp of combos.slice(s * 20, s * 20 + 20)) { const t0 = performance.now(); tiles.push(await tile(sp, specStr(sp))); times.push(performance.now() - t0); }
  await sheet(tiles, `r2-200-${String(s + 1).padStart(2, '0')}.webp`); console.log('sheet', s + 1);
}
// 2) ears: 8 animals x 7 head situations (bald, 4 hair, hijab, turban), 4 sheets of 14, mid skin tones rotating
const V = [{ hair: null, cover: null }, { hair: { id: 'hair-short', c: 1 }, cover: null }, { hair: { id: 'hair-long', c: 3 }, cover: null }, { hair: { id: 'hair-curls', c: 0 }, cover: null }, { hair: { id: 'hair-braids', c: 5 }, cover: null }, { hair: null, cover: { id: 'hijab', c: 2 } }, { hair: null, cover: { id: 'turban', c: 4 } }];
const earTiles = []; let k = 0;
for (const ears of EARS) for (const v of V) { const sp = { skin: [2, 4, 6, 8, 10][k++ % 5], ...v, beard: null, ears, robe: ROBES[k % 8] }; earTiles.push(await tile(sp, specStr(sp))); }
for (let i = 0; i < 4; i++) await sheet(earTiles.slice(i * 14, i * 14 + 14), `r2-ears-${i + 1}.webp`);
// 3) 14 hair colours on the lightest and darkest skin
const hc = [];
for (const skin of [0, 11]) for (let c = 0; c < 14; c++) { const sp = { skin, hair: { id: HAIRS[c % 4], c }, beard: c % 5 === 0 ? { id: 'beard-full', c: 'same' } : null, cover: null, ears: EARS[c % 8], robe: ROBES[c % 8] }; hc.push(await tile(sp, `hair colour ${c} on skin ${skin}`)); }
await sheet(hc.slice(0, 14), 'r2-haircolours-light.webp'); await sheet(hc.slice(14), 'r2-haircolours-dark.webp');
// 4) 12 skin tones (same person), full body
const sk = []; for (let s = 0; s < 12; s++) { const sp = { skin: s, hair: { id: 'hair-short', c: 1 }, beard: null, cover: null, ears: 'dog', robe: 'mint' }; sk.push(await tile(sp, `skin ${s}`, true)); }
await sheet(sk, 'r2-skins-12.webp');
// 5) close-ups at 390 css px (780 px) wide: head + shoulders, pairs
const cl = [
  { skin: 11, hair: { id: 'hair-curls', c: 0 }, beard: null, cover: null, ears: 'koala', robe: 'coral' },
  { skin: 0, hair: { id: 'hair-long', c: 7 }, beard: null, cover: null, ears: 'rabbit', robe: 'fuji' },
  { skin: 7, hair: null, beard: { id: 'beard-full', c: 1 }, cover: { id: 'turban', c: 4 }, ears: 'wolf', robe: 'ruri' },
  { skin: 3, hair: null, beard: null, cover: { id: 'hijab', c: 1 }, ears: 'deer', robe: 'wakaba' },
  { skin: 9, hair: { id: 'hair-braids', c: 10 }, beard: null, cover: null, ears: 'hamster', robe: 'tamago' },
  { skin: 1, hair: { id: 'hair-short', c: 5 }, beard: { id: 'beard-full', c: 'same' }, cover: null, ears: 'sheep', robe: 'sakura' },
  { skin: 5, hair: null, beard: null, cover: null, ears: 'dog', robe: 'sky' },
  { skin: 10, hair: { id: 'hair-short', c: 0 }, beard: null, cover: null, ears: 'cat', robe: 'mint' },
];
const CL = { left: 150, top: 20, width: 724, height: 700 };
for (let i = 0; i < cl.length; i += 2) { const t = []; for (const sp of cl.slice(i, i + 2)) t.push(await tile(sp, specStr(sp), false, CL)); await sheet(t, `r2-closeup-${i / 2 + 1}.webp`); }
const fb = []; for (const sp of cl.slice(0, 4)) fb.push(await tile(sp, specStr(sp), true)); await sheet(fb, 'r2-fullbody.webp');
// 6) before / after (needs HP_OLD = a checkout of the round-1 commit): the worst offenders of round 1, old left / new right
if (process.env.HP_OLD) {
  if (process.env.HP_SKIP_MAIN) console.log('(main sheets skipped)');
  const { makeComposer: makeOld } = await import(`${process.env.HP_OLD}/scripts/profile/hparts-compose.mjs`);
  const O = await makeOld(`${process.env.HP_OLD}/design/concepts/moon/human-parts`, process.env.HP_OLD);
  const worst = [
    { skin: 9, hair: null, beard: null, cover: null, ears: 'dog', robe: 'coral' }, { skin: 11, hair: { id: 'hair-curls', c: 0 }, beard: null, cover: null, ears: 'koala', robe: 'mint' },
    { skin: 7, hair: null, beard: { id: 'beard-full', c: 1 }, cover: { id: 'turban', c: 4 }, ears: 'wolf', robe: 'ruri' }, { skin: 5, hair: null, beard: null, cover: { id: 'hijab', c: 2 }, ears: 'rabbit', robe: 'sakura' },
    { skin: 10, hair: { id: 'hair-short', c: 1 }, beard: null, cover: null, ears: 'hamster', robe: 'sky' }, { skin: 6, hair: null, beard: null, cover: null, ears: 'sheep', robe: 'tamago' },
    { skin: 8, hair: { id: 'hair-long', c: 3 }, beard: null, cover: null, ears: 'deer', robe: 'fuji' }, { skin: 4, hair: { id: 'hair-braids', c: 5 }, beard: null, cover: null, ears: 'cat', robe: 'wakaba' },
  ];
  for (let i = 0; i < worst.length; i += 4) { const t = []; for (const sp of worst.slice(i, i + 4)) { t.push(await tileOf(O, sp, `BEFORE ${specStr(sp)}`)); t.push(await tileOf(C, sp, `AFTER  ${specStr(sp)}`)); } await sheet(t, `r2-before-after-${i / 4 + 1}.webp`); }
  // 3x zoom on the face edge / neck / hands, before and after
  const Z = [{ skin: 9, ears: 'cat', robe: 'sky', hair: null }, { skin: 6, ears: 'cat', robe: 'sky', hair: null }, { skin: 11, ears: 'cat', robe: 'coral', hair: null }];
  const zt = [];
  for (const sp of Z) for (const [comp, nm] of [[O, 'BEFORE'], [C, 'AFTER']]) { const b = await comp.compose(sp); zt.push({ img: await sharp(b).extract({ left: 300, top: 330, width: 430, height: 330 }).resize(T, Math.round(T * 330 / 430), { kernel: 'lanczos3' }).png().toBuffer(), label: `${nm} 2.6x zoom skin ${sp.skin}: glasses rim / cheek / neck`, h: Math.round(T * 330 / 430) }); }
  await sheet(zt, 'r2-zoom-before-after.webp');
}
const warm = []; for (let i = 0; i < 30; i++) { const sp = combos[i]; const t0 = performance.now(); await C.compose(sp); warm.push(performance.now() - t0); }
warm.sort((a, b) => a - b); console.log('warm compose ms: median', warm[15].toFixed(0), 'max', warm[29].toFixed(0));
times.sort((a, b) => a - b); console.log('first-time tile compose ms: median', times[100].toFixed(0), 'max', times[199].toFixed(0));
