// Last step: texture to WebP at the asset's size, meshopt-compress, write to apps/web/public/models3d/<planet>/<name>.glb
// and add/update its entry in that folder's manifest.json (tris, bytes, bounds, suggested instancing).
//   node scripts/model3d/finalize.mjs in.glb <planet> <name> <kind> [--tex 1024] [--q 82] [--sway 0.02] [--max 40] [--var 0.35] [--far impostor]
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { textureCompress, quantize, meshopt, prune, dedup } = req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
const sharp = req('sharp');
const [inp, planet, name, kind, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.includes(`--${k}`) ? rest[rest.indexOf(`--${k}`) + 1] : d);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
const tex = Number(arg('tex', 1024));
let tris = 0; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
// bounds and triangles are read BEFORE quantising (a quantised accessor reads back as -1..1)
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  const a = p.getAttribute('POSITION'); const v = [0, 0, 0];
  for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); } }
}

await doc.transform(dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: Number(arg('q', 82)) }), prune(), quantize({ quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 10 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
for (const m of doc.getRoot().listMaterials()) { m.setMetallicFactor(0); m.setRoughnessFactor(1); }
const dir = new URL(`../../apps/web/public/models3d/${planet}/`, import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
const file = `${name}.glb`;
await io.write(dir + file, doc);
const size = mx.map((x, i) => +(x - mn[i]).toFixed(3));
const mf = dir + 'manifest.json';
const man = existsSync(mf) ? JSON.parse(readFileSync(mf, 'utf8')) : { planet, models: [] };
const entry = { name, kind, file, tris: Math.round(tris), bytes: statSync(dir + file).size, tex, size, bounds: { min: mn.map((n) => +n.toFixed(3)), max: mx.map((n) => +n.toFixed(3)) }, instancing: { max: Number(arg('max', 40)), colorVariation: Number(arg('var', 0.3)), sway: Number(arg('sway', 0)), far: arg('far', 'none') } };
const old = man.models.find((m) => m.name === name);
if (old?.impostor) entry.impostor = old.impostor; // keep the far-LOD cards made by impostor.py
man.models = man.models.filter((m) => m.name !== name).concat(entry);
writeFileSync(mf, JSON.stringify(man, null, 1));
console.log(JSON.stringify(entry));
