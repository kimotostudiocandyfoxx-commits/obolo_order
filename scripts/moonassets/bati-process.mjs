// Raw Tripo GLB of the Moon Bati (winged) -> game GLB: weld, decimate (<= TRIS), orient the face to +z, split the fused mesh into
// body + two wings (nodes `body`, `wingL`, `wingR`, each wing's origin = its hinge, so flapping is an open/close swing about y), regraded texture (1024 jpeg), feet at y=0.
//   node scripts/moonassets/bati-process.mjs raw.glb graded.jpg out.glb [--tris 1450]   env: M3D_TOOLS
import { createRequire } from 'node:module';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dequantize, weld, dedup, prune, flatten, join: joinMeshes, simplify } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptDecoder } = req('meshoptimizer');
await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const [inp, tex, out, ...rest] = process.argv.slice(2);
const TRIS = rest.includes('--tris') ? Number(rest[rest.indexOf('--tris') + 1]) : 1450;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const d = await io.read(inp);
await d.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 1e-5 }));
const count = () => d.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0);
const before = count();
// the split loses a few triangles to the rounding of the cut: aim a little above so the final count stays within the budget
await d.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TRIS / before, error: 0.05, lockBorder: false }), prune());
const root = d.getRoot(); const mesh = root.listMeshes()[0]; const prim = mesh.listPrimitives()[0];
const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0'), idx = prim.getIndices().getArray();
const pos = [], nor = [], uv = []; const a = [0, 0, 0], n = [0, 0, 0], u = [0, 0];
for (let i = 0; i < P.getCount(); i++) { P.getElement(i, a); N.getElement(i, n); U.getElement(i, u); pos.push([-a[2], a[1], a[0]]); nor.push([-n[2], n[1], n[0]]); uv.push([u[0], u[1]]); } // Tripo's face looks +x: x' = -z, z' = x puts it on +z
const groups = { body: [], L: [], R: [] };
for (let t = 0; t < idx.length; t += 3) {
  const v = [idx[t], idx[t + 1], idx[t + 2]].map((i) => pos[i]);
  const cx = (v[0][0] + v[1][0] + v[2][0]) / 3, cz = (v[0][2] + v[1][2] + v[2][2]) / 3;
  groups[Math.abs(cx) > 0.31 && cz < 0.08 ? (cx > 0 ? 'L' : 'R') : 'body'].push(idx[t], idx[t + 1], idx[t + 2]);
}
const bodyV = [...new Set(groups.body)].map((i) => pos[i]);
const bx = [Math.min(...bodyV.map((p) => p[0])), Math.max(...bodyV.map((p) => p[0]))], bz = [Math.min(...bodyV.map((p) => p[2])), Math.max(...bodyV.map((p) => p[2]))], y0 = Math.min(...pos.map((p) => p[1]));
const C = [(bx[0] + bx[1]) / 2, y0, (bz[0] + bz[1]) / 2];
const SINK = 0.04;
const buf = root.listBuffers()[0]; const mat = prim.getMaterial();
const t0 = root.listTextures()[0]; t0.setImage(readFileSync(tex)).setMimeType('image/jpeg');
mat.setRoughnessFactor(1).setMetallicFactor(0);
const scene = root.listScenes()[0]; for (const c of scene.listChildren()) scene.removeChild(c);
const top = d.createNode('Bati'); scene.addChild(top);
const report = {};
for (const [k, ix] of Object.entries(groups)) {
  const used = [...new Set(ix)]; const map = new Map(used.map((v, i) => [v, i]));
  const P3 = used.map((v) => pos[v].map((c, i) => c - C[i]));
  let h = [0, 0, 0];
  if (k !== 'body') { // the hinge = centroid of the wing's innermost 15% of vertices (its root at the body)
    const xs = P3.map((p) => Math.abs(p[0])).sort((x, y) => x - y); const lim = xs[Math.floor(xs.length * 0.15)];
    const sel = P3.filter((p) => Math.abs(p[0]) <= lim); h = [0, 1, 2].map((c) => sel.reduce((s, p) => s + p[c], 0) / sel.length);
  }
  const mk = (name, arr, type, T = Float32Array) => d.createAccessor(name).setType(type).setArray(new T(arr.flat())).setBuffer(buf);
  const p2 = d.createPrimitive()
    .setAttribute('POSITION', mk('p', P3.map((p) => p.map((c, i) => c - h[i])), 'VEC3')).setAttribute('NORMAL', mk('n', used.map((v) => nor[v]), 'VEC3')).setAttribute('TEXCOORD_0', mk('u', used.map((v) => uv[v]), 'VEC2'))
    .setIndices(mk('i', ix.map((v) => [map.get(v)]), 'SCALAR', Uint32Array)).setMaterial(mat);
  const nd = d.createNode(k === 'body' ? 'body' : k === 'L' ? 'wingL' : 'wingR').setMesh(d.createMesh(k).addPrimitive(p2)).setTranslation(k === 'body' ? h : [h[0] - Math.sign(h[0]) * SINK, h[1], h[2]]); // the wing roots sink a little into the body so the torn root edge never shows while flapping
  top.addChild(nd); report[k] = { tris: ix.length / 3, hinge: h.map((v) => +v.toFixed(3)) };
}
mesh.dispose(); await d.transform(prune());
await io.write(out, d);
console.log(JSON.stringify({ out, before, tris: report.body.tris + report.L.tris + report.R.tris, report, bytes: statSync(out).size }));
