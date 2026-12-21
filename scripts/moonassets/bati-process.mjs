// Raw Tripo GLB of the Moon Bati (winged) -> game GLB: weld, decimate (<= TRIS), orient the face to +z, split the fused mesh into
// body + two wings (nodes `body`, `wingL`, `wingR`, each wing's origin = its hinge, so flapping is an open/close swing about y), regraded texture (1024 jpeg), feet at y=0.
//   node scripts/moonassets/bati-process.mjs raw.glb graded.jpg out.glb [--tris 1450] [--mirror]   env: M3D_TOOLS
// --mirror (tried, NOT used): the raw multiview model is flat on its right side (no right picture was sent); mirroring the good half across z=0 also mirrors the swirl into a vase-like neck, so the plain model is used and its good side is the left side (+x after orienting), the side that faces the player when Bati follows on the right.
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
if (rest.includes('--mirror')) { // build the symmetric body from the good half (z <= 0): clamp the cut vertices to the plane, add the mirrored copy with reversed winding, weld the seam
  const pr = d.getRoot().listMeshes()[0].listPrimitives()[0];
  const P0 = pr.getAttribute('POSITION'), N0 = pr.getAttribute('NORMAL'), U0 = pr.getAttribute('TEXCOORD_0'), I0 = pr.getIndices().getArray();
  // clip every triangle against the plane z = 0 (keep z <= 0), interpolating position, normal and uv, so the seam is exact; then mirror the result
  const V = (i) => { const p = [0, 0, 0], n = [0, 0, 0], u = [0, 0]; P0.getElement(i, p); N0.getElement(i, n); U0.getElement(i, u); return [...p, ...n, ...u]; }; // 8 floats
  const lerp = (A, B, t) => A.map((x, k) => x + (B[k] - x) * t);
  const tris = [];
  for (let t = 0; t < I0.length; t += 3) {
    const poly = [V(I0[t]), V(I0[t + 1]), V(I0[t + 2])], out = [];
    for (let k = 0; k < 3; k++) {
      const A = poly[k], B = poly[(k + 1) % 3], ina = A[2] <= 0, inb = B[2] <= 0;
      if (ina) out.push(A);
      if (ina !== inb) { const c = lerp(A, B, (0 - A[2]) / (B[2] - A[2])); c[2] = 0; out.push(c); }
    }
    for (let k = 1; k + 1 < out.length; k++) tris.push([out[0], out[k], out[k + 1]]);
  }
  const m = tris.length * 3;
  const pos = new Float32Array(m * 6), nor = new Float32Array(m * 6), uv = new Float32Array(m * 4), idx = new Uint32Array(m * 2);
  tris.forEach((T, i) => T.forEach((v, k) => {
    const j = i * 3 + k;
    pos.set([v[0], v[1], v[2]], j * 3); pos.set([v[0], v[1], -v[2]], (m + j) * 3);
    nor.set([v[3], v[4], v[5]], j * 3); nor.set([v[3], v[4], -v[5]], (m + j) * 3);
    uv.set([v[6], v[7]], j * 2); uv.set([v[6], v[7]], (m + j) * 2);
    idx[j] = j; idx[m + i * 3 + (k === 1 ? 2 : k === 2 ? 1 : 0)] = m + j; // mirrored copy: reversed winding
  }));
  pr.getAttribute('POSITION').setArray(pos); pr.getAttribute('NORMAL').setArray(nor); pr.getAttribute('TEXCOORD_0').setArray(uv); pr.getIndices().setArray(idx);
  await d.transform(weld({ tolerance: 1e-5 }));
}
const before = count();
// the split loses a few triangles to the rounding of the cut: aim a little above so the final count stays within the budget
await d.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TRIS / before, error: 0.05, lockBorder: false }), prune());
const root = d.getRoot(); const mesh = root.listMeshes()[0]; const prim = mesh.listPrimitives()[0];
const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0'), idx = prim.getIndices().getArray();
const pos = [], nor = [], uv = []; const a = [0, 0, 0], n = [0, 0, 0], u = [0, 0];
for (let i = 0; i < P.getCount(); i++) { P.getElement(i, a); N.getElement(i, n); U.getElement(i, u); pos.push([-a[2], a[1], a[0]]); nor.push([-n[2], n[1], n[0]]); uv.push([u[0], u[1]]); } // Tripo's face looks +x: x' = -z, z' = x puts it on +z
const WING_X = 0.31;
const groups = { body: [], L: [], R: [] };
for (let t = 0; t < idx.length; t += 3) {
  const v = [idx[t], idx[t + 1], idx[t + 2]].map((i) => pos[i]);
  const cx = (v[0][0] + v[1][0] + v[2][0]) / 3, cz = (v[0][2] + v[1][2] + v[2][2]) / 3;
  const e1 = v[1].map((c, i) => c - v[0][i]), e2 = v[2].map((c, i) => c - v[0][i]);
  const nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const nl = Math.hypot(...nrm) || 1;
  // a wing plate faces front / back (normal along z); the body's own side patches near the same x face sideways, so they stay with the body
  const plate = Math.abs(nrm[2] / nl) > 0.5 || Math.abs(cx) > 0.40;
  groups[Math.abs(cx) > WING_X && cz < 0.08 && plate ? (cx > 0 ? 'L' : 'R') : 'body'].push(idx[t], idx[t + 1], idx[t + 2]);
}
// the cut also catches patches of the body's own side: keep only the biggest connected piece of each wing group as the wing, give the rest back to the body
for (const k of ['L', 'R']) {
  const g = groups[k], par = new Map(); const pk = (i) => pos[i].map((c) => Math.round(c * 2000)).join(','); const f = (a) => { let r = a; while (par.has(r)) r = par.get(r); while (par.has(a) && par.get(a) !== r) { const n = par.get(a); par.set(a, r); a = n; } return r; };
  for (let i = 0; i < g.length; i += 3) for (const j of [1, 2]) { const a = f(pk(g[i])), b = f(pk(g[i + j])); if (a !== b) par.set(a, b); }
  const comp = new Map(); for (let i = 0; i < g.length; i += 3) { const r = f(pk(g[i])); (comp.get(r) ?? comp.set(r, []).get(r)).push(i); }
  const big = [...comp.entries()].sort((a, b) => b[1].length - a[1].length)[0][0];
  console.error(k, "pieces", [...comp.values()].map((v) => v.length).sort((a, b) => b - a).slice(0, 8).join(","));
  const keep = []; for (const [r, list] of comp) for (const i of list) (r === big ? keep : groups.body).push(g[i], g[i + 1], g[i + 2]);
  groups[k] = keep;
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
