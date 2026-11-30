#!/usr/bin/env node
/**
 * Look gacha prototype: every painted look (A / B / C, design/look-lab/gacha/{a,b,c}-*.jpg) into the shared
 * design/cut-mask-queue.json as gacha-<id>, so .github/workflows/cut-masks.yml makes the background-removal model's mask
 * (art/cut-masks/gacha-<id>.png, $0.0006 each) and gacha-sheets.py cuts model-first like the app (M-R370).
 * A picture painted again: its mask is deleted here so it is made again.  node scripts/look-lab/gacha-masks.mjs [id …]
 */
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const Q = 'design/cut-mask-queue.json';
const SRC = 'design/look-lab/gacha';
const q = JSON.parse(readFileSync(Q, 'utf8'));
const again = new Set(process.argv.slice(2));
for (const id of again) rmSync(`art/cut-masks/gacha-${id}.png`, { force: true });
const have = new Set(q.items.map((x) => x.name));
let n = 0;
for (const f of readdirSync(SRC).sort()) {
  if (!/^[abc]-.*\.jpg$/.test(f)) continue;
  const name = `gacha-${f.slice(0, -4)}`;
  if (have.has(name)) continue;
  q.items.push({ name, src: `${SRC}/${f}` });
  n++;
}
writeFileSync(Q, JSON.stringify(q, null, 1) + '\n');
console.log(`${n} added, ${again.size} to make again; ${existsSync('art/cut-masks') ? readdirSync('art/cut-masks').filter((f) => f.startsWith('gacha-')).length : 0} gacha masks now`);
