// Offline QA of the processed Saturn prop GLBs.   node scripts/profileart/saturn-qa.mjs a.glb [b.glb ...]      env: M3D_TOOLS
// per model: meshes / materials / primitives, tris, verts, texture (size, format, alpha), bytes, bbox + base on y=0 + centred, connected pieces (by POSITION), floaters (pieces under 1 % of the tris),
// degenerate triangles, outward winding (signed volume) + normals-vs-face agreement, UV range, and the X-MIRROR error (nearest-neighbour distance from each vertex to the mirrored cloud; mean / p95 / max, in % of the longest side).
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { statSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions'); const sharp = req('sharp');
const rows = [];
for (const f of process.argv.slice(2)) {
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(f), root = doc.getRoot(), prims = root.listMeshes().flatMap((m) => m.listPrimitives());
  const prim = prims[0], P = prim.getAttribute('POSITION').getArray(), N = prim.getAttribute('NORMAL')?.getArray(), UV = prim.getAttribute('TEXCOORD_0').getArray(), I = prim.getIndices().getArray(), n = P.length / 3;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[v * 3 + k]); hi[k] = Math.max(hi[k], P[v * 3 + k]); }
  const longest = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  // pieces by position
  const key = (v) => `${Math.round(P[v * 3] * 1e4)},${Math.round(P[v * 3 + 1] * 1e4)},${Math.round(P[v * 3 + 2] * 1e4)}`, id = new Map(), par = [], gid = (k) => { if (!id.has(k)) { id.set(k, par.length); par.push(par.length); } return id.get(k); }, find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const vk = new Array(n); for (let v = 0; v < n; v++) vk[v] = gid(key(v));
  let vol = 0, degenerate = 0, agree = 0, chk = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; par[find(vk[b])] = find(vk[a]); par[find(vk[c])] = find(vk[a]);
    const A = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], B = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], C = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], ar = Math.hypot(...cr) / 2;
    if (ar < 1e-9) degenerate++;
    vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    if (N && ar > 1e-9) { chk++; if (cr[0] * N[a * 3] + cr[1] * N[a * 3 + 1] + cr[2] * N[a * 3 + 2] > 0) agree++; }
  }
  const cnt = new Map(); for (let t = 0; t < I.length; t += 3) { const r = find(vk[I[t]]); cnt.set(r, (cnt.get(r) ?? 0) + 1); } const pieces = [...cnt.values()].sort((a, b) => b - a);
  // X mirror error via a grid of the cloud
  const cell = longest / 40, g = new Map(), gk = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let v = 0; v < n; v++) { const k = gk(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); (g.get(k) ?? g.set(k, []).get(k)).push(v); }
  const errs = []; for (let v = 0; v < n; v++) { const x = -P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let best = 1e9; const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (const u of g.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) best = Math.min(best, Math.hypot(P[u * 3] - x, P[u * 3 + 1] - y, P[u * 3 + 2] - z)); errs.push(best === 1e9 ? cell * 2 : best); }
  errs.sort((a, b) => a - b); const pc = (q) => +(100 * errs[Math.floor(q * (errs.length - 1))] / longest).toFixed(2);
  let uvMin = 1e9, uvMax = -1e9; for (const u of UV) { uvMin = Math.min(uvMin, u); uvMax = Math.max(uvMax, u); }
  const tex = root.listTextures()[0], md = tex ? await sharp(Buffer.from(tex.getImage())).metadata() : null;
  rows.push({ file: f.split('/').pop(), meshes: root.listMeshes().length, prims: prims.length, materials: root.listMaterials().length, tris: I.length / 3, verts: n, bytes: statSync(f).size, tex: md && `${md.width}x${md.height} ${md.format} alpha=${md.hasAlpha}`, size: [0, 1, 2].map((k) => +(hi[k] - lo[k]).toFixed(3)), baseY: +lo[1].toFixed(4), centre: [+((lo[0] + hi[0]) / 2).toFixed(3), +((lo[2] + hi[2]) / 2).toFixed(3)], pieces: pieces.slice(0, 6), floaters: pieces.filter((c) => c < I.length / 3 * 0.01).length, degenerate, signedVolume: +vol.toFixed(4), normalsAgree: chk ? `${(100 * agree / chk).toFixed(1)}%` : 'n/a', uvRange: [+uvMin.toFixed(3), +uvMax.toFixed(3)], mirrorX_pctOfLongest: { mean: +(100 * errs.reduce((a, b) => a + b, 0) / errs.length / longest).toFixed(2), p95: pc(0.95), max: pc(1) } });
}
console.log(JSON.stringify(rows, null, 1));
