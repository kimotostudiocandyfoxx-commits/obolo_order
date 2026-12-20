// Raw Tripo GLB -> small flat-colour GLB for the lab: weld, UV-preserving decimation to a triangle target, texture <= 512 px,
// y-up, longest horizontal axis along x, scaled so that length = --len (avatar heights, 1 unit = 1 avatar height),
// origin at the centre of the base (x, z centred, lowest point y = 0).
//   node scripts/moonassets/process.mjs raw.glb out.glb --tris 8000 --len 3 [--tex 512] [--yaw180]   env: M3D_TOOLS
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { statSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dequantize, weld, dedup, prune, flatten, join: joinMeshes, simplify, textureCompress, getBounds } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
const sharp = req('sharp');
const [inp, out, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.includes(`--${k}`) ? Number(rest[rest.indexOf(`--${k}`) + 1]) : d);
const YAW180 = rest.includes('--yaw180'); // optional: turn 180 deg about y (so the draped-blanket front faces +z like sofa A)
const TRIS = arg('tris', 8000), LEN = arg('len', 3), TEX = arg('tex', 512);
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const tris = (doc) => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
const doc = await io.read(inp);
await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
const before = tris(doc);
if (before > TRIS) {
  await MeshoptSimplifier.ready;
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TRIS / before, error: 0.02, lockBorder: false }));
}
await doc.transform(prune());
// orient + scale + centre: bake into the vertices
const scene = doc.getRoot().listScenes()[0];
const b = getBounds(scene);
const sx = b.max[0] - b.min[0], sz = b.max[2] - b.min[2];
const swap = sz > sx; // longest horizontal axis -> x (rotate 90 deg about y)
const L = Math.max(sx, sz), k = LEN / L;
const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2, y0 = b.min[1];
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL');
  const a = [0, 0, 0];
  for (let i = 0; i < pos.getCount(); i++) {
    pos.getElement(i, a);
    let x = a[0] - cx, y = a[1] - y0, z = a[2] - cz;
    if (swap) [x, z] = [z, -x];
    if (YAW180) { x = -x; z = -z; }
    pos.setElement(i, [x * k, y * k, z * k]);
    if (nor) { nor.getElement(i, a); let nx = a[0], nz = a[2]; if (swap) [nx, nz] = [nz, -nx]; if (YAW180) { nx = -nx; nz = -nz; } nor.setElement(i, [nx, a[1], nz]); }
  }
}
for (const n of doc.getRoot().listNodes()) { n.setTranslation([0, 0, 0]); n.setRotation([0, 0, 0, 1]); n.setScale([1, 1, 1]); }
for (const t of doc.getRoot().listTextures()) { /* keep colour, shrink */ }
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [TEX, TEX], quality: 82 }));
for (const m of doc.getRoot().listMaterials()) { m.setRoughnessFactor(1); m.setMetallicFactor(0); }
await io.write(out, doc);
const d2 = await io.read(out);
const bb = getBounds(d2.getRoot().listScenes()[0]);
console.log(JSON.stringify({ out, trisBefore: before, tris: tris(d2), bytes: statSync(out).size, size: bb.max.map((v, i) => +(v - bb.min[i]).toFixed(3)), min: bb.min.map((v) => +v.toFixed(3)), swapped: swap }));
