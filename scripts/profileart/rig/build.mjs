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
const FITS = JSON.parse(readFileSync(new URL('./fits.json', import.meta.url)));
const [out, list] = process.argv.slice(2); mkdirSync(out, { recursive: true });
for (const a of list ? list.split(',') : [...ANIMALS, ...STORY.filter((x) => existsSync(`${process.env.RIG_SRC ?? DATA}/${x}.glb`))]) {
  const src = process.env.RIG_SRC ?? DATA; let m = readGlb(`${src}/${a}.glb`); 
  // sleeve mesh cut (sleevecut.mjs): the source may be an already cut glb (uncut() restores the original mesh, so a rebuild is idempotent)
  const fit = FITS[a]; const bones = bonesOf(fit); await attachAlbedo(m); const m0 = uncut(m); const sk = buildSkin(m0, weightFit(fit), await regionLabels(a, m0.uv), process.env.NO_SLEEVECUT || fit.bind ? { cut: false } : {}); const { joints, weights } = sk; m = sk.m; soleWeights(m, joints, weights); tails8Weights(m, joints, weights); tails3Weights(m, joints, weights);
  writeGlb(`${out}/${a}.glb`, m, { bones: bones.map((b) => ({ name: b.name, parent: b.parent, t: b.t, tip: b.tip, ...(b.ibm ? { ibm: b.ibm } : {}) })), joints, weights, extras: { rig: 1, sleeve: fit.legacyArm || fit.bind ? 0 : 1, ...(fit.bind ? { bind: fit.bindKind ?? 'T' } : {}), gait: { armSwing: 1, armCouple: 0, tail: 1, ear: 1, hem: 1, ...(fit.gait ?? {}) } } });
  console.log(a, 'ok', JSON.stringify(sk.stats));
}
