// Sheets for the animal hair experiment (design/spec/moon-core/ANIMAL-HAIR-3D.md). Playwright + software GL, harness = scripts/profileart/ah-harness (bundle + data / data-hair symlinks, see the doc). Not shipped.
//   node scripts/profileart/ah-sheets.mjs <outdir> <what> [args]        env M3D_TOOLS, AH_PORT
//   grid <animal> <hull,hull,..> [from]   : styles (columns) x 4 views (rows), iPhone portrait bust framing 390x844 shrunk                           -> grid-<animal>.jpg
//   close <hullspecs: animal:hull[:from],..> : head close-ups front + 3/4 + side, 390x520                                                              -> close-<tag>.jpg
//   colours <animal> <hull> [from]        : the 10 hair colours, front bust                                                                           -> colours-<animal>-<hull>.jpg
//   phone <animal> <hull> [from]          : iPhone portrait 390x844 dsf 2 front / 3-4 / side / back + 360x780 + 430x932                              -> phone-<animal>-<hull>.jpg
//   turn <animal> <hull> [from]           : 36-frame turn, 390x844                                                                                    -> turn-<animal>-<hull>.mp4
//   methods                                : cat bob: no hair | free procedural | P1 hull | P3 hybrid, head close-ups front / 3-4 / side / back          -> methods-cat-bob.jpg
import { shoot, grid, sharp, closeBrowser } from './ah-shots.mjs';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { execFileSync } from 'node:child_process';
const [out, what, ...a] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const FITX = { cat: -0.05, rabbit: -0.01, dog: -0.045, hamster: 0 };
const COLS = ['cocoa', 'chestnut', 'honey', 'milk', 'ink', 'sakura', 'coral', 'lilac', 'sky', 'mint'];
const hairOf = (hull0, from0, colour = 'chestnut', animal) => { const [hull, f1] = hull0.split('@'); const from = f1 ?? from0; return hairOf2(hull, from, colour, animal); };
const hairOf2 = (hull, from, colour = 'chestnut', animal) => (hull === 'none' ? null : hull.startsWith('proc:') ? { id: hull.slice(5), colour } : { hull, colour, opts: from && from !== animal ? { from } : {} });
const bust = (animal) => ({ dist: 3.0, y: 0.64, fov: 22, x: FITX[animal] ?? 0 }), head = (animal) => ({ dist: 1.5, y: 0.8, fov: 22, x: FITX[animal] ?? 0 });
const label = async (buf, text, w, h) => sharp(buf).resize(w, h).composite([{ input: Buffer.from(`<svg width="${w}" height="22"><rect width="${w}" height="22" fill="#2a2330" opacity="0.75"/><text x="6" y="16" font-family="sans-serif" font-size="13" fill="#fff">${text}</text></svg>`), left: 0, top: 0 }]).png().toBuffer();
if (what === 'grid') {
  const [animal, hulls, from] = a; const tiles = []; const hs = hulls.split(','); const yaws = [0, 45, 90, 180];
  const cols = []; for (const h of hs) { const { bufs } = await shoot(animal, 390, 844, 1, yaws.map((yaw) => ({ colour: 'sakura', yaw, hair: hairOf(h, from, 'chestnut', animal), ...bust(animal) }))); cols.push(await Promise.all(bufs.map((b, i) => (i === 0 ? label(b, h === 'none' ? 'no hair' : h, 390, 844) : sharp(b).png().toBuffer())))); }
  for (let r = 0; r < yaws.length; r++) for (let c = 0; c < hs.length; c++) tiles.push(cols[c][r]);
  await grid(tiles, hs.length, 220, 476, `${out}/grid-${animal}.jpg`);
}
if (what === 'close') {
  const tiles = []; const specs = a[0].split(','); for (const sp of specs) { const [an, h, from] = sp.split(':'); const { bufs } = await shoot(an, 390, 520, 1, [0, 45, 90].map((yaw) => ({ colour: 'sakura', yaw, hair: hairOf(h, from, 'chestnut', an), ...head(an) }))); tiles.push(...(await Promise.all(bufs.map((b, i) => (i === 0 ? label(b, `${an} ${h === 'none' ? 'no hair' : h}${from && from !== an ? ' (from ' + from + ')' : ''}`, 390, 520) : sharp(b).png().toBuffer()))))); }
  await grid(tiles, 3, 390, 520, `${out}/close-${a[1] ?? 'all'}.jpg`);
}
if (what === 'colours') {
  const [animal, h, from] = a; const { bufs } = await shoot(animal, 390, 520, 1, COLS.map((c) => ({ colour: 'sakura', yaw: 20, hair: hairOf(h, from, c, animal), ...head(animal) }))); const t = await Promise.all(bufs.map((b, i) => label(b, COLS[i], 390, 520)));
  await grid(t, 5, 390, 520, `${out}/colours-${animal}-${h}.jpg`);
}
if (what === 'phone') {
  const [animal, h, from] = a; const hair = hairOf(h, from, 'chestnut', animal); const cam = { dist: undefined, y: 0.52 };
  const A = await shoot(animal, 390, 844, 2, [0, 45, 90, 180].map((yaw) => ({ colour: 'sakura', yaw, hair, ...cam }))), B = await shoot(animal, 360, 780, 2, [{ colour: 'sakura', yaw: 0, hair, ...cam }]), C = await shoot(animal, 430, 932, 2, [{ colour: 'sakura', yaw: 0, hair, ...cam }]);
  const tiles = []; for (const b of [...A.bufs, ...B.bufs, ...C.bufs]) tiles.push(await sharp(b).resize({ width: 400 }).png().toBuffer()); const hh = Math.max(...(await Promise.all(tiles.map(async (t) => (await sharp(t).metadata()).height))));
  await sharp({ create: { width: 400 * tiles.length, height: hh, channels: 3, background: '#e8e0c8' } }).composite(tiles.map((t, i) => ({ input: t, left: i * 400, top: 0 }))).jpeg({ quality: 84 }).toFile(`${out}/phone-${animal}-${h}.jpg`);
}
if (what === 'turn') {
  const [animal, h, from] = a; const dir = mkdtempSync(`${tmpdir()}/ahv-`); const N = 36; const { bufs } = await shoot(animal, 390, 844, 1, Array.from({ length: N }, (_, i) => ({ colour: 'sakura', yaw: (i * 360) / N, hair: hairOf(h, from, COLS[Math.floor(i / 9) % 4 === 0 ? 1 : [1, 5, 7, 8][Math.floor(i / 9)]], animal), ...bust(animal) })));
  for (const [i, b] of bufs.entries()) await sharp(b).png().toFile(`${dir}/f${String(i).padStart(3, '0')}.png`); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', `${dir}/f%03d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', `${out}/turn-${animal}-${h}.mp4`]); rmSync(dir, { recursive: true });
}
if (what === 'methods') {
  const cols = [['no hair', null], ['free procedural (bowl)', { id: 'bowl', colour: 'chestnut' }], ['P1 painted hull', { hull: 'cat-bob', colour: 'chestnut' }], ['P3 hybrid (shell + painted)', { hybrid: { id: 'bowl', hull: 'cat-bob' }, colour: 'chestnut', opts: { contrast: 1.4 } }]];
  const per = []; for (const [name, hair] of cols) { const { bufs } = await shoot('cat', 390, 520, 1, [0, 45, 90, 180].map((yaw) => ({ colour: 'sakura', yaw, hair, ...head('cat') }))); per.push(await Promise.all(bufs.map((b, i) => (i === 0 ? label(b, name, 390, 520) : sharp(b).png().toBuffer())))); }
  const tiles = []; for (let r = 0; r < 4; r++) for (let c = 0; c < cols.length; c++) tiles.push(per[c][r]); await grid(tiles, cols.length, 330, 440, `${out}/methods-cat-bob.jpg`);
}
await closeBrowser();
