// Rig the 8 animal models:  node build.mjs <outdir> [animals]   reads public/animal3d/<a>.glb (unskinned) -> <outdir>/<a>.glb (skinned, same mesh / uv / material / texture)
import { mkdirSync, readFileSync, existsSync, copyFileSync } from 'node:fs';
import { readGlb, writeGlb } from './glb.mjs'; import { ANIMALS, STORY, DATA } from './mesh.mjs'; import { bonesOf } from './skeleton.mjs'; import { computeWeights } from './weights.mjs';
const FITS = JSON.parse(readFileSync(new URL('./fits.json', import.meta.url)));
const [out, list] = process.argv.slice(2); mkdirSync(out, { recursive: true });
for (const a of list ? list.split(',') : [...ANIMALS, ...STORY.filter((x) => existsSync(`${process.env.RIG_SRC ?? DATA}/${x}.glb`))]) {
  const src = process.env.RIG_SRC ?? DATA; const m = readGlb(`${src}/${a}.glb`); 
  const fit = FITS[a]; const bones = bonesOf(fit); const { joints, weights } = computeWeights(m, fit);
  writeGlb(`${out}/${a}.glb`, m, { bones: bones.map((b) => ({ name: b.name, parent: b.parent, t: b.t, tip: b.tip })), joints, weights, extras: { rig: 1, gait: { armSwing: 1, armCouple: 0, tail: 1, ear: 1, hem: 1, ...(fit.gait ?? {}) } } });
  console.log(a, 'ok');
}
