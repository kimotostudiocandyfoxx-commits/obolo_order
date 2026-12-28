// node passes.mjs <animal> <outdir> <yaws> <hullspec,..> [mode close|phone]  -> outdir/<id>_<yaw>_{hair,animal,rgb}.png   (bg magenta for the mask passes)
import { shoot, closeBrowser, sharp } from './ah-shots.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const [animal, out, yawsS, specS, mode = 'close', fur = 'sakura'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const FITY = { cat: 0.78, rabbit: 0.74, dog: 0.8, hamster: 0.775, sheep: 0.8, wolf: 0.8, deer: 0.85, koala: 0.8 };
const yaws = yawsS.split(',').map(Number);
const specs = specS.split(',').map(s => { const [a, col] = s.split(':'); const [id, from] = a.split('@'); return { id, from, col: col ?? 'chestnut' }; });
const W = 520, H = 520;
for (const [bgn, bg, only, qa] of [['hair', '#ff00ff', 'hair'], ['animal', '#ff00ff', 'animal'], ['vis', '#ff00ff', undefined, true], ['rgb', '#f3ecd9', undefined]]) {
  const jobs = []; const keys = [];
  for (const sp of specs) for (const yaw of yaws) { keys.push(`${sp.id}${sp.from ? '@' + sp.from : ''}_${yaw}`); jobs.push({ colour: fur, yaw, y: FITY[animal] + 0.03, dist: 1.9, fov: 14, only, hair: { hull: sp.id, colour: qa ? '__qa' : sp.col, opts: sp.from ? { from: sp.from } : {} } }); }
  const { bufs, ears: earsAll } = await shoot(animal, W, H, 1, jobs, bg);
  for (const [i, b] of bufs.entries()) await sharp(b).png().toFile(`${out}/${keys[i]}_${bgn}.png`);
  if (bgn === 'hair') writeFileSync(`${out}/ears.json`, JSON.stringify(Object.fromEntries(keys.map((k, i) => [k, earsAll[i]]))));
}
await closeBrowser();
