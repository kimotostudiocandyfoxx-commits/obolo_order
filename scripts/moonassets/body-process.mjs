// Raw Tripo body GLB -> the Moon friend body GLB: weld, decimate to a triangle target, texture <= 512 px, turn the front to +z,
// scale to a height, put the neck at the origin's x/z and the top of the collar at y = --top (figure units, 1 = the figure height; the head is added by the kit).
//   node scripts/moonassets/body-process.mjs raw.glb out.glb --tris 950 --height 0.2 --top 0.318 [--tex 512] [--wxz 1] [--lowcentre 1] [--yaw -90] [--cx 0 --cz 0]   env: M3D_TOOLS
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
const TRIS = arg('tris', 950), HEIGHT = arg('height', 0.2), TOP = arg('top', 0.318), TEX = arg('tex', 512), YAW = arg('yaw', -90) * Math.PI / 180;
const WXZ = arg('wxz', 1);
const DZ = arg('dz', 0);
const CX = arg('cx', null), CZ = arg('cz', null);
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const tris = (doc) => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
const doc = await io.read(inp);
await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
const before = tris(doc);
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TRIS / before), error: 0.05, lockBorder: false }));
await doc.transform(prune());
const c = Math.cos(YAW), s = Math.sin(YAW);
const rot = (x, z) => [x * c + z * s, -x * s + z * c];
const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
for (const prim of prims) {
  const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL');
  const a = [0, 0, 0];
  for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); const [x, z] = rot(a[0], a[2]); pos.setElement(i, [x, a[1], z]); if (nor) { nor.getElement(i, a); const [nx, nz] = rot(a[0], a[2]); nor.setElement(i, [nx, a[1], nz]); } }
}
for (const n of doc.getRoot().listNodes()) { n.setTranslation([0, 0, 0]); n.setRotation([0, 0, 0, 1]); n.setScale([1, 1, 1]); }
let b = getBounds(doc.getRoot().listScenes()[0]);
const k = HEIGHT / (b.max[1] - b.min[1]);
// the collar centre: mean x/z of the vertices in the top 6% (the hood peak pulls it back a little, so --cx/--cz can override)
let sx = 0, sz = 0, n = 0;
for (const prim of prims) { const pos = prim.getAttribute('POSITION'); const a = [0, 0, 0]; for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); if (a[1] > b.max[1] - 0.06 * (b.max[1] - b.min[1])) (sx += a[0], sz += a[2], n++); } }
let cx = CX ?? sx / n, cz = CZ ?? sz / n;
if (arg('lowcentre', 0)) {
  // standing body: centre x/z on the boots + trousers (the lowest 25%), so the hood sticking out behind does not shift the body
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const prim of prims) { const pos = prim.getAttribute('POSITION'); const a = [0, 0, 0]; for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); if (a[1] < b.min[1] + 0.25 * (b.max[1] - b.min[1])) (x0 = Math.min(x0, a[0]), x1 = Math.max(x1, a[0]), z0 = Math.min(z0, a[2]), z1 = Math.max(z1, a[2])); } }
  cx = (x0 + x1) / 2; cz = (z0 + z1) / 2;
}
for (const prim of prims) { const pos = prim.getAttribute('POSITION'); const a = [0, 0, 0]; for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); pos.setElement(i, [(a[0] - cx) * k * WXZ, (a[1] - b.max[1]) * k + TOP, (a[2] - cz) * k * WXZ + DZ]); } }
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [TEX, TEX], quality: 80 }));
for (const m of doc.getRoot().listMaterials()) { m.setRoughnessFactor(1); m.setMetallicFactor(0); }
await io.write(out, doc);
const d2 = await io.read(out);
const bb = getBounds(d2.getRoot().listScenes()[0]);
console.log(JSON.stringify({ out, trisBefore: before, tris: tris(d2), bytes: statSync(out).size, min: bb.min.map((v) => +v.toFixed(3)), max: bb.max.map((v) => +v.toFixed(3)), collarCentreRaw: [+cx.toFixed(3), +cz.toFixed(3)], scale: +k.toFixed(4) }));
