// Hand run of apps/web/lib/animal3d/assets.test.ts (no vitest needed):  node scripts/profileart/a3d-assetcheck.mjs [dir]
import { existsSync, readFileSync, statSync } from 'node:fs';
const DIR = process.argv[2] ?? new URL('../../apps/web/public/animal3d', import.meta.url).pathname;
const ANIMALS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala', ...['fox'].filter((c) => existsSync(`${DIR}/${c}.glb`))] /* fox = story character, checked once its model exists */, LOOKS = ['soft', 'normal', 'bold'], REGIONS = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
let bad = 0; const fail = (m) => { bad++; console.log('FAIL', m); };
for (const a of ANIMALS) {
  for (const f of ['glb', 'maskA.png', 'maskB.png', 'maskC.png', 'stats.json', 'looks.json']) if (!existsSync(`${DIR}/${a}.${f}`)) fail(`${a}.${f} missing`);
  if (statSync(`${DIR}/${a}.glb`).size >= 900_000) fail(`${a}.glb too big`);
  { const b = readFileSync(`${DIR}/${a}.glb`); const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); // rigged (scripts/profileart/rig): one skin, 27 joints, JOINTS_0 / WEIGHTS_0, one mesh, one material
    if (j.skins?.length !== 1 || j.skins[0].joints.length !== 27) fail(`${a} skin`); if (j.meshes.length !== 1 || j.materials.length !== 1) fail(`${a} mesh / material count`); const at = j.meshes[0].primitives[0].attributes; if (at.JOINTS_0 === undefined || at.WEIGHTS_0 === undefined) fail(`${a} skin attributes`); }
  for (const f of ['maskA.png', 'maskB.png', 'maskC.png', ...LOOKS.map((l) => `look-${l}.A.png`)]) if (readFileSync(`${DIR}/${a}.${f}`)[25] !== 2) fail(`${a}.${f} colour type ${readFileSync(`${DIR}/${a}.${f}`)[25]}`);
  const st = JSON.parse(readFileSync(`${DIR}/${a}.stats.json`, 'utf8')).stats;
  for (const r of ['robe', 'trim', 'boot']) if (!st[r]) fail(`${a} region ${r}`);
  for (const [n, s] of Object.entries(st)) if (!REGIONS.includes(n) || !(s.L > 0 && s.L < 1 && s.C >= 0 && s.texels > 100)) fail(`${a} stat ${n}`);
  const lk = JSON.parse(readFileSync(`${DIR}/${a}.looks.json`, 'utf8')).looks;
  for (const l of LOOKS) { if (!lk[l]) fail(`${a} look ${l}`); else if (!existsSync(`${DIR}/${a}.look-${l}.A.png`) || (lk[l].tint && !existsSync(`${DIR}/${a}.look-${l}.B.png`))) fail(`${a} look ${l} files`); }
}
console.log(bad ? `${bad} FAILED` : `asset check OK (${ANIMALS.length} animals)`); process.exit(bad ? 1 : 0);
