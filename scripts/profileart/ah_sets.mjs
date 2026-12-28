// Round 4 cap + hair sets: iPhone portrait renders + QA passes.   env AH_PORT
//   node ah_sets.mjs phone <out.jpg> <animal> <yaw,..> <spec,..> [close=1] [dsf=2]
//   node ah_sets.mjs passes <outdir> <animal> <yaw,..> <spec,..>        (-> <outdir>/<key>_<yaw>_{hair,animal,vis,rgb}.png for ah_qa.py)
// spec = <cap kind|->/<mode over|under|set|->/<hair style|->[:hairColour[:capColour]]   e.g. beanie/under/pony   beanie/set/-   -/-/pony (hair only, cat hulls retargeted)
import { shoot, grid, closeBrowser, sharp } from './ah-shots.mjs';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const FITSRC = readFileSync(new URL('../../apps/web/lib/animal3d-hair/fit.ts', import.meta.url), 'utf8'); const FIT = {}; for (const m of FITSRC.matchAll(/^\s{2}(\w+): \{ c: \[([^\]]+)\], r: \[([^\]]+)\]/gm)) FIT[m[1]] = { c: m[2].split(',').map(Number), r: m[3].split(',').map(Number) };
const bustCam = (an) => ({ fov: 22, dist: 16.1 * FIT[an].r[0], y: FIT[an].c[1] - 0.17, x: FIT[an].c[0] });   // same framing rule as ah_r3sheets.mjs
const [mode, out, animal, yawsS, specS, a5 = '1', a6 = '2', a7 = ''] = process.argv.slice(2);
const FITY = { cat: 0.78, rabbit: 0.74, dog: 0.8, hamster: 0.775, sheep: 0.8, wolf: 0.8, deer: 0.85, koala: 0.8 };
const yaws = yawsS.split(',').map(Number);
const parse = (s) => { const [a, hc = 'chestnut', cc = 'sky'] = s.split(':'); const [kind, m, item] = a.split('/'); return { key: a.replaceAll('/', '-'), kind, m, item, hc, cc }; };
const specs = specS.split(',').map(parse);
const hairOf = (sp, qa) => {
  const hc = qa ? '__qa' : sp.hc, cc = qa ? '__qa' : sp.cc; const from = animal === 'cat' ? undefined : 'cat';
  if (sp.kind === '-') return { hull: `cat-${sp.item}`, colour: hc, opts: from ? { from } : {} };
  return { kset: { item: sp.item === '-' ? null : sp.item, colour: hc, cap: { kind: sp.kind, mode: sp.m, colour: cc } } };
};
if (mode === 'phone') {
  const close = a5, dsf = +a6; const jobs = []; for (const sp of specs) for (const yaw of yaws) jobs.push(close === 'bust' ? { colour: 'sakura', yaw, ...bustCam(animal), hair: hairOf(sp, false) } : { colour: 'sakura', yaw, y: close === '1' ? FITY[animal] - 0.02 : 0.52, dist: close === '1' ? 2.0 : undefined, fov: 22, hair: hairOf(sp, false) });
  const { bufs } = await shoot(animal, 390, 844, dsf, jobs); const tw = a7 ? +a7 : 390 * dsf, th = Math.round((tw * 844) / 390); await grid(bufs, jobs.length, tw, th, out);
} else if (mode === 'frames') {
  // frames <outdir> <animal> <n> <specs> : turn frames, specs side by side (bust framing, 390x844)
  mkdirSync(out, { recursive: true }); const n = +yawsS; const per = [];
  for (const sp of specs) { const jobs = Array.from({ length: n }, (_, i) => ({ colour: 'sakura', yaw: (i * 360) / n, ...bustCam(animal), hair: hairOf(sp, false) })); per.push((await shoot(animal, 390, 844, 1, jobs)).bufs); }
  for (let i = 0; i < n; i++) await sharp({ create: { width: 390 * specs.length, height: 844, channels: 3, background: '#f3ecd9' } }).composite(per.map((b, k) => ({ input: b[i], left: k * 390, top: 0 }))).jpeg({ quality: 88 }).toFile(`${out}/f${String(i).padStart(3, '0')}.jpg`);
} else {
  mkdirSync(out, { recursive: true }); const W = 520, H = 520;
  for (const [bgn, bg, only, qa] of [['hair', '#ff00ff', 'hair'], ['animal', '#ff00ff', 'animal'], ['vis', '#ff00ff', undefined, true], ['rgb', '#f3ecd9', undefined]]) {
    const jobs = [], keys = [];
    for (const sp of specs) for (const yaw of yaws) { keys.push(`${sp.key}_${yaw}`); jobs.push({ colour: 'sakura', yaw, y: FITY[animal] + 0.03, dist: 1.9, fov: 14, only, hair: hairOf(sp, qa) }); }
    const { bufs, ears } = await shoot(animal, W, H, 1, jobs, bg);
    for (const [i, b] of bufs.entries()) await sharp(b).png().toFile(`${out}/${keys[i]}_${bgn}.png`);
    if (bgn === 'hair') writeFileSync(`${out}/ears.json`, JSON.stringify(Object.fromEntries(keys.map((k, i) => [k, ears[i]]))));
  }
}
await closeBrowser();
