// Hand run of apps/web/lib/animal3d/assets.test.ts (no vitest needed):  node scripts/profileart/a3d-assetcheck.mjs [dir]
import { existsSync, readFileSync, statSync } from 'node:fs';
const DIR = process.argv[2] ?? new URL('../../apps/web/public/animal3d', import.meta.url).pathname;
const ANIMALS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'], LOOKS = ['soft', 'normal', 'bold'], REGIONS = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
let bad = 0; const fail = (m) => { bad++; console.log('FAIL', m); };
for (const a of ANIMALS) {
  for (const f of ['glb', 'maskA.png', 'maskB.png', 'maskC.png', 'stats.json', 'looks.json']) if (!existsSync(`${DIR}/${a}.${f}`)) fail(`${a}.${f} missing`);
  if (statSync(`${DIR}/${a}.glb`).size >= 900_000) fail(`${a}.glb too big`);
  for (const f of ['maskA.png', 'maskB.png', 'maskC.png', ...LOOKS.map((l) => `look-${l}.A.png`)]) if (readFileSync(`${DIR}/${a}.${f}`)[25] !== 2) fail(`${a}.${f} colour type ${readFileSync(`${DIR}/${a}.${f}`)[25]}`);
  const st = JSON.parse(readFileSync(`${DIR}/${a}.stats.json`, 'utf8')).stats;
  for (const r of ['robe', 'trim', 'boot']) if (!st[r]) fail(`${a} region ${r}`);
  for (const [n, s] of Object.entries(st)) if (!REGIONS.includes(n) || !(s.L > 0 && s.L < 1 && s.C >= 0 && s.texels > 100)) fail(`${a} stat ${n}`);
  const lk = JSON.parse(readFileSync(`${DIR}/${a}.looks.json`, 'utf8')).looks;
  for (const l of LOOKS) { if (!lk[l]) fail(`${a} look ${l}`); else if (!existsSync(`${DIR}/${a}.look-${l}.A.png`) || (lk[l].tint && !existsSync(`${DIR}/${a}.look-${l}.B.png`))) fail(`${a} look ${l} files`); }
}
console.log(bad ? `${bad} FAILED` : `asset check OK (${ANIMALS.length} animals)`); process.exit(bad ? 1 : 0);
