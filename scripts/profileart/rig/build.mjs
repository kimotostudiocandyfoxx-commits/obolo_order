// Rig the 8 animal models:  node build.mjs <outdir> [animals]   reads public/animal3d/<a>.glb (unskinned) -> <outdir>/<a>.glb (skinned, same mesh / uv / material / texture)
import { mkdirSync, readFileSync, existsSync, copyFileSync } from 'node:fs';
import { readGlb, writeGlb } from './glb.mjs'; import { ANIMALS, STORY, DATA } from './mesh.mjs'; import { bonesOf } from './skeleton.mjs'; import { computeWeights } from './weights.mjs';
// sole slab (a3d-soles.mjs, material.extras.sole = {u, v, yc}): every vertex below the cut copies the weights of the nearest wall-ring vertex (same xz), so the sole is a rigid slab that follows its boot
function soleWeights(m, joints, weights) {
  const S = m.material.extras?.sole; if (!S) return; const n = m.position.length / 3; const P = m.position, U = m.uv; const isPatch = (i) => (Math.abs(U[i * 2] - S.u) < 2e-5 && Math.abs(U[i * 2 + 1] - S.v) < 2e-5) || (S.u2 !== undefined && Math.abs(U[i * 2] - S.u2) < 2e-5 && Math.abs(U[i * 2 + 1] - S.v2) < 2e-5); const ring = [];
  for (let i = 0; i < n; i++) if (isPatch(i) && Math.abs(P[i * 3 + 1] - S.yc) < 1e-6) ring.push(i);
  for (let i = 0; i < n; i++) if (isPatch(i) && P[i * 3 + 1] < S.yc - 1e-6) { let b = -1, bd = 1e9; for (const r of ring) { const d = (P[r * 3] - P[i * 3]) ** 2 + (P[r * 3 + 2] - P[i * 3 + 2]) ** 2; if (d < bd) { bd = d; b = r; } } for (let k = 0; k < 4; k++) { joints[i * 4 + k] = joints[b * 4 + k]; weights[i * 4 + k] = weights[b * 4 + k]; } }
}
const FITS = JSON.parse(readFileSync(new URL('./fits.json', import.meta.url)));
const [out, list] = process.argv.slice(2); mkdirSync(out, { recursive: true });
for (const a of list ? list.split(',') : [...ANIMALS, ...STORY.filter((x) => existsSync(`${process.env.RIG_SRC ?? DATA}/${x}.glb`))]) {
  const src = process.env.RIG_SRC ?? DATA; const m = readGlb(`${src}/${a}.glb`); 
  const fit = FITS[a]; const bones = bonesOf(fit); const { joints, weights } = computeWeights(m, fit); soleWeights(m, joints, weights);
  writeGlb(`${out}/${a}.glb`, m, { bones: bones.map((b) => ({ name: b.name, parent: b.parent, t: b.t, tip: b.tip })), joints, weights, extras: { rig: 1, sleeve: fit.legacyArm ? 0 : 1, gait: { armSwing: 1, armCouple: 0, tail: 1, ear: 1, hem: 1, ...(fit.gait ?? {}) } } });
  console.log(a, 'ok');
}
