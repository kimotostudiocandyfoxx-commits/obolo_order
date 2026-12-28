// Round 6 budget check of the procedural parts (no GPU, no browser): triangles of every hair / beard / cover on the mochi head. Bundles lib/human3d/parts.ts with esbuild and runs it in node.
//   node scripts/profileart/h3q-budget.mjs   (env H3D_TOOLS = dir with node_modules/{esbuild,three}, default /tmp/claude-0/a3d-tools)
import { createRequire } from 'node:module'; import { writeFileSync, readFileSync } from 'node:fs'; import { resolve, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const T = process.env.H3D_TOOLS || '/tmp/claude-0/a3d-tools', here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..');
const { build } = createRequire(`${T}/`)('esbuild');
const out = `${process.env.TMPDIR || '/tmp'}/h3q-budget.mjs`;
await build({ stdin: { contents: `export * from '${root}/apps/web/lib/human3d/parts'; export { buildSheetExtras } from '${root}/apps/web/lib/human3d/hair3d'; export { MeshBuf } from '${root}/apps/web/lib/human3d/geom';`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, nodePaths: [`${T}/node_modules`], alias: { '@': `${root}/apps/web` }, logLevel: 'error' });
const m = await import(out); const head = m.headOf('mochi', JSON.parse(readFileSync(`${root}/apps/web/public/human3d/headmap.json`, 'utf8')));
const robe = { L: 0.8, C: 0.12, h: 20 }; let worst = 0, bad = 0;
const row = (name, spec) => { const r = m.buildHairBeardCover(head, { hair: null, beard: null, cover: null, ...spec }, robe); const ok = r.tris <= 3000; if (!ok) bad++; worst = Math.max(worst, r.tris); console.log(`${ok ? 'ok ' : 'OVER'} ${name.padEnd(18)} ${String(r.tris).padStart(5)} tris`); };
for (const id of m.HAIR_IDS_ALL) row(`hair-${id}`, { hair: { id, c: 1 } });
for (const id of m.BEARD_IDS) row(`beard-${id}`, { beard: { id, c: 1 } });
for (const id of m.COVER_IDS) row(id, { cover: { id, c: 'robe' } });
{ const r = m.buildHairBeardCover(head, { hair: { id: 'long', c: 1 }, beard: { id: 'full', c: 'same' }, cover: null }, robe); console.log(`info long + full beard ${r.tris} tris (combined parts draw, 1 draw call)`); }
// round 7: the sheet hairs (public/human3d/hair/*.json + .png atlas): <= 3000 triangles, 1024 x 1024 RGB atlas, json < 150 KB
import { existsSync, statSync } from 'node:fs';
{ const dir = `${root}/apps/web/public/human3d/hair`, idx = existsSync(`${dir}/index.json`) ? JSON.parse(readFileSync(`${dir}/index.json`, 'utf8')) : {};
  for (const [style, asset] of Object.entries(idx)) { const a = JSON.parse(readFileSync(`${dir}/${asset}.json`, 'utf8')), png = readFileSync(`${dir}/${asset}.png`), w = png.readUInt32BE(16), h = png.readUInt32BE(20), ct = png[25];
    const ex = new m.MeshBuf(); m.buildSheetExtras(ex, head, style, [0.4, 0.3, 0.2]); const tris = a.idx.length / 3 + ex.tris /* round 8: hull + back cap + temples + face-framing locks (one geometry, one draw) */, ok = tris <= 3000 && w === 1024 && h === 1024 && ct === 2 && statSync(`${dir}/${asset}.json`).size < 150_000 && a.crownQ >= 1.04 && a.crownQ <= 1.3; if (!ok) bad++; worst = Math.max(worst, tris);
    console.log(`${ok ? 'ok ' : 'OVER'} sheet-${style.padEnd(11)} ${String(tris).padStart(5)} tris (hull ${a.idx.length / 3} + extras ${ex.tris}), atlas ${w}x${h} colour type ${ct}, crownQ ${a.crownQ}`); } }
console.log(`worst single part ${worst} tris; ${bad ? bad + ' over the 3000 budget' : 'all within the 3000 budget'}`); process.exit(bad ? 1 : 0);
