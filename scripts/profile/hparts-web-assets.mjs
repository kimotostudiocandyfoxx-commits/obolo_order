// Human maker: derive the WEB assets + catalog from design/concepts/moon/human-parts (the design source stays untouched).
//   M3D_TOOLS=<dir with node_modules/sharp> node scripts/profile/hparts-web-assets.mjs        (run from the repo root)
// Output (apps/web/public/profile-human/, ~3.6 MB in the repo; a first use downloads ~0.4 MB, every part is lazy):
//   catalog.json                      the derived catalog (below)
//   <contour>/base.webp, base.region.png, glasses.webp, parts/<id>.webp   (contour = round | wide | slim, the three baked heads)
//   ears/<animal>.<k>.webp + .lab.png (the 8 animals' ear parts, shared by every contour; label 4 = the inside that takes the member colour)
// catalog.json: { v, canvas, lists:{hair,beard,cover,mark}, parts:{id:{slot,ja,hidesHair?,earSit,mark?}}, contours:{id:{ja,dir,head,glasses,anchor,parts:{id:{o,s}}}}, ears:{meta,fit} }
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync } from 'node:fs';
import { loadLooks } from './hparts-looks.mjs';
const SRC = 'design/concepts/moon/human-parts', OUT = 'apps/web/public/profile-human';
const J = (p) => JSON.parse(readFileSync(p, 'utf8'));
const top = J(`${SRC}/catalog.json`);
const CONTOUR_JA = { round: 'まる', wide: 'ふっくら', slim: 'すっきり' };
const cp = (a, b) => { mkdirSync(b.replace(/\/[^/]+$/, ''), { recursive: true }); copyFileSync(a, b); };
const lists = { hair: [], beard: [], cover: [], mark: [] };
const parts = {};
const contours = {};
const fit = J(`${SRC}/ears/ear-fit.json`).puffy;
for (const [id, c] of Object.entries(top.contours.ids)) {
  const dir = `${SRC}/${c.dir}`, cat = J(`${dir}/catalog.json`);
  const g = J(`${dir}/glasses.meta.json`);
  cp(`${dir}/base.webp`, `${OUT}/${id}/base.webp`); cp(`${dir}/base.region.png`, `${OUT}/${id}/base.region.png`); cp(`${dir}/glasses.webp`, `${OUT}/${id}/glasses.webp`);
  const L = await loadLooks('.', dir);
  const r = (v) => Math.round(v * 100) / 100;
  const anchor = { lensL: { cx: r(L.anchor.lensL.cx), cy: r(L.anchor.lensL.cy) }, lensR: { cx: r(L.anchor.lensR.cx), cy: r(L.anchor.lensR.cy) }, r: r(L.anchor.r), blush: L.anchor.blush.map((b) => ({ cx: r(b.cx), cy: r(b.cy), r: r(b.r) })), swirl: true };
  const cp2 = {};
  for (const [pid, p] of Object.entries(cat.parts)) {
    if (!['hair', 'beard', 'cover', 'mark'].includes(p.slot)) continue;
    cp(`${dir}/parts/${p.file}`, `${OUT}/${id}/parts/${p.file}`);
    cp2[pid] = { o: p.offset, s: p.size };
    if (!parts[pid]) {
      parts[pid] = { slot: p.slot, ja: p.label.ja, en: p.label.en, ...(p.earSit ? { earSit: p.earSit } : {}), ...(p.hidesHair === false ? { hidesHair: false } : {}), ...(p.slot === 'mark' ? { mark: { kind: p.kind, k: p.k, tint: p.tint } } : {}) };
      lists[p.slot].push(pid);
    }
  }
  contours[id] = { ja: CONTOUR_JA[id], dir: id, head: cat.head, glasses: { o: g.offset, s: g.size }, anchor, parts: cp2 };
}
for (const k of Object.keys(lists)) lists[k].sort();
const earMeta = J(`${SRC}/ears/ears.meta.json`);
for (const f of readdirSync(`${SRC}/ears`)) if (/\.(webp|lab\.png)$/.test(f)) cp(`${SRC}/ears/${f}`, `${OUT}/ears/${f}`);
const catalog = { v: 1, canvas: [1024, 1536], lists, parts, contours, ears: { meta: earMeta, fit } };
writeFileSync(`${OUT}/catalog.json`, JSON.stringify(catalog));
console.log('catalog', JSON.stringify(catalog).length, 'bytes;', Object.keys(parts).length, 'parts;', lists.hair.length, 'hair', lists.beard.length, 'beard', lists.cover.length, 'cover', lists.mark.length, 'mark');
