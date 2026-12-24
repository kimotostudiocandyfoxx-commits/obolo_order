// 64-combo QA: recolours every (animal, colour), writes iPhone-sized sheets + a metrics table (low contrast / fur clash / muddy flags).
//   M3D_TOOLS=<dir with sharp> node scripts/profile/qa-sheets.mjs [outDir]   (default design/spec/moon-core/profile-default/qa)
// Sheets: qa-overview-64.jpg (8 animals x 8 colours), qa-<a>-<b>.jpg (2 animals x 8 colours as 4x4, one per pair), qa-metrics.json, qa-metrics.md. Full images are NOT kept.
import { mkdirSync, writeFileSync } from 'node:fs';
import { ANIMALS, COLOURS, ROOT, loadAnimal, sharp } from './io.mjs';
import { recolourAnimal } from './recolour.mjs';
import { rgbToOklab } from './recolour-core.mjs';

const OUT = process.argv[2] ?? `${ROOT}/design/spec/moon-core/profile-default/qa`;
mkdirSync(OUT, { recursive: true });
const BG = '#fbfdf3';
const hueOf = (a, b) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
const dh = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

const tiles = {}; const metrics = [];
for (const animal of ANIMALS) {
  const base = await loadAnimal(animal);
  // fur reference: saturated fixed pixels of the head (not background, not the dark glasses), else all fixed head pixels
  const fur = { n: 0, L: 0, a: 0, b: 0 };
  for (let y = 120; y < 560; y++) for (let x = 150; x < 880; x++) {
    const p = y * base.w + x; if (base.labels[p]) continue;
    const [L, a, b] = rgbToOklab(base.rgba[p * 4], base.rgba[p * 4 + 1], base.rgba[p * 4 + 2]);
    if (L > 0.97 || L < 0.45 || Math.hypot(a, b) < 0.05) continue;
    fur.n++; fur.L += L; fur.a += a; fur.b += b;
  }
  const furC = fur.n > 500 ? { L: fur.L / fur.n, C: Math.hypot(fur.a / fur.n, fur.b / fur.n), h: hueOf(fur.a, fur.b) } : null;
  for (const colour of COLOURS) {
    const r = await recolourAnimal(animal, colour, base);
    // robe mean after recolour
    let n = 0, sL = 0, sa = 0, sb = 0;
    for (let p = 0; p < base.labels.length; p++) if (base.labels[p] === 1) { const [L, a, b] = rgbToOklab(r.rgba[p * 4], r.rgba[p * 4 + 1], r.rgba[p * 4 + 2]); n++; sL += L; sa += a; sb += b; }
    const robe = { L: sL / n, a: sa / n, b: sb / n }; robe.C = Math.hypot(robe.a, robe.b); robe.h = hueOf(robe.a, robe.b);
    const bg = rgbToOklab(251, 253, 243);
    const dBg = Math.hypot(robe.L - bg[0], robe.a - bg[1], robe.b - bg[2]);
    const flags = [];
    if (dBg < 0.13) flags.push(`low contrast with the background (dE ${dBg.toFixed(2)})`);
    if (furC && furC.C > 0.07 && dh(furC.h, robe.h) < 30 && Math.abs(furC.L - robe.L) < 0.14) flags.push(`robe merges with the fur (hue ${Math.round(robe.h)} vs ${Math.round(furC.h)}, dL ${(robe.L - furC.L).toFixed(2)})`);
    if (robe.C < 0.05 && robe.L < 0.8) flags.push('muddy / greyish robe');
    metrics.push({ animal, colour, robe: { L: +robe.L.toFixed(3), C: +robe.C.toFixed(3), h: Math.round(robe.h) }, dBg: +dBg.toFixed(3), flags });
    tiles[`${animal}-${colour}`] = await sharp(Buffer.from(r.rgba.buffer, r.rgba.byteOffset, r.rgba.length), { raw: { width: r.w, height: r.h, channels: 4 } }).resize({ width: 600 }).png().toBuffer();
  }
}

const label = (txt, w, h, size = 22, anchor = 'start', x = 6) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="${x}" y="${h - 6}" font-family="sans-serif" font-size="${size}" font-weight="bold" fill="#3a3a3a" text-anchor="${anchor}">${txt}</text></svg>`);
const flagged = new Set(metrics.filter((m) => m.flags.length).map((m) => `${m.animal}-${m.colour}`));
async function sheet(file, animals, cols, tw) {
  const th = Math.round(tw * 1.5), lh = 26; const rowsPerAnimal = Math.ceil(8 / cols);
  const W = tw * cols, H = (th + lh) * rowsPerAnimal * animals.length;
  const comps = [];
  for (let ai = 0; ai < animals.length; ai++) for (let ci = 0; ci < 8; ci++) {
    const id = `${animals[ai]}-${COLOURS[ci]}`; const col = ci % cols, row = ai * rowsPerAnimal + Math.floor(ci / cols);
    comps.push({ input: await sharp(tiles[id]).resize(tw, th).png().toBuffer(), left: col * tw, top: row * (th + lh) + lh });
    comps.push({ input: label(`${id}${flagged.has(id) ? ' !' : ''}`, tw, lh, Math.round(tw / 13)), left: col * tw, top: row * (th + lh) });
  }
  await sharp({ create: { width: W, height: H, channels: 3, background: BG } }).composite(comps).jpeg({ quality: 82 }).toFile(`${OUT}/${file}`);
}
await sheet('qa-overview-64.jpg', ANIMALS, 8, 190);
// overview is animals as rows: 8 animals x (8 colours in one row)
for (let i = 0; i < ANIMALS.length; i += 2) await sheet(`qa-${ANIMALS[i]}-${ANIMALS[i + 1]}.jpg`, [ANIMALS[i], ANIMALS[i + 1]], 4, 300);
writeFileSync(`${OUT}/qa-metrics.json`, JSON.stringify(metrics, null, 1) + '\n');
let md = '| combo | robe L / C / h | dE bg | flags |\n|---|---|---|---|\n';
for (const m of metrics) md += `| ${m.animal}-${m.colour} | ${m.robe.L} / ${m.robe.C} / ${m.robe.h} | ${m.dBg} | ${m.flags.join('; ') || '-'} |\n`;
writeFileSync(`${OUT}/qa-metrics.md`, md);
console.log(`QA written to ${OUT}; flagged: ${[...flagged].join(', ') || 'none'}`);
