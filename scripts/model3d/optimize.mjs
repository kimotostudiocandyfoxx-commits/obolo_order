// Game-ready pass: weld, decimate to a triangle budget (meshopt simplify, UV seams kept), shrink the colour map,
// strip PBR extras, quantise, meshopt-compress. One command per model:
//   node scripts/model3d/optimize.mjs in.glb out.glb --tris 3000 [--tex 1024] [--fmt webp|jpeg|png] [--error 0.05] [--raw (no compression, for bake.py)]
// Needs @gltf-transform/{core,extensions,functions}, meshoptimizer, sharp (npm i in M3D_TOOLS, default /tmp/claude-0/m3d-tools).
import { createRequire } from 'node:module';
import { join } from 'node:path';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = req('@gltf-transform/extensions');
const { weld, simplify, dedup, dequantize, prune, textureCompress, quantize, meshopt, flatten, join: joinMeshes, resample } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
const sharp = req('sharp');
const [inp, outp, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.includes(`--${k}`) ? rest[rest.indexOf(`--${k}`) + 1] : d);
const target = Number(arg('tris', 3000)), tex = Number(arg('tex', 1024)), fmt = arg('fmt', 'webp'), err = Number(arg('error', 0.1));
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
const count = () => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
const before = Math.round(count());
await doc.transform(dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.0001 }));
const cur = count();
if (cur > target) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / cur, error: err, lockBorder: false }));
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: fmt, resize: [tex, tex], quality: fmt === 'png' ? undefined : 82 }),
  prune(),
);
if (rest.includes('--raw')) await doc.transform(dequantize());
if (rest.includes('--raw')) {
  for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization|webp|specular/i.test(e.extensionName)) e.dispose();
} else await doc.transform(quantize({ quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 10 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
// colours as painted: no metal/rough look
for (const m of doc.getRoot().listMaterials()) { m.setMetallicFactor(0); m.setRoughnessFactor(1); }
await io.write(outp, doc);
const root = doc.getRoot();
const box = (() => { let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) { const a = p.getAttribute('POSITION'); const v = [0, 0, 0]; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); } } } return { min: mn.map((n) => +n.toFixed(3)), max: mx.map((n) => +n.toFixed(3)) }; })();
const { statSync } = await import('node:fs');
console.log(JSON.stringify({ file: outp, trisBefore: before, tris: Math.round(count()), bytes: statSync(outp).size, tex, fmt, bounds: box }));
