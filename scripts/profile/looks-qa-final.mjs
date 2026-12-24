// QA sheets for the cheek / lash clean-up + swirl round (iPhone-portrait width tiles: 390 px).
//   M3D_TOOLS=<dir with sharp> node scripts/profile/looks-qa-final.mjs [outDir]
//   all3-<colour>.jpg       : 8 animals (rows) x 3 looks (ふんわり / ふつう / きりっと), whole face tiles
//   swirl-wolf-<colour>.jpg : the wolf's own painted cheek swirl (crop of the art) next to each swirl animal's きりっと swirl (and the ふつう round one), 2x zoom
//   zoom2x-<colour>.jpg     : 2x zoom of the left cheek + outer lens corner of every animal, ふつう (blush off, lashes off, stripes off) and きりっと, to look for ghosts / lash roots / frame nicks
import { mkdirSync } from 'node:fs';
import { ANIMALS, ROOT, SOURCES, loadAnimal, sharp } from './io.mjs';
import { LOOK_IDS, LOOK_JA } from './looks-core.mjs';
import { applyLook, loadSprites, looksData } from './looks.mjs';

const OUT = process.argv[2] ?? `${ROOT}/design/spec/moon-core/profile-default/qa-looks`; mkdirSync(OUT, { recursive: true });
const D = looksData(); const sprites = await loadSprites(); const BG = '#fbfdf3'; const LH = 26;
const FACE = { left: 200, top: 215, width: 620, height: 460 }, TW = 390, TH = Math.round((TW * FACE.height) / FACE.width);
const label = (t, w, h, size = 15) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="6" y="${h - 7}" font-family="sans-serif" font-size="${size}" font-weight="bold" fill="#3a3a3a">${t}</text></svg>`);
const raw = (r) => sharp(Buffer.from(r.rgba.buffer, r.rgba.byteOffset, r.rgba.length), { raw: { width: r.w, height: r.h, channels: 4 } });
const bases = {}; const base = async (a) => (bases[a] ??= await loadAnimal(a));
for (const colour of (process.env.CLOSE_COLOURS ?? 'sakura,ruri,wakaba').split(',')) {
  const rend = {}; for (const a of ANIMALS) for (const l of LOOK_IDS) rend[`${a}|${l}`] = applyLook(a, colour, l, await base(a), sprites, D);
  // all 3 looks, 8 animals
  { const comps = []; const tiles = [];
    for (const [ri, a] of ANIMALS.entries()) for (const [ci, l] of LOOK_IDS.entries()) tiles.push({ ri, ci, input: await raw(rend[`${a}|${l}`]).extract(FACE).resize(TW, TH).png().toBuffer(), text: `${a}-${colour} ${LOOK_JA[l]} (${l})` });
    for (const t of tiles) { comps.push({ input: t.input, left: t.ci * TW, top: t.ri * (TH + LH) + LH }); comps.push({ input: label(t.text, TW, LH, 16), left: t.ci * TW, top: t.ri * (TH + LH) }); }
    await sharp({ create: { width: TW * 3, height: (TH + LH) * 8, channels: 3, background: BG } }).composite(comps).jpeg({ quality: 86 }).toFile(`${OUT}/all3-${colour}.jpg`); console.log(`all3-${colour}.jpg`); }
  // wolf swirl vs animals' swirls (2x zoom, 240 px per tile = 120 px of art)
  { const wolf = await base('wolf'); const wolfRec = applyLook('wolf', colour, 'normal', wolf, sprites, D); const S = 240, C = 120;
    const cell = async (r, cx, cy) => raw(r).extract({ left: Math.round(cx - C / 2), top: Math.round(cy - C / 2), width: C, height: C }).resize(S, S, { kernel: 'lanczos3' }).png().toBuffer();
    const tiles = [{ input: await cell(wolfRec, 352, 478), text: `wolf ${colour} (painted)` }];
    for (const a of ANIMALS.filter((x) => D.anchors[x].swirl)) { const an = D.anchors[a]; const c = an.blush[0]; const cx = c.cx, cy = c.cy + (an.swirlDy ?? 0) * an.r;
      tiles.push({ input: await cell(rend[`${a}|bold`], cx, cy), text: `${a} bold (wolf-style)` }); tiles.push({ input: await cell(rend[`${a}|normal`], cx, cy), text: `${a} normal (round)` }); }
    const cols = 4, rows = Math.ceil(tiles.length / cols); const comps = []; tiles.forEach((t, i) => { comps.push({ input: t.input, left: (i % cols) * S, top: Math.floor(i / cols) * (S + LH) + LH }); comps.push({ input: label(t.text, S, LH, 13), left: (i % cols) * S, top: Math.floor(i / cols) * (S + LH) }); });
    await sharp({ create: { width: S * cols, height: (S + LH) * rows, channels: 3, background: BG } }).composite(comps).jpeg({ quality: 88 }).toFile(`${OUT}/swirl-wolf-${colour}.jpg`); console.log(`swirl-wolf-${colour}.jpg`); }
  // 2x zoom of cheek + outer lens corner
  { const S = 300, CW = 150, CH = 150; const comps = []; let n = 0;
    for (const a of ANIMALS) { const an = D.anchors[a]; for (const l of ['normal', 'bold']) { const bl = an.blush?.[0] ?? { cx: an.lensL.cx - 0.9 * an.r, cy: an.lensL.cy + 1.7 * an.r }; const cx = (bl.cx + an.lensL.cx) / 2 - 10, cy = (bl.cy + an.lensL.cy) / 2 - 10;
      const input = await raw(rend[`${a}|${l}`]).extract({ left: Math.max(0, Math.round(cx - CW / 2)), top: Math.max(0, Math.round(cy - CH / 2)), width: CW, height: CH }).resize(S, S, { kernel: 'lanczos3' }).png().toBuffer();
      const col = n % 4, row = Math.floor(n / 4); comps.push({ input, left: col * S, top: row * (S + LH) + LH }); comps.push({ input: label(`${a} ${l}`, S, LH, 14), left: col * S, top: row * (S + LH) }); n++; } }
    await sharp({ create: { width: S * 4, height: (S + LH) * 4, channels: 3, background: BG } }).composite(comps).jpeg({ quality: 88 }).toFile(`${OUT}/zoom2x-${colour}.jpg`); console.log(`zoom2x-${colour}.jpg`); }
}
