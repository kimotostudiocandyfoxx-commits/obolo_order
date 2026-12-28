// Round 3 evidence sheets (iPhone portrait 390x844 first).  node ah_r3sheets.mjs <mode> <outdir> [args]     env AH_PORT (new assets), AH_PORT_OLD (round 2 assets, before/after)
//   hero                       : 8 animals, one style each, 3/4 view, 390x844 @ dsf 3 (native), bust framing                  -> r3-00-iphone-hero.jpg
//   phone <animal>             : allowed styles x [front, 3/4] at dsf 3 (tiles 390x844 = the dsf 3 render shrunk to css px)       -> r3-phone-<animal>.jpg
//   views <animal>             : allowed styles (columns) x front / 3/4 / side / back (rows), 390x844 dsf 1 shrunk to 260 wide        -> r3-views-<animal>.jpg
//   ba                         : before (round 2 assets) / after, the worst offenders, 3/4 close-ups at dsf 2                       -> r3-before-after.jpg
//   colours <animal> <style>   : 16 hair colours (+ tie colour)                                                                   -> r3-colours-<animal>-<style>.jpg
//   frames <animal> <style,..> <n> : turn frames (outdir/f%03d.jpg, styles side by side)
// FRAMING (round 3, one rule for all 8 animals): camera distance = 16.1 x head radius x, camera y = head centre y - 0.17, fov 22 (the head spans ~ 60 % of the width, ears + hair inside; koala is no longer cropped, cat / rabbit match the others).
import { shoot, grid, closeBrowser, sharp } from './ah-shots.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
const [mode, out, ...a] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const FITSRC = readFileSync(new URL('../../apps/web/lib/animal3d-hair/fit.ts', import.meta.url), 'utf8'); const FIT = {};
for (const m of FITSRC.matchAll(/^\s{2}(\w+): \{ c: \[([^\]]+)\], r: \[([^\]]+)\]/gm)) FIT[m[1]] = { c: m[2].split(',').map(Number), r: m[3].split(',').map(Number) };
export const ALL = ['bob', 'fluffy', 'short', 'ahoge', 'twin', 'pony', 'sweep', 'bun', 'braids', 'sidebraid', 'wavy', 'hime', 'afro'];
const NOT = { koala: ALL.filter((s) => !['bob', 'fluffy', 'short', 'hime'].includes(s)), wolf: ['bun'], sheep: ['twin', 'bun', 'afro'], deer: ['bun', 'afro'] };
export const allowed = (an) => ALL.filter((s) => !(NOT[an] ?? []).includes(s));
const cam = (an) => { const f = FIT[an]; return { fov: 22, dist: 16.1 * f.r[0], y: f.c[1] - 0.17, x: f.c[0] }; };
const hairOf = (an, st, colour = 'chestnut') => (an === 'cat' ? { hull: `cat-${st}`, colour, opts: {} } : { hull: `cat-${st}`, colour, opts: { from: 'cat' } });
const ANIMALS = ['cat', 'rabbit', 'dog', 'hamster', 'sheep', 'wolf', 'deer', 'koala'];
const shr = (b, w, h) => sharp(b).resize(w, h).png().toBuffer();
if (mode === 'hero') {
  const spec = [['cat', 'bob'], ['cat', 'twin'], ['dog', 'fluffy'], ['hamster', 'pony'], ['rabbit', 'hime'], ['koala', 'short'], ['sheep', 'wavy'], ['wolf', 'ahoge']]; const tiles = [];
  for (const [an, st] of spec) { const { bufs } = await shoot(an, 390, 844, 3, [{ colour: 'sakura', yaw: 28, hair: hairOf(an, st), ...cam(an) }]); tiles.push(await shr(bufs[0], 585, 1266)); }
  await grid(tiles, 8, 585, 1266, `${out}/r3-00-iphone-hero.jpg`);
}
if (mode === 'phone') {
  const an = a[0]; const sts = allowed(an); const tiles = []; const jobs = []; for (const yaw of [0, 35]) for (const st of sts) jobs.push({ colour: 'sakura', yaw, hair: hairOf(an, st), ...cam(an) });
  const { bufs } = await shoot(an, 390, 844, 3, jobs); for (const b of bufs) tiles.push(await shr(b, 390, 844)); await grid(tiles, sts.length, 390, 844, `${out}/r3-phone-${an}.jpg`);
}
if (mode === 'views') {
  const an = a[0]; const sts = allowed(an); const jobs = []; for (const yaw of [0, 40, 90, 180]) for (const st of sts) jobs.push({ colour: 'sakura', yaw, hair: hairOf(an, st), ...cam(an) });
  const { bufs } = await shoot(an, 390, 844, 1, jobs); const tiles = []; for (const b of bufs) tiles.push(await shr(b, 260, 563)); await grid(tiles, sts.length, 260, 563, `${out}/r3-views-${an}.jpg`);
}
if (mode === 'ba') {
  const spec = [['dog', 'bob'], ['dog', 'fluffy'], ['cat', 'bun'], ['hamster', 'wavy'], ['cat', 'braids'], ['rabbit', 'pony'], ['sheep', 'wavy'], ['cat', 'sweep']]; const rows = [[], []];
  for (const [r, port] of [[0, process.env.AH_PORT_OLD], [1, process.env.AH_PORT]]) { process.env.AH_PORT = port; for (const [an, st] of spec) { const { bufs } = await shoot(an, 390, 844, 2, [{ colour: 'sakura', yaw: 40, hair: hairOf(an, st), ...cam(an), dist: cam(an).dist * 0.62, y: FIT[an].c[1] - 0.02 }]); rows[r].push(await shr(bufs[0], 390, 844)); } }
  await grid([...rows[0], ...rows[1]], spec.length, 390, 844, `${out}/r3-before-after.jpg`);
}
if (mode === 'colours') {
  const [an, st] = a; const COLS = ['cocoa', 'chestnut', 'honey', 'milk', 'ink', 'sakura', 'coral', 'lilac', 'sky', 'mint', 'peach', 'wine', 'silver', 'lemon', 'teal', 'plum'];
  const { bufs } = await shoot(an, 390, 520, 1, COLS.map((c) => ({ colour: 'sakura', yaw: 150, hair: hairOf(an, st, c), ...cam(an), dist: cam(an).dist * 0.7, y: FIT[an].c[1] - 0.04 })));
  await grid(await Promise.all(bufs.map((b) => shr(b, 390, 520))), 8, 390, 520, `${out}/r3-colours-${an}-${st}.jpg`);
}
if (mode === 'frames') {
  const [an, stylesS, nS = '48'] = a; const styles = stylesS.split(','), n = +nS, per = [];
  for (const st of styles) { const jobs = Array.from({ length: n }, (_, i) => ({ colour: 'sakura', yaw: (i * 360) / n, hair: hairOf(an, st), ...cam(an) })); per.push((await shoot(an, 390, 844, 1, jobs)).bufs); }
  for (let i = 0; i < n; i++) await sharp({ create: { width: 390 * styles.length, height: 844, channels: 3, background: '#f3ecd9' } }).composite(per.map((b, k) => ({ input: b[i], left: k * 390, top: 0 }))).jpeg({ quality: 88 }).toFile(`${out}/f${String(i).padStart(3, '0')}.jpg`);
}
await closeBrowser();
