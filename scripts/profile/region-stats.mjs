// source mean (L, C, h) of every region of every animal -> apps/web/lib/profile/regionStats.json (run after the region maps change)
import { writeFileSync, readFileSync } from 'node:fs';
import { ANIMALS, ROOT, loadAnimal } from './io.mjs';
import { regionStats } from './recolour-core.mjs';
const r4 = (x) => Math.round(x * 10000) / 10000;
// node region-stats.mjs [animal ...]: only those animals are (re)computed, the others are kept from the existing file (the story fox: `region-stats.mjs fox`)
const only = process.argv.slice(2);
const out = only.length ? JSON.parse(readFileSync(`${ROOT}/apps/web/lib/profile/regionStats.json`, 'utf8')) : {};
for (const a of only.length ? only : ANIMALS) {
  const { rgba, w, h, labels } = await loadAnimal(a);
  const st = regionStats(rgba, w, h, labels); const counts = {};
  for (let i = 0; i < labels.length; i++) counts[labels[i]] = (counts[labels[i]] ?? 0) + 1;
  out[a] = { width: w, height: h, regions: {} };
  const names = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
  for (let k = 1; k < 9; k++) if (st[k]) out[a].regions[names[k]] = { L: r4(st[k].L), C: r4(st[k].C), h: r4(st[k].h), px: counts[k] };
}
const fmt = JSON.stringify(out, null, 1).replace(/\{\s+"L": ([^,]+),\s+"C": ([^,]+),\s+"h": ([^,]+),\s+"px": (\d+)\s+\}/g, '{ "L": $1, "C": $2, "h": $3, "px": $4 }') + '\n';
writeFileSync(`${ROOT}/apps/web/lib/profile/regionStats.json`, fmt);
console.log('regionStats.json written', Object.keys(out).join(','));
