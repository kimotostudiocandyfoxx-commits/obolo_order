#!/usr/bin/env node
/**
 * The before / after page for the client's OK (design/spec/README.md §7): after a screen test run, every screen whose
 * picture changed is shown as 「前（いまの正解）」「後（今回）」「ちがい」 side by side, with a list on top.
 *
 *   node apps/web/scripts/visual-report.mjs [--results apps/web/e2e/.results] [--out design/visual/report]
 *
 * Reads Playwright's output (<test dir>/<name>-expected.png / -actual.png / -diff.png). Writes index.html and the
 * pictures next to it; prints how many screens changed (0 = nothing to approve, and the out folder is emptied).
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const results = arg('results', 'apps/web/e2e/.results');
const out = arg('out', 'design/visual/report');

const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)])) : []);
const files = walk(results);
const actual = files.filter((f) => f.endsWith('-actual.png'));

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const rows = [];
for (const a of actual) {
  const name = basename(a).replace(/-actual\.png$/, '');
  const dir = a.slice(0, -basename(a).length);
  const e = join(dir, `${name}-expected.png`);
  const d = join(dir, `${name}-diff.png`);
  const row = { name, before: null, after: `${name}-after.png`, diff: null };
  copyFileSync(a, join(out, row.after));
  if (existsSync(e)) copyFileSync(e, join(out, (row.before = `${name}-before.png`)));
  if (existsSync(d)) copyFileSync(d, join(out, (row.diff = `${name}-diff.png`)));
  rows.push(row);
}
rows.sort((x, y) => x.name.localeCompare(y.name));

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cell = (src, label) => `<figure><figcaption>${label}</figcaption>${src ? `<img loading="lazy" src="${esc(src)}" alt="${label}">` : '<div class="none">新しい画面（前はない）</div>'}</figure>`;
const run = process.env.GITHUB_RUN_ID ? `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : '';
const html = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>画面の変化</title>
<style>
:root{--bg:#0d0c14;--fg:#f1eee6;--mute:#a39f95;--line:#2b2838;--hi:#f0c86a}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 system-ui,-apple-system,"Hiragino Sans",sans-serif;padding:16px}
h1{font-size:20px;margin:0 0 4px}p{color:var(--mute);margin:0 0 12px}
ul{columns:2;padding-left:18px;color:var(--mute)}a{color:var(--hi)}
section{border-top:1px solid var(--line);padding:16px 0}
h2{font-size:16px;margin:0 0 8px}
.row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
figure{margin:0}figcaption{font-size:12px;color:var(--mute)}
img{width:100%;height:auto;border:1px solid var(--line);border-radius:6px;background:#000}
.none{aspect-ratio:390/844;display:grid;place-items:center;border:1px dashed var(--line);border-radius:6px;color:var(--mute);font-size:12px}
</style></head><body>
<h1>画面の変化：${rows.length} 画面</h1>
<p>左が今の正解、まん中が今回の画面、右が違う所（赤）。OK なら「正解を作り直す」を実行します。${run ? ` <a href="${run}">実行の記録</a>` : ''}</p>
<ul>${rows.map((r) => `<li><a href="#${esc(r.name)}">${esc(r.name)}</a></li>`).join('')}</ul>
${rows.map((r) => `<section id="${esc(r.name)}"><h2>${esc(r.name)}</h2><div class="row">${cell(r.before, '前（今の正解）')}${cell(r.after, '後（今回）')}${cell(r.diff, 'ちがい')}</div></section>`).join('\n')}
</body></html>
`;
if (rows.length) writeFileSync(join(out, 'index.html'), html);
else rmSync(out, { recursive: true, force: true });
console.log(`${rows.length} screen(s) changed${rows.length ? ` → ${relative(process.cwd(), join(out, 'index.html'))}` : ''}`);
