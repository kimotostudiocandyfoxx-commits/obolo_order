// round 5: ear table tuning for the cells the exhaustive rule check (hparts-r4-verify.mjs) still reports (a dangling foot > 40 px, floating): per cell a small grid of (sink, trim, dx) on top of the current entry, scored with the same rule cost as hparts-r4-earpick.mjs (floating 1e5, hidden root < 120 px, dangling px x 0.5) + a small move prior; the best variant replaces the entry when it is clearly better.
//   M3D_TOOLS=... node scripts/profile/hparts-r5-danglefix.mjs <bake key, e.g. mochi> <verify.json from hparts-r4-verify.mjs>
import { readFileSync, writeFileSync } from 'node:fs';
import { makeComposer } from './hparts-compose.mjs'; import { W, H } from './hparts-lib.mjs'; import { situations } from './hparts-r4-lib.mjs';
const [cn, verF] = process.argv.slice(2); const D0 = 'design/concepts/moon/human-parts', fitF = `${D0}/ears/ear-fit.json`, key = `puffy-${cn}`;
const all = JSON.parse(readFileSync(fitF, 'utf8')); const A = JSON.parse(JSON.stringify(all[key])); const C = await makeComposer(`${D0}/puffy-${cn}`, '.');
const V = JSON.parse(readFileSync(verF, 'utf8')); const bad = V.cells.filter((c) => c.floating > 0 || c.dangling > 40 || (c.hiddenMin !== null && c.hiddenMin < 120));
const S = situations(C.catalog); const seen = new Set(); const todo = []; for (const c of bad) { const k = `${c.ear}/${c.sit}`; if (!seen.has(k)) { seen.add(k); todo.push(c); } }
function chamfer(sil) { const D = new Float32Array(W * H); for (let i = 0; i < D.length; i++) D[i] = sil[i] ? 0 : 1e4; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let d = D[i]; if (x > 0) d = Math.min(d, D[i - 1] + 1); if (y > 0) { d = Math.min(d, D[i - W] + 1); if (x > 0) d = Math.min(d, D[i - W - 1] + 1.41); if (x < W - 1) d = Math.min(d, D[i - W + 1] + 1.41); } D[i] = d; } for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let d = D[i]; if (x < W - 1) d = Math.min(d, D[i + 1] + 1); if (y < H - 1) { d = Math.min(d, D[i + W] + 1); if (x < W - 1) d = Math.min(d, D[i + W + 1] + 1.41); if (x > 0) d = Math.min(d, D[i + W - 1] + 1.41); } D[i] = d; } return D; }
const cost = async (tab, an, s) => { C.setEarFit(tab); const info = await C.earDebug({ skin: 4, robe: 'sky', ears: an, ...s.spec }); const Dm = chamfer(info.sil); let c = 0;
  for (const p of info.parts) { let mn = 1e4, hid = 0, low = -1; const px = []; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.alpha[y * p.w + x] > 200) { const X = x + p.left, Y = y + p.top; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = Y * W + X; mn = Math.min(mn, Dm[q]); if (info.sil[q]) hid++; else { px.push(q); if (Dm[q] <= 2) low = Math.max(low, Y); } }
    if (mn > 3) c += 1e5; if (p.w * p.h >= 6000) { c += Math.max(0, 120 - hid) * 3; let d = 0; for (const q of px) if (((q / W) | 0) > low + 8) d++; c += d * 0.5; } }
  return c; };
for (const c of todo) {
  const s = S.find((x) => x.key === c.sit); if (!s) continue; const E = A[c.ear]?.[c.sit] ?? { all: {} }; const keys = ['all', 'L', 'R'].filter((k) => E[k]); if (!keys.length) keys.push('all');
  const cur = await cost(A, c.ear, s); let best = { c: cur, entry: E, v: 'keep' };
  for (const sink of [0, 8, 16, 24, 34, 46]) for (const trim of [30, 50, 70, 90]) for (const dx of [-8, 0, 8]) for (const rot of [0, 4]) {
    const ent = JSON.parse(JSON.stringify(E)); for (const k of keys) { ent[k] = { ...(ent[k] ?? {}), sink, trim, trimRamp: 12, dx: (ent[k]?.dx ?? 0) + dx, rot: (ent[k]?.rot ?? 0) + rot }; if (!sink) delete ent[k].sink; }
    const T2 = JSON.parse(JSON.stringify(A)); (T2[c.ear] ??= {})[c.sit] = ent; const v = await cost(T2, c.ear, s) + 0.05 * (sink + Math.abs(dx) * 3 + rot * 5 + (trim - 30) * 0.2);
    if (v < best.c) best = { c: v, entry: ent, v: `sink ${sink} trim ${trim} dx ${dx} rot ${rot}` };
  }
  console.log(`${c.ear}/${c.sit}: ${cur.toFixed(0)} -> ${best.c.toFixed(0)} (${best.v})`);
  if (best.c + 5 < cur) (A[c.ear] ??= {})[c.sit] = best.entry;
}
all[key] = A; writeFileSync(fitF, JSON.stringify(all, null, 1)); console.log('written', fitF);
