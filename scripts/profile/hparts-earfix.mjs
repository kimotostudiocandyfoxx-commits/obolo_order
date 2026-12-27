// P1 ear fit post-pass (free): finds floating ear parts (gap > 3 px to the head / hair / cover silhouette, the QA gate) on the contour bakes and pulls them in by raising the part's `sink` (px along the root ray into the head) in ears/ear-fit.json, up to 5 steps of 6 px.
//   node scripts/profile/hparts-earfix.mjs [human-parts dir] [situations comma list]   (needs the puffy bake; writes ears/ear-fit.json, table 'puffy')
import { readFileSync, writeFileSync } from 'node:fs';
import { makeComposer, EARS } from './hparts-compose.mjs';
import { W, H } from './hparts-lib.mjs';
const [dir0 = 'design/concepts/moon/human-parts', only = ''] = process.argv.slice(2); const bake = process.env.HP_BAKE ?? 'puffy', dir = `${dir0}/${bake}`;   // round 4: HP_BAKE=puffy-mochi fixes the table of the mochi bake
const C = await makeComposer(dir, '.'); const fitF = `${dir0}/ears/ear-fit.json`; const all = JSON.parse(readFileSync(fitF, 'utf8')); const tab = all[bake];
const sits = { bald: {} }; for (const [id, p] of Object.entries(C.catalog.parts)) { const k = id.replace(/^(hair|cover)-/, ''); if (p.slot === 'hair') sits[k] = { hair: { id, c: 3 } }; else if (p.slot === 'cover') sits[k] = { cover: { id, c: 2 } }; }
const want = only ? only.split(',') : Object.keys(sits);
function dist(sil) { const D = new Float32Array(W * H).fill(1e4); for (let i = 0; i < D.length; i++) if (sil[i]) D[i] = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let d = D[i]; if (x > 0) d = Math.min(d, D[i - 1] + 1); if (y > 0) { d = Math.min(d, D[i - W] + 1); if (x > 0) d = Math.min(d, D[i - W - 1] + 1.41); if (x < W - 1) d = Math.min(d, D[i - W + 1] + 1.41); } D[i] = d; } for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let d = D[i]; if (x < W - 1) d = Math.min(d, D[i + 1] + 1); if (y < H - 1) { d = Math.min(d, D[i + W] + 1); if (x < W - 1) d = Math.min(d, D[i + W + 1] + 1.41); if (x > 0) d = Math.min(d, D[i + W - 1] + 1.41); } D[i] = d; } return D; }
let fixed = 0, left = 0;
for (const sit of want) for (const an of EARS) {
  for (let it = 0; it < 6; it++) {
    C.setEarFit(tab); const spec = { skin: 4, robe: 'sky', ears: an, ...sits[sit] }; const tg = await C.earTargets(spec); const info = await C.earDebug(spec); const D = dist(info.sil); let bad = [];
    info.parts.forEach((p, i) => { let mn = 1e4; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.alpha[y * p.w + x] > 200) { const X = x + p.left, Y = y + p.top; if (X >= 0 && Y >= 0 && X < W && Y < H) mn = Math.min(mn, D[Y * W + X]); } if (mn > 3) bad.push(tg[i].k); });
    if (!bad.length) { if (it) fixed++; break; }
    if (it === 5) { left += bad.length; console.log('STILL FLOATING', sit, an, bad); break; }
    const e = ((tab[an] ??= {})[sit] ??= {}); for (const k of bad) { const key = `k${k}`; e[key] = { ...(e[key] ?? {}), sink: (e[key]?.sink ?? 0) + 6 }; }
  }
}
writeFileSync(fitF, JSON.stringify(all, null, 1)); console.log(`ear fix: ${fixed} (animal x situation) fixed, ${left} parts still floating`);
