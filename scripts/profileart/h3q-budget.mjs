// Round 6 budget check of the procedural parts (no GPU, no browser): triangles of every hair / beard / cover on the mochi head. Bundles lib/human3d/parts.ts with esbuild and runs it in node.
//   node scripts/profileart/h3q-budget.mjs   (env H3D_TOOLS = dir with node_modules/{esbuild,three}, default /tmp/claude-0/a3d-tools)
import { createRequire } from 'node:module'; import { writeFileSync, readFileSync } from 'node:fs'; import { resolve, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const T = process.env.H3D_TOOLS || '/tmp/claude-0/a3d-tools', here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..');
const { build } = createRequire(`${T}/`)('esbuild');
const out = `${process.env.TMPDIR || '/tmp'}/h3q-budget.mjs`;
await build({ stdin: { contents: `export * from '${root}/apps/web/lib/human3d/parts';`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, nodePaths: [`${T}/node_modules`], alias: { '@': `${root}/apps/web` }, logLevel: 'error' });
const m = await import(out); const head = m.headOf('mochi', JSON.parse(readFileSync(`${root}/apps/web/public/human3d/headmap.json`, 'utf8')));
const robe = { L: 0.8, C: 0.12, h: 20 }; let worst = 0, bad = 0;
const row = (name, spec) => { const r = m.buildHairBeardCover(head, { hair: null, beard: null, cover: null, ...spec }, robe); const ok = r.tris <= 1600; if (!ok) bad++; worst = Math.max(worst, r.tris); console.log(`${ok ? 'ok ' : 'OVER'} ${name.padEnd(18)} ${String(r.tris).padStart(5)} tris`); };
for (const id of m.HAIR_IDS) row(`hair-${id}`, { hair: { id, c: 1 } });
for (const id of m.BEARD_IDS) row(`beard-${id}`, { beard: { id, c: 1 } });
for (const id of m.COVER_IDS) row(id, { cover: { id, c: 'robe' } });
{ const r = m.buildHairBeardCover(head, { hair: { id: 'long', c: 1 }, beard: { id: 'full', c: 'same' }, cover: null }, robe); console.log(`info long + full beard ${r.tris} tris (combined parts draw, 1 draw call)`); }
console.log(`worst single part ${worst} tris; ${bad ? bad + ' over the 1600 budget' : 'all within the 1600 budget'}`); process.exit(bad ? 1 : 0);
