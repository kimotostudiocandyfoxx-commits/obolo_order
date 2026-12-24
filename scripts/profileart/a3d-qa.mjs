// Offline geometry / texture QA of processed animal GLBs.   node scripts/profileart/a3d-qa.mjs <dir> <animal...>      env: M3D_TOOLS
// per model: meshes / materials / tris / verts / texture size, bbox + feet on y=0 + height 1, signed volume (outward winding), texel density spread (3D area vs UV area per triangle: p5 / p50 / p95 and the share of triangles under half the median = stretched),
// UV islands (seams), degenerate triangles, open-edge ratio by POSITION (real holes, UV seams excluded).
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { statSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions'); const sharp = req('sharp');
const [dir, ...animals] = process.argv.slice(2); const rows = [];
for (const a of animals) {
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(`${dir}/${a}.glb`); const root = doc.getRoot();
  const prim = root.listMeshes()[0].listPrimitives()[0]; const P = prim.getAttribute('POSITION').getArray(), UV = prim.getAttribute('TEXCOORD_0').getArray(), I = prim.getIndices().getArray();
  const img = root.listMaterials()[0].getBaseColorTexture().getImage(); const md = await sharp(Buffer.from(img)).metadata(); const T = md.width;
  const n = P.length / 3; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[v * 3 + k]); hi[k] = Math.max(hi[k], P[v * 3 + k]); }
  let vol = 0, degenerate = 0; const dens = []; const key = (v) => `${Math.round(P[v * 3] * 1e4)},${Math.round(P[v * 3 + 1] * 1e4)},${Math.round(P[v * 3 + 2] * 1e4)}`; const E = new Map(); const uf = new Int32Array(n).map((_, i) => i); const find = (x) => { while (uf[x] !== x) { uf[x] = uf[uf[x]]; x = uf[x]; } return x; };
  for (let t = 0; t < I.length; t += 3) {
    const [a0, b0, c0] = [I[t], I[t + 1], I[t + 2]]; const A = [P[a0 * 3], P[a0 * 3 + 1], P[a0 * 3 + 2]], B = [P[b0 * 3], P[b0 * 3 + 1], P[b0 * 3 + 2]], C = [P[c0 * 3], P[c0 * 3 + 1], P[c0 * 3 + 2]];
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]; const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const area = Math.hypot(...cr) / 2;
    vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    const ua = Math.abs((UV[b0 * 2] - UV[a0 * 2]) * (UV[c0 * 2 + 1] - UV[a0 * 2 + 1]) - (UV[c0 * 2] - UV[a0 * 2]) * (UV[b0 * 2 + 1] - UV[a0 * 2 + 1])) / 2 * T * T;
    if (area < 1e-9 || ua < 1e-6) degenerate++; else dens.push(Math.sqrt(ua / area));
    for (const [p, q] of [[a0, b0], [b0, c0], [c0, a0]]) { const kp = key(p), kq = key(q); const k = kp < kq ? kp + '|' + kq : kq + '|' + kp; E.set(k, (E.get(k) ?? 0) + 1); }
    uf[find(a0)] = find(b0); uf[find(b0)] = find(c0);
  }
  dens.sort((x, y) => x - y); const q = (f) => dens[Math.floor(f * (dens.length - 1))]; const med = q(0.5); let open = 0; for (const v of E.values()) if (v === 1) open++;
  const isl = new Set(); for (let v = 0; v < n; v++) isl.add(find(v));
  rows.push({ animal: a, meshes: root.listMeshes().length, materials: root.listMaterials().length, tris: I.length / 3, verts: n, tex: `${md.width}x${md.height}`, bytes: statSync(`${dir}/${a}.glb`).size, size: [0, 1, 2].map((k) => +(hi[k] - lo[k]).toFixed(3)), minY: +lo[1].toFixed(4), signedVolume: +vol.toFixed(4), degenerate, texelDensity: { p5: +q(0.05).toFixed(0), p50: +med.toFixed(0), p95: +q(0.95).toFixed(0), stretchedPct: +((100 * dens.filter((d) => d < med * 0.5).length) / dens.length).toFixed(2) }, uvIslands: isl.size, openEdgeByPositionPct: +((100 * open) / E.size).toFixed(2) });
}
console.log(JSON.stringify(rows, null, 1));
