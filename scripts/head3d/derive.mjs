// Tier derivation (design/spec/user-head-pipeline.md §3, step 7): ONE Tripo master head -> R / M / S GLBs, offline, on CPU.
// UV-preserving decimation: weld (vertices that differ in UV stay split), then meshopt edge collapse; every kept vertex keeps
// its ORIGINAL UV, so the painted texture is never re-baked, only resized.
//   node scripts/head3d/derive.mjs master.glb outDir [--r 14000] [--m 3500] [--s 700]
// Writes outDir/{r,m,s}.glb and prints one JSON line {tier: {tris, bytes, tex, err}}. Needs M3D_TOOLS (gltf-transform,
// meshoptimizer, sharp). Floats are kept until the last step (quantised only on write: lab lesson r7-r10).
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { weld, dedup, prune, textureCompress, quantize, meshopt, flatten, join: joinMeshes, simplify } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
const sharp = req('sharp');

const [inp, outDir, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.includes(`--${k}`) ? Number(rest[rest.indexOf(`--${k}`) + 1]) : d);
export const TIERS = [
  { name: 'r', tris: arg('r', 14000), tex: 2048, q: 85, error: 0.01 },
  { name: 'm', tris: arg('m', 3500), tex: 1024, q: 82, error: 0.05 },
  { name: 's', tris: arg('s', 700), tex: 256, q: 80, error: 1 },
];
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
mkdirSync(outDir, { recursive: true });

const triCount = (doc) => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);

async function tier(t) {
  const doc = await io.read(inp); // fresh floats from the master for every tier (never decimate a quantised copy)
  await doc.transform(dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
  // gltf-transform's meshopt simplify on the welded mesh: vertices that differ only in UV stay split by the weld, so
  // texture seams are kept and every remaining vertex keeps its own UV (no re-bake). Tried simplifyWithAttributes
  // directly first (round e2e-1): it smeared the face texture at M and S; this path keeps the paint intact.
  const cur = triCount(doc);
  if (cur > t.tris) {
    // seams stop the collapse short of a tiny target: step the ratio down until the tier is inside its budget
    for (let k = 0, ratio = t.tris / cur; k < 4; k++, ratio *= 0.8) {
      const d2 = k ? await io.read(inp) : doc;
      if (k) await d2.transform(dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
      await d2.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: t.error, lockBorder: false }));
      if (triCount(d2) <= t.tris * 1.1 || k === 3) {
        if (k) return finish(t, d2);
        break;
      }
    }
  }
  return finish(t, doc);
}

async function finish(t, doc) {
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [t.tex, t.tex], quality: t.q }), prune());
  for (const m of doc.getRoot().listMaterials()) {
    m.setMetallicFactor(0);
    m.setRoughnessFactor(1);
  }
  await doc.transform(quantize({ quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 10 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const file = join(outDir, `${t.name}.glb`);
  await io.write(file, doc);
  return { tris: Math.round(triCount(doc)), bytes: statSync(file).size, tex: t.tex };
}

const t0 = Date.now();
const res = { master: inp };
{
  const d = await io.read(inp);
  res.masterTris = Math.round(triCount(d));
  res.masterTex = d.getRoot().listTextures().map((x) => x.getSize()?.join('x'))[0];
}
for (const t of TIERS) res[t.name] = await tier(t);
res.ms = Date.now() - t0;
console.log(JSON.stringify(res));
