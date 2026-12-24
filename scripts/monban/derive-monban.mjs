// MONBAN glb tier for the Temple hall: raw Tripo multiview glb -> feet on y=0, facing +z, height H world units, 1024 webp texture, meshopt.
//   node scripts/monban/derive-monban.mjs <raw.glb> <out.glb>   env: LIBS (a folder with node_modules/{@gltf-transform/*,meshoptimizer,sharp}), H (default 1.3), TEX (default 1024), SIMPLIFY (target tris, optional)
// The raw Tripo model is centred on the origin (unit-height box), faces +x. Vertices are rotated/scaled/translated here (baked, no node transform) so the runtime needs no fix-ups.
import { createRequire } from 'node:module';
const req = createRequire(`${process.env.LIBS || '/tmp/claude-0/m3d-tools'}/`);
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const fn = req('@gltf-transform/functions');
const mo = req('meshoptimizer');
const sharp = req('sharp');
await Promise.all([mo.MeshoptEncoder.ready, mo.MeshoptDecoder.ready, mo.MeshoptSimplifier.ready]);
const [IN, OUT] = process.argv.slice(2);
const H = Number(process.env.H || 1.3), TEX = Number(process.env.TEX || 1024);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': mo.MeshoptDecoder, 'meshopt.encoder': mo.MeshoptEncoder });
const doc = await io.read(IN);
await doc.transform(fn.flatten());
const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
// bounds of the raw model
let minY = Infinity, maxY = -Infinity;
for (const p of prims) { const a = p.getAttribute('POSITION'); const v = [0, 0, 0]; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); minY = Math.min(minY, v[1]); maxY = Math.max(maxY, v[1]); } }
const S = H / (maxY - minY);
const th = -Math.PI / 2, c = Math.cos(th), s = Math.sin(th); // +x (Tripo's front) -> +z
for (const p of prims) {
  const a = p.getAttribute('POSITION'), n = p.getAttribute('NORMAL'), v = [0, 0, 0];
  for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); a.setElement(i, [(v[0] * c + v[2] * s) * S, (v[1] - minY) * S, (-v[0] * s + v[2] * c) * S]); }
  if (n) for (let i = 0; i < n.getCount(); i++) { n.getElement(i, v); n.setElement(i, [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]); }
}
// centre x/z on the bounding box centre (the hem flare is roughly symmetric)
{ let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const v = [0, 0, 0];
  for (const p of prims) { const a = p.getAttribute('POSITION'); for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); z0 = Math.min(z0, v[2]); z1 = Math.max(z1, v[2]); } }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (const p of prims) { const a = p.getAttribute('POSITION'); for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); a.setElement(i, [v[0] - cx, v[1], v[2] - cz]); } } }
for (const m of doc.getRoot().listMaterials()) { m.setMetallicFactor(0).setRoughnessFactor(1); }
// the brown outline hull: a welded, position-only, simplified copy (default ~OUTLINE_TRIS triangles) as a second mesh node called "outline" (the runtime inflates it along its normals; the body mesh keeps its UVs)
{
  const OT = Number(process.env.OUTLINE_TRIS || 4000);
  const prim = prims[0], pa = prim.getAttribute('POSITION'), ia = prim.getIndices().getArray();
  const key = new Map(), remap = new Uint32Array(pa.getCount()), pos = [], v = [0, 0, 0];
  for (let i = 0; i < pa.getCount(); i++) { pa.getElement(i, v); const k = v.map((x) => Math.round(x * 1e5)).join(','); let j = key.get(k); if (j === undefined) { j = pos.length / 3; key.set(k, j); pos.push(...v); } remap[i] = j; }
  const idx = Uint32Array.from(ia, (i) => remap[i]);
  const [simp, err] = mo.MeshoptSimplifier.simplify(idx, new Float32Array(pos), 3, OT * 3, 0.004, ['ErrorAbsolute']);
  const used = new Map(), np = []; const ni = Uint32Array.from(simp, (i) => { let j = used.get(i); if (j === undefined) { j = np.length / 3; used.set(i, j); np.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } return j; });
  const buf = doc.getRoot().listBuffers()[0];
  const op = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(np)).setBuffer(buf)).setIndices(doc.createAccessor().setType('SCALAR').setArray(ni).setBuffer(buf)).setMaterial(prim.getMaterial());
  const om = doc.createMesh('outline').addPrimitive(op);
  doc.getRoot().getDefaultScene().addChild(doc.createNode('outline').setMesh(om));
  console.log('outline hull', ni.length / 3, 'tris, error', err.toFixed(5));
}
const steps = [fn.dedup(), fn.prune(), fn.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [TEX, TEX], quality: 90 })];
if (process.env.SIMPLIFY) steps.push(fn.simplify({ simplifier: mo.MeshoptSimplifier, ratio: 0, error: 0.001, lockBorder: false }));
steps.push(fn.meshopt({ encoder: mo.MeshoptEncoder, level: 'medium' }));
await doc.transform(...steps);
doc.getRoot().getDefaultScene() ?? 0;
await io.write(OUT, doc);
const prims2 = doc.getRoot().listMeshes().filter((m) => m.getName() !== 'outline').flatMap((m) => m.listPrimitives());
let tris = 0, minB = [1e9, 1e9, 1e9], maxB = [-1e9, -1e9, -1e9];
for (const p of prims2) { tris += p.getIndices().getCount() / 3; const a = p.getAttribute('POSITION'); minB = a.getMin(minB).slice(); maxB = a.getMax(maxB).slice(); }
console.log(JSON.stringify({ tris, min: minB.map((x) => +x.toFixed(3)), max: maxB.map((x) => +x.toFixed(3)), H, TEX }));
