// Member head GLBs (4000 triangles, public/lab/planet-mini/heads/*.glb) -> far-LOD head GLBs for the Moon plaza (geometry only: no texture, the plaza reuses the full head's map).
//   node scripts/moonassets/heads-lod.mjs [--tris 1200] [--out apps/web/public/lab/moon/heads_lod]   env: M3D_TOOLS (default /tmp/claude-0/m3d-tools)
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { mkdirSync, readdirSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dequantize, weld, prune } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const UVW = Number(arg('uvw', 6)), TRIS = Number(arg('tris', 1200)), SRC = 'apps/web/public/lab/planet-mini/heads', OUT = arg('out', 'apps/web/public/lab/moon/heads_lod');
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
mkdirSync(OUT, { recursive: true });
const tris = (doc) => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
for (const f of readdirSync(SRC).filter((x) => x.endsWith('.glb'))) {
  const doc = await io.read(join(SRC, f));
  const before = tris(doc);
  // UV-aware decimation (meshopt simplifyWithAttributes): the painted face lives in a few texture islands, a position-only collapse smears them. The UVs are weighted heavily, the borders locked.
  await doc.transform(dequantize(), weld({ tolerance: 0.00001 }));
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0'), nor = prim.getAttribute('NORMAL'), idx = prim.getIndices();
    const P = pos.getArray(), U = uv.getArray(), N = nor?.getArray();
    const I = Uint32Array.from(idx.getArray());
    const target = Math.floor(Math.min(1, TRIS / (I.length / 3)) * I.length / 3) * 3;
    const [out] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, U, 2, [UVW, UVW], null, target, 0.05, ['LockBorder']);
    const [remap, unique] = MeshoptSimplifier.compactMesh(out);
    const np = new Float32Array(unique * 3), nu = new Float32Array(unique * 2), nn = N ? new Float32Array(unique * 3) : null;
    for (let i = 0; i < remap.length; i++) { const r = remap[i]; if (r === 0xffffffff || r >= unique) continue; np.set(P.subarray(i * 3, i * 3 + 3), r * 3); nu.set(U.subarray(i * 2, i * 2 + 2), r * 2); nn?.set(N.subarray(i * 3, i * 3 + 3), r * 3); }
    pos.setArray(np); uv.setArray(nu); nor?.setArray(nn);
    idx.setArray(unique > 65535 ? out : Uint16Array.from(out));
  }
  for (const t of doc.getRoot().listTextures()) t.dispose();
  for (const m of doc.getRoot().listMaterials()) m.setBaseColorTexture(null);
  await doc.transform(prune({ keepAttributes: true, keepLeaves: false }));
  await io.write(join(OUT, f), doc);
  console.log(f, before, '->', tris(doc));
}
