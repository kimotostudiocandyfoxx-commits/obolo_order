// Raw Tripo Bluena GLB -> apps/web/public/lab/moon/bluena.glb: weld, UV-preserving decimation, texture <= 512 px, y-up, front on +z,
// scaled so the widest horizontal extent = --width (figure heights; carried by a 1.0-tall figure it is hand-sized), origin at the base centre.
//   node scripts/moonassets/bluena-process.mjs raw.glb out.glb --tris 1500 --width 0.13 [--tex 512] [--yaw 0]   env: M3D_TOOLS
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
const TRIS = arg('tris', 1500), WIDTH = arg('width', 0.13), TEX = arg('tex', 512), YAW = arg('yaw', 0) * Math.PI / 180;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const tris = (doc) => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
const doc = await io.read(inp);
await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
const before = tris(doc);
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TRIS / before), error: 0.05, lockBorder: false }));
await doc.transform(prune());
const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
const c = Math.cos(YAW), s = Math.sin(YAW);
for (const prim of prims) {
  const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'); const a = [0, 0, 0];
  for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); pos.setElement(i, [a[0] * c + a[2] * s, a[1], -a[0] * s + a[2] * c]); if (nor) { nor.getElement(i, a); nor.setElement(i, [a[0] * c + a[2] * s, a[1], -a[0] * s + a[2] * c]); } }
}
for (const n of doc.getRoot().listNodes()) { n.setTranslation([0, 0, 0]); n.setRotation([0, 0, 0, 1]); n.setScale([1, 1, 1]); }
const b = getBounds(doc.getRoot().listScenes()[0]);
const k = WIDTH / Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]);
const cx = (b.max[0] + b.min[0]) / 2, cz = (b.max[2] + b.min[2]) / 2;
for (const prim of prims) { const pos = prim.getAttribute('POSITION'); const a = [0, 0, 0]; for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); pos.setElement(i, [(a[0] - cx) * k, (a[1] - b.min[1]) * k, (a[2] - cz) * k]); } }
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [TEX, TEX], quality: 82 }));
for (const m of doc.getRoot().listMaterials()) { m.setRoughnessFactor(1); m.setMetallicFactor(0); }
await io.write(out, doc);
const d2 = await io.read(out);
const bb = getBounds(d2.getRoot().listScenes()[0]);
console.log(JSON.stringify({ out, trisBefore: before, tris: tris(d2), bytes: statSync(out).size, min: bb.min.map((v) => +v.toFixed(3)), max: bb.max.map((v) => +v.toFixed(3)) }));
