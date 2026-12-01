#!/usr/bin/env node
/**
 * Look gacha prototype: every painted look (every painted look in design/look-lab/gacha/ but the sample photos and references) into the shared
 * design/cut-mask-queue.json as gacha-<id>, so .github/workflows/cut-masks.yml makes the background-removal model's mask
 * (art/cut-masks/gacha-<id>.png, $0.0006 each) and gacha-sheets.py cuts model-first like the app (M-R370).
 * The model race's pictures (design/look-lab/models/<slug>/<id>.jpg) go in as gacha-m-<slug>-<id>.
 * A picture painted again: its mask is deleted here so it is made again.  node scripts/look-lab/gacha-masks.mjs [id …]
 */
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';

const Q = 'design/cut-mask-queue.json';
const SRC = 'design/look-lab/gacha';
const MODELS = 'design/look-lab/models';
const q = JSON.parse(readFileSync(Q, 'utf8'));
const again = new Set(process.argv.slice(2));
for (const id of again) rmSync(`art/cut-masks/gacha-${id}.png`, { force: true });
const have = new Set(q.items.map((x) => x.name));
let n = 0;
const add = (name, src) => {
  if (have.has(name)) return;
  q.items.push({ name, src });
  have.add(name);
  n++;
};
for (const f of readdirSync(SRC).sort()) if (/^(?!photo-|ref-)[a-z0-9]+-.*\.jpg$/.test(f)) add(`gacha-${f.slice(0, -4)}`, `${SRC}/${f}`);
if (existsSync(MODELS))
  for (const slug of readdirSync(MODELS).sort()) {
    if (!statSync(`${MODELS}/${slug}`).isDirectory()) continue;
    for (const f of readdirSync(`${MODELS}/${slug}`).sort()) if (/\.jpg$/.test(f)) add(`gacha-m-${slug}-${f.slice(0, -4)}`, `${MODELS}/${slug}/${f}`);
  }
writeFileSync(Q, JSON.stringify(q, null, 1) + '\n');
console.log(`${n} added, ${again.size} to make again; ${existsSync('art/cut-masks') ? readdirSync('art/cut-masks').filter((f) => f.startsWith('gacha-')).length : 0} gacha masks now`);
