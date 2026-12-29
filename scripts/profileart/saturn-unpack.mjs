// Unpack the Tripo GLBs an saturn run left as base64 in design/concepts/moon/profile-art/spent-saturn-model-<id>.json:  node scripts/profileart/saturn-unpack.mjs <outdir>
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const D = 'design/concepts/moon/profile-art', out = process.argv[2];
mkdirSync(out, { recursive: true });
for (const f of readdirSync(D).filter((x) => /^spent-saturn-model-.*\.json$/.test(x))) {
  const j = JSON.parse(readFileSync(`${D}/${f}`, 'utf8'));
  writeFileSync(`${out}/${j.id}.raw.glb`, Buffer.from(j.glb_base64, 'base64'));
  console.log(j.id, j.bytes, `¥${j.yen}`);
}
