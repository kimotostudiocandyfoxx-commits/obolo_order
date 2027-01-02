// env RIG_SRC = dir of the unskinned glbs (default public/animal3d), RIG_MASKS = dir of <a>.maskA/B/C.png (default = RIG_SRC or public/animal3d). T / A source body: fits.json entry with `bind` (skeleton.mjs), e.g. wolfT.
// Rig the 8 animal models:  node build.mjs <outdir> [animals]   reads public/animal3d/<a>.glb (unskinned) -> <outdir>/<a>.glb (skinned, same mesh / uv / material / texture)
import { mkdirSync, readFileSync, existsSync, copyFileSync } from 'node:fs';
import { readGlb, writeGlb } from './glb.mjs'; import { ANIMALS, STORY, DATA, regionLabels, attachAlbedo } from './mesh.mjs'; import { buildSkin, uncut } from './sleevecut.mjs'; import { BONE_INDEX } from './skeleton.mjs'; import { bonesOf, weightFit } from './skeleton.mjs'; import { computeWeights } from './weights.mjs';
// sole slab (a3d-soles.mjs, material.extras.sole = {u, v, yc}): every vertex below the cut copies the weights of the nearest wall-ring vertex (same xz), so the sole is a rigid slab that follows its boot
function soleWeights(m, joints, weights) {
  const S = m.material.extras?.sole; if (!S) return; const n = m.position.length / 3; const P = m.position, U = m.uv; const isPatch = (i) => (Math.abs(U[i * 2] - S.u) < 2e-5 && Math.abs(U[i * 2 + 1] - S.v) < 2e-5) || (S.u2 !== undefined && Math.abs(U[i * 2] - S.u2) < 2e-5 && Math.abs(U[i * 2 + 1] - S.v2) < 2e-5); const ring = [];
  for (let i = 0; i < n; i++) if (isPatch(i) && Math.abs(P[i * 3 + 1] - S.yc) < 1e-6) ring.push(i);
  for (let i = 0; i < n; i++) if (isPatch(i) && P[i * 3 + 1] < S.yc - 1e-6) { let b = -1, bd = 1e9; for (const r of ring) { const d = (P[r * 3] - P[i * 3]) ** 2 + (P[r * 3 + 2] - P[i * 3 + 2]) ** 2; if (d < bd) { bd = d; b = r; } } for (let k = 0; k < 4; k++) { joints[i * 4 + k] = joints[b * 4 + k]; weights[i * 4 + k] = weights[b * 4 + k]; } }
}
// fox: the extra tails of a3d-tails8.mjs (material.extras.tails8 = { v0, tubes: [end vertex of each tube], roots, tips }) share the three tail bones: weight by the position along the root -> tip line (hips 0, tail1 1/3, tail2 2/3, tail3 1)
function tails8Weights(m, joints, weights) {
  const T = m.material.extras?.tails8; if (!T) return; const stops = ['hips', 'tail1', 'tail2', 'tail3'].map((n) => BONE_INDEX[n]); let a = T.v0;
  T.tubes.forEach((end, ti) => { const R = T.roots[ti], Tp = T.tips[ti]; const d = [Tp[0] - R[0], Tp[1] - R[1], Tp[2] - R[2]], dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    for (let i = a; i < end; i++) { const p = m.position; const t = Math.max(0, Math.min(1, ((p[i * 3] - R[0]) * d[0] + (p[i * 3 + 1] - R[1]) * d[1] + (p[i * 3 + 2] - R[2]) * d[2]) / dd)); const x = t * 3, k = Math.min(2, Math.floor(x)), f = x - k;
      for (let c = 0; c < 4; c++) { joints[i * 4 + c] = 0; weights[i * 4 + c] = 0; } joints[i * 4] = stops[k]; weights[i * 4] = 1 - f; joints[i * 4 + 1] = stops[k + 1]; weights[i * 4 + 1] = f; }
    a = end; });
}
// fox 3 / 4 tails (a3d-tails3.mjs, material.extras.tails3 = { v0, block, copies, src }): every copy vertex takes the skin weights of its donor vertex (same hips / tail1-3 blend, shared sway)
function tails3Weights(m, joints, weights) {
  const T = m.material.extras?.tails3; if (!T) return;
  for (let c = 0; c < T.copies; c++) for (let i = 0; i < T.block; i++) { const d = T.v0 + c * T.block + i, s = T.src[i]; for (let k = 0; k < 4; k++) { joints[d * 4 + k] = joints[s * 4 + k]; weights[d * 4 + k] = weights[s * 4 + k]; } }
}
// v3 grafted tails (v3/graft.py, v3/foxtail.py: material.extras.graft = { v0, parts: [[endVertex, root, tip], ...] }): weight along each tail's own root -> tip line; the first tenth stays with the hips (it sits inside the robe, so no gap opens when the tail swings)
function graftWeights(m, joints, weights) {
  const G = m.material.extras?.graft; if (!G) return; const st = ['hips', 'tail1', 'tail2', 'tail3'].map((n) => BONE_INDEX[n]); let a = G.v0;
  for (const [end, R, T] of G.parts) { const d = T.map((v, i) => v - R[i]), dd = d.reduce((s, v) => s + v * v, 0); for (let i = a; i < end; i++) { const p = m.position; const t = Math.max(0, Math.min(1, d.reduce((s, v, k) => s + (p[i * 3 + k] - R[k]) * v, 0) / dd)); const x = Math.max(0, Math.min(3, (t - 0.02) * 4.2)), k = Math.min(2, Math.floor(x)), f = x - k; for (let c = 0; c < 4; c++) { joints[i * 4 + c] = 0; weights[i * 4 + c] = 0; } joints[i * 4] = st[k]; weights[i * 4] = 1 - f; joints[i * 4 + 1] = st[k + 1]; weights[i * 4 + 1] = f; } a = end; }
}
// v3 bodies: the boots stand close together, so the leg tubes of both sides reach each other's inner sole (the heel tore in a step): boots (below fit.bootTop) are rigid foot + lower leg of their own side, and the weights of robe hem / trousers above are smoothed along the mesh (no single corner that follows the other knee)
function v3Legs(m, joints, weights, fit) {
  const P = m.position, n = P.length / 3, v0 = m.material.extras?.graft?.v0 ?? n, top = fit.bootTop, NB = Object.keys(BONE_INDEX).length, x0 = fit.x0 ?? 0; const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const key = new Map(), id = new Int32Array(n); let c = 0; for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((q) => Math.round(P[i * 3 + q] * 2e4)).join(); if (!key.has(k)) key.set(k, c++); id[i] = key.get(k); }
  const W = Array.from({ length: c }, () => new Float64Array(NB)), Y = new Float64Array(c), cnt = new Int32Array(c), free = new Uint8Array(c); for (let i = 0; i < n; i++) { const w = W[id[i]]; for (let k = 0; k < 4; k++) w[joints[i * 4 + k]] += weights[i * 4 + k]; cnt[id[i]]++; Y[id[i]] = P[i * 3 + 1]; free[id[i]] = i < v0 && P[i * 3 + 1] >= top && P[i * 3 + 1] < 0.42 ? 1 : 0; } W.forEach((w, i) => { for (let b = 0; b < NB; b++) w[b] /= cnt[i]; });
  // what hangs below the boot tops but is not a boot (the front corners of the robe): its own piece of the cut mesh that never reaches the ankle
  const par = Int32Array.from({ length: c }, (_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }; for (let t = 0; t < m.index.length; t += 3) for (let k = 0; k < 3; k++) { const a = id[m.index[t + k]], b = id[m.index[t + (k + 1) % 3]]; if (Y[a] < top && Y[b] < top) par[find(a)] = find(b); }
  const low = new Float64Array(c).fill(9); for (let i = 0; i < c; i++) if (Y[i] < top) { const r = find(i); low[r] = Math.min(low[r], Y[i]); } const boot = (i) => Y[i] < top && low[find(i)] < 0.09; for (let i = 0; i < n; i++) if (i < v0 && P[i * 3 + 1] < top && !boot(id[i])) free[id[i]] = 1;
  for (let i = 0; i < v0; i++) { const y = P[i * 3 + 1]; if (!boot(id[i])) continue; const S = P[i * 3] >= x0 ? 'L' : 'R', w = W[id[i]]; w.fill(0); const f = 1 - ss(0.045, 0.11, y); w[BONE_INDEX['foot' + S]] = f; w[BONE_INDEX['lowerLeg' + S]] = 1 - f; }
  // the front of the chest (clasp, cords, collar) never follows an arm: shoulder joints sit at x 0.1
  const ARM = ['upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR'].map((b) => BONE_INDEX[b]), up = new Uint8Array(c); const X = new Float64Array(c); for (let i = 0; i < v0; i++) X[id[i]] = Math.abs(P[i * 3] - x0);
  for (let i = 0; i < c; i++) { if (Y[i] < 0.3 || Y[i] > 0.68) continue; const g = ss(0.088, 0.135, X[i]); const w = W[i]; let a = 0; for (const b of ARM) { a += w[b] * (1 - g); w[b] *= g; } if (a > 0) { const q = ss(0.46, 0.54, Y[i]); w[BONE_INDEX.chest] += a * q; w[BONE_INDEX.spine] += a * (1 - q); } if (X[i] < 0.16 && Y[i] > 0.42 && Y[i] < 0.64) up[i] = 1; }
  const nb = Array.from({ length: c }, () => new Set()); const I = m.index; for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = id[I[t + k]], b = id[I[t + (k + 1) % 3]]; if (a !== b) { nb[a].add(b); nb[b].add(a); } }
  let cur = W; for (let it = 0; it < (fit.legSmooth ?? 10); it++) { const nx = cur.slice(); for (let i = 0; i < c; i++) { if (!free[i] && !(up[i] && it < 3)) continue; const N = [...nb[i]].filter((j) => !boot(j)); if (!N.length) continue; const w = new Float64Array(NB); for (const j of N) for (let b = 0; b < NB; b++) w[b] += cur[j][b] / N.length; for (let b = 0; b < NB; b++) w[b] = 0.5 * cur[i][b] + 0.5 * w[b]; nx[i] = w; } cur = nx; }
  for (let i = 0; i < v0; i++) { if (P[i * 3 + 1] >= 0.69) continue; const o = [...cur[id[i]].keys()].sort((a, b) => cur[id[i]][b] - cur[id[i]][a]).slice(0, 4); const tot = o.reduce((q, b) => q + cur[id[i]][b], 0) || 1; for (let k = 0; k < 4; k++) { joints[i * 4 + k] = o[k]; weights[i * 4 + k] = cur[id[i]][o[k]] / tot; } }
}
const FITS = JSON.parse(readFileSync(new URL('./fits.json', import.meta.url)));
const [out, list] = process.argv.slice(2); mkdirSync(out, { recursive: true });
for (const a of list ? list.split(',') : [...ANIMALS, ...STORY.filter((x) => existsSync(`${process.env.RIG_SRC ?? DATA}/${x}.glb`))]) {
  const src = process.env.RIG_SRC ?? DATA; let m = readGlb(`${src}/${a}.glb`); 
  // sleeve mesh cut (sleevecut.mjs): the source may be an already cut glb (uncut() restores the original mesh, so a rebuild is idempotent)
  const fit = FITS[a]; const bones = bonesOf(fit); await attachAlbedo(m); const m0 = uncut(m); const sk = buildSkin(m0, weightFit(fit), await regionLabels(a, m0.uv), process.env.NO_SLEEVECUT || fit.bind ? { cut: false } : {}); const { joints, weights } = sk; m = sk.m; soleWeights(m, joints, weights); tails8Weights(m, joints, weights); tails3Weights(m, joints, weights); if (fit.bootTop) v3Legs(m, joints, weights, fit); graftWeights(m, joints, weights);
  writeGlb(`${out}/${a}.glb`, m, { bones: bones.map((b) => ({ name: b.name, parent: b.parent, t: b.t, tip: b.tip, ...(b.ibm ? { ibm: b.ibm } : {}) })), joints, weights, extras: { rig: 1, sleeve: fit.legacyArm || fit.bind ? 0 : 1, ...(fit.bind ? { bind: fit.bindKind ?? 'T' } : {}), gait: { armSwing: 1, armCouple: 0, tail: 1, ear: 1, hem: 1, ...(fit.gait ?? {}) } } });
  console.log(a, 'ok', JSON.stringify(sk.stats));
}
