// Round 3 sheets (iPhone-portrait friendly: 2 columns of 390 pt = 780 px, labelled).  node hparts-sheets3.mjs <human-parts dir> <out dir> [root] ; HP_OLD = checkout of the round-2 commit (current = before)
import { makeComposer, makeHumanComposer, SKIN, EARS, ROBES } from './hparts-compose.mjs';
import { sharp } from './hparts-lib.mjs';
import { LOOKS, LOOK_JA } from './hparts-looks.mjs';
const [dir, out, root = '.'] = process.argv.slice(2); const T = 390, LH = 22;
const N = await makeComposer(dir, root), Pnf = await makeComposer(`${dir}/puffy`, root, { noFit: true }), H = await makeHumanComposer(dir, root);
const O = process.env.HP_OLD ? await (await import(`${process.env.HP_OLD}/scripts/profile/hparts-compose.mjs`)).makeComposer(`${process.env.HP_OLD}/design/concepts/moon/human-parts`, process.env.HP_OLD) : null;
const HEAD = { left: 32, top: 0, width: 960, height: 840 };
const tile = async (comp, spec, label, crop = HEAD, opts) => { const b = await comp.compose(spec, opts); const h = Math.round(T * crop.height / crop.width); return { img: await sharp(b).extract(crop).resize(T, h, { kernel: 'lanczos3' }).png().toBuffer(), label, h }; };
const sheet = async (tiles, file, cols = 2) => {
  const th = Math.max(...tiles.map((t) => t.h)) + LH, rows = Math.ceil(tiles.length / cols), comps = [];
  tiles.forEach((t, i) => { const x = (i % cols) * T, y = Math.floor(i / cols) * th; comps.push({ input: t.img, left: x, top: y }); comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${LH}"><text x="6" y="16" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" fill="#3b2f2a">${t.label}</text></svg>`), left: x, top: y + t.h }); });
  await sharp({ create: { width: T * cols, height: th * rows, channels: 3, background: '#fdfcf6' } }).composite(comps).webp({ quality: 80 }).toFile(`${out}/${file}`); console.log(file);
};
let seed = 20261228; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); const pick = (a) => a[Math.floor(rnd() * a.length)];
const HAIRS = ['hair-long', 'hair-curls', 'hair-short', 'hair-braids'];
const sit = (s) => `${s.ears} ${s.hair?.id?.slice(5) ?? s.cover?.id ?? 'bald'}${s.beard ? '+beard' : ''} s${s.skin}`;
const combos12 = [
  { skin: 3, ears: 'cat', robe: 'sky' }, { skin: 3, ears: 'dog', robe: 'sky', hair: { id: 'hair-short', c: 1 } }, { skin: 5, ears: 'rabbit', robe: 'mint', hair: { id: 'hair-long', c: 3 } }, { skin: 8, ears: 'sheep', robe: 'coral', hair: { id: 'hair-curls', c: 0 } },
  { skin: 2, ears: 'wolf', robe: 'fuji', cover: { id: 'hijab', c: 2 } }, { skin: 6, ears: 'deer', robe: 'sakura', cover: { id: 'turban', c: 4 } }, { skin: 1, ears: 'hamster', robe: 'tamago', hair: { id: 'hair-braids', c: 5 } }, { skin: 10, ears: 'koala', robe: 'ruri', hair: { id: 'hair-short', c: 0 }, beard: { id: 'beard-full', c: 'same' } },
  { skin: 4, ears: 'dog', robe: 'wakaba' }, { skin: 7, ears: 'cat', robe: 'coral', hair: { id: 'hair-curls', c: 2 } }, { skin: 9, ears: 'rabbit', robe: 'sakura', cover: { id: 'hijab', c: 5 } }, { skin: 0, ears: 'wolf', robe: 'sky', hair: { id: 'hair-long', c: 7 } }];
// 1) current / A only / B only / A+B on the same 12 combinations: 4 sheets of 3 combos (12 tiles each)
for (let s = 0; s < 4; s++) { const t = []; for (const sp of combos12.slice(s * 3, s * 3 + 3)) { if (O) t.push(await tile(O, sp, `CURRENT  ${sit(sp)}`)); t.push(await tile(N, sp, `A ears only  ${sit(sp)}`)); t.push(await tile(Pnf, sp, `B puffy only  ${sit(sp)}`)); t.push(await tile(H, { ...sp, contour: 'round' }, `A+B  ${sit(sp)}`)); } await sheet(t, `r3-cmp-${s + 1}.webp`); }
// 2) ear junction zoom (about 3x of the 390 pt layout): left ear, current vs A+B
const Z = { left: 140, top: 60, width: 330, height: 300 };
{ const t = []; for (const sp of [combos12[1], combos12[2], combos12[3], combos12[4]]) { if (O) t.push(await tile(O, sp, `CURRENT ${sit(sp)}`, Z)); t.push(await tile(H, { ...sp, contour: 'round' }, `A+B ${sit(sp)}`, Z)); } await sheet(t, 'r3-zoom-1.webp'); }
{ const t = []; for (const sp of [combos12[5], combos12[6], combos12[10], combos12[7]]) { if (O) t.push(await tile(O, sp, `CURRENT ${sit(sp)}`, Z)); t.push(await tile(H, { ...sp, contour: 'round' }, `A+B ${sit(sp)}`, Z)); } await sheet(t, 'r3-zoom-2.webp'); }
// 3) the animal figure beside the human A+B (bald / short hair), 8 animals, 4 sheets
const ART = { dog: 'final-set12/g12-dog3', cat: 'final-set12/g12-cat', rabbit: 'final-set9/f9-rabbit', sheep: 'final-set12/g12-sheep', wolf: 'final-set9/f9-wolf-R', deer: 'final-set12/g12-deer', hamster: 'final-set12/g15-hamster-H1', koala: 'final-set12/g12-koala' };
const animalTile = async (a) => ({ img: await sharp(`${root}/design/concepts/animal-robe/${ART[a]}.webp`).extract(HEAD).resize(T, Math.round(T * 840 / 960)).png().toBuffer(), label: `${a} (animal art)`, h: Math.round(T * 840 / 960) });
for (let i = 0; i < 4; i++) { const t = []; for (const a of EARS.slice(i * 2, i * 2 + 2)) for (const v of [{}, { hair: { id: 'hair-short', c: 1 } }]) { t.push(await animalTile(a)); t.push(await tile(H, { skin: 4, robe: 'sky', ears: a, contour: 'round', ...v }, `${a} human A+B ${v.hair ? 'short hair' : 'bald'}`)); } await sheet(t, `r3-vs-animals-${i + 1}.webp`); }
// 4) ears: 8 animals x 7 head situations on the round contour (4 sheets of 14)
const V = [{}, { hair: { id: 'hair-short', c: 1 } }, { hair: { id: 'hair-long', c: 3 } }, { hair: { id: 'hair-curls', c: 0 } }, { hair: { id: 'hair-braids', c: 5 } }, { cover: { id: 'hijab', c: 2 } }, { cover: { id: 'turban', c: 4 } }];
{ const t = []; let k = 0; for (const ears of EARS) for (const v of V) { const sp = { skin: [2, 4, 6, 8, 10][k++ % 5], ears, robe: ROBES[k % 8], contour: 'round', ...v }; t.push(await tile(H, sp, sit(sp))); } for (let i = 0; i < 4; i++) await sheet(t.slice(i * 14, i * 14 + 14), `r3-ears-${i + 1}.webp`); }
// 5) contours: round / wide / slim on 6 combinations (3 tiles per combination: 2 columns)
for (let s = 0; s < 3; s++) { const t = []; for (const sp of [combos12[s * 2 + 1], combos12[s * 2 + 2]]) for (const c of ['slim', 'round', 'wide']) t.push(await tile(H, { ...sp, contour: c }, `${c === 'slim' ? 'すっきり slim' : c === 'wide' ? 'ふっくら横広 wide' : 'まる round'}  ${sit(sp)}`)); await sheet(t, `r3-contours-${s + 1}.webp`); }
{ const t = []; for (const sp of [combos12[4], combos12[5], combos12[10]]) for (const c of ['slim', 'round', 'wide']) t.push(await tile(H, { ...sp, contour: c }, `${c}  ${sit(sp)}`, { left: 180, top: 60, width: 660, height: 600 })); await sheet(t, 'r3-contours-covers.webp'); }
// 6) looks: 12 skins x 3 looks (+ none), hair / cover rotating, face crops; 3 sheets of 12 (3 skins x 4)
const LC = { left: 190, top: 80, width: 650, height: 560 };
const lookSpecs = (sk) => [{ hair: null }, { hair: { id: 'hair-short', c: 1 } }, { cover: { id: 'hijab', c: 2 } }, { hair: { id: 'hair-long', c: 3 } }, { cover: { id: 'turban', c: 4 } }, { hair: { id: 'hair-curls', c: 0 } }][sk % 6];
for (let s = 0; s < 4; s++) { const t = []; for (let sk = s * 3; sk < s * 3 + 3; sk++) for (const lk of [undefined, ...LOOKS]) { const sp = { skin: sk, robe: ROBES[sk % 8], ears: EARS[sk % 8], contour: 'round', ...lookSpecs(sk), look: lk }; t.push(await tile(H, sp, `s${sk} ${lk ? LOOK_JA[lk] + ' ' + lk : 'no look'}  ${sit(sp)}`, LC)); } await sheet(t, `r3-looks-${s + 1}.webp`); }
// 7) look close-ups (3x: 330 px of the canvas -> 390 pt)
const CC = { left: 345, top: 300, width: 335, height: 250 };
{ const t = []; for (const sk of [2, 6, 10]) for (const lk of LOOKS) t.push(await tile(H, { skin: sk, robe: 'sky', ears: 'cat', contour: 'round', look: lk }, `3x  s${sk} ${LOOK_JA[lk]}`, CC)); await sheet(t, 'r3-looks-closeup.webp'); }
// 8) ふつう swirl colour: fixed pink vs skin-derived rose vs auto on the 12 skins
{ const t = []; for (let sk = 0; sk < 12; sk++) for (const ch of ['pink', 'rose']) t.push(await tile(H, { skin: sk, robe: 'sky', ears: 'cat', contour: 'round', look: 'normal', cheek: ch }, `s${sk} ふつう swirl ${ch}`, { left: 300, top: 360, width: 430, height: 190 })); await sheet(t, 'r3-swirl-pink-vs-rose.webp'); }
// 9) 100 random combinations (all contours, looks, 12 skins): 5 sheets of 20
for (let s = 0; s < 5; s++) { const t = []; for (let i = 0; i < 20; i++) { const cover = pick([null, null, { id: 'hijab', c: pick([0, 3, 5, 8]) }, { id: 'turban', c: pick([2, 4, 9, 'robe']) }]); const sp = { skin: (s * 20 + i) % 12, hair: { id: pick(HAIRS), c: pick([0, 1, 3, 5, 6, 9]) }, beard: rnd() < 0.3 ? { id: 'beard-full', c: 'same' } : null, cover, ears: EARS[Math.floor(rnd() * 8)], robe: pick(ROBES), contour: pick(['round', 'round', 'wide', 'slim']), look: pick([undefined, 'soft', 'normal', 'bold']) }; t.push(await tile(H, sp, `${sp.contour} ${sp.look ?? '-'} ${sit(sp)}`)); } await sheet(t, `r3-200-${String(s + 1).padStart(2, '0')}.webp`); }
// perf
const warm = []; const sp0 = { skin: 5, robe: 'mint', ears: 'rabbit', hair: { id: 'hair-long', c: 3 }, contour: 'round', look: 'bold' }; await H.compose(sp0); for (let i = 0; i < 15; i++) { const t0 = performance.now(); await H.compose(sp0); warm.push(performance.now() - t0); } warm.sort((a, b) => a - b); console.log('warm compose ms: median', warm[7].toFixed(0), 'max', warm[14].toFixed(0));
