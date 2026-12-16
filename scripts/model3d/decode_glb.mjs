// Decode a meshopt/quantised GLB into plain float data for the skinning step.
//   node scripts/model3d/decode_glb.mjs in.glb outdir   -> outdir/plain.glb, pos.f32, idx.u32, uv.f32
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dequantize } = req('@gltf-transform/functions');
const { MeshoptDecoder } = req('meshoptimizer');
const [inp, out] = process.argv.slice(2);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
await doc.transform(dequantize());
for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_meshopt_compression') e.dispose();
mkdirSync(out, { recursive: true });
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const f = (a) => Buffer.from(new Float32Array(a.getArray()).buffer);
writeFileSync(`${out}/pos.f32`, f(prim.getAttribute('POSITION')));
writeFileSync(`${out}/uv.f32`, f(prim.getAttribute('TEXCOORD_0')));
writeFileSync(`${out}/idx.u32`, Buffer.from(new Uint32Array(prim.getIndices().getArray()).buffer));
await io.write(`${out}/plain.glb`, doc);
console.log('nodes', doc.getRoot().listNodes().map((n) => n.getName() + JSON.stringify(n.getTranslation()) + JSON.stringify(n.getScale())), 'verts', prim.getAttribute('POSITION').getCount());
