// Close the open boundary loops of a GLB mesh (Tripo leaves small holes): each loop is capped with a triangle fan around its centroid.
// The cap keeps the rim's own normals (smooth shading) and samples ONE colour from the rim (every cap vertex gets the same uv: the rim vertex's), so it never smears across uv islands.
//   node scripts/moonassets/cloudring-fixholes.mjs in.glb out.glb [--report]   env: M3D_TOOLS
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { statSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { MeshoptDecoder } = req('meshoptimizer'); await MeshoptDecoder.ready;
const [inp, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const d = await io.read(inp);
let capped = 0, added = 0;
for (const mesh of d.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices();
  const idx = Array.from(I.getArray()); const a = [0, 0, 0];
  const wk = new Map(), rep = [], key = (i) => { P.getElement(i, a); const k = a.map((v) => Math.round(v * 5000)).join(','); if (!wk.has(k)) { wk.set(k, wk.size); rep.push(i); } return wk.get(k); };
  const dir = new Map(), cnt = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const x = key(idx[t + k]), y = key(idx[t + (k + 1) % 3]); if (x === y) continue;
    const e = x < y ? `${x}_${y}` : `${y}_${x}`; cnt.set(e, (cnt.get(e) ?? 0) + 1); dir.set(e, [x, y]);
  }
  const edges = [...cnt.entries()].filter(([, c]) => c === 1).map(([e]) => dir.get(e)); // directed as they appear in their only triangle
  if (!edges.length) continue;
  // connected loops over the boundary edges
  const adj = new Map(); edges.forEach(([x, y], i) => { (adj.get(x) ?? adj.set(x, []).get(x)).push(i); (adj.get(y) ?? adj.set(y, []).get(y)).push(i); });
  const seen = new Set(); const loops = [];
  edges.forEach((_, i0) => { if (seen.has(i0)) return; const st = [i0], g = []; seen.add(i0); while (st.length) { const i = st.pop(); g.push(i); for (const v of edges[i]) for (const j of adj.get(v)) if (!seen.has(j)) { seen.add(j); st.push(j); } } loops.push(g); });
  const pos = Array.from(P.getArray()), nor = Array.from(N.getArray()), uv = Array.from(U.getArray());
  let nv = P.getCount();
  const addV = (p, n, u) => { pos.push(...p); nor.push(...n); uv.push(...u); return nv++; };
  for (const g of loops) {
    const vs = [...new Set(g.flatMap((i) => edges[i]))];
    const pv = (w) => { P.getElement(rep[w], a); return [...a]; };
    const c = [0, 1, 2].map((k) => vs.reduce((s, w) => s + pv(w)[k], 0) / vs.length);
    const nn = [0, 0, 0]; vs.forEach((w) => { N.getElement(rep[w], a); for (let k = 0; k < 3; k++) nn[k] += a[k]; });
    const ln = Math.hypot(...nn) || 1; const cn = nn.map((v) => v / ln);
    U.getElement(rep[vs[0]], a); const cu = [a[0], a[1]];
    const ci = addV(c, cn, cu);
    for (const i of g) {
      const [x, y] = edges[i]; // the existing triangle runs x -> y; the cap runs y -> x
      N.getElement(rep[x], a); const nx = [...a]; N.getElement(rep[y], a); const ny = [...a];
      const ix = addV(pv(x), nx, cu), iy = addV(pv(y), ny, cu);
      idx.push(iy, ix, ci); added++;
    }
    capped++;
  }
  P.setArray(new Float32Array(pos)); N.setArray(new Float32Array(nor)); U.setArray(new Float32Array(uv)); I.setArray(nv < 65536 ? new Uint16Array(idx) : new Uint32Array(idx));
}
await io.write(out, d);
console.log(JSON.stringify({ out, loopsCapped: capped, capTriangles: added, bytes: statSync(out).size }));
