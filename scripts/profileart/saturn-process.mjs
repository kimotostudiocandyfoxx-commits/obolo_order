// Raw Tripo SATURN prop GLB (trike body / gramophone house / mic cottage) -> a placeable model: ONE mesh, ONE material, texture <= 1024 JPEG, base on y=0, centred in x/z, facing +z, scaled so the height (or the longest side with --axis max) is 1.0. Copy of a3d-process.mjs plus --cutbelow and --axis.
//   node scripts/profileart/saturn-process.mjs raw.glb out.glb [--yaw 0] [--tris 6000] [--axis y|max (0=y,1=max)] [--cutbelow 0.12 = drop triangles lying wholly in the bottom 12% of the height (the base record disc / ground slab that stays procedural)]
//   (a3d options still work: [--tex 1024] [--q 88] [--uvw 4] [--err 0.05] [--hull 0])     env: M3D_TOOLS
// Prints one JSON line: tris before/after, size, bytes, open-edge ratio, winding-vs-normal check, materials, texture size. The texture is NOT graded (the recolour needs the painter's own colours).
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { statSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO, Document } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dequantize, weld, dedup, flatten, join: joinMeshes } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptDecoder } = req('meshoptimizer');
const sharp = req('sharp');
const [inp, out, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.includes(`--${k}`) ? Number(rest[rest.indexOf(`--${k}`) + 1]) : d);
const TRIS = arg('tris', 6000), CUT = arg('cutbelow', 0), AXMAX = arg('axis', 0) === 1, TEX = arg('tex', 1024), YAW = arg('yaw', 0) * Math.PI / 180, Q = arg('q', 88), HULL = arg('hull', 0), ERR = arg('err', 0.05), UVW = arg('uvw', 4);
await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
const nMeshes = doc.getRoot().listMeshes().length, nMats = doc.getRoot().listMaterials().length;
await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const mat0 = doc.getRoot().listMaterials()[0];
const pos = Array.from(prim.getAttribute('POSITION').getArray()), uv = Array.from(prim.getAttribute('TEXCOORD_0').getArray()), idx = Array.from(prim.getIndices().getArray());
const nor = prim.getAttribute('NORMAL') ? Array.from(prim.getAttribute('NORMAL').getArray()) : new Array(pos.length).fill(0);
const before = idx.length / 3;
const A = []; for (let v = 0; v < pos.length / 3; v++) A.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2], uv[v * 2], uv[v * 2 + 1]);
let I = idx, P = pos, At = A;
if (before > TRIS) {
  const [ni] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), new Float32Array(pos), 3, new Float32Array(A), 5, [0.5, 0.5, 0.5, UVW, UVW], null, TRIS * 3, ERR, []);
  const map = new Map(); P = []; At = []; I = [];
  for (const v of ni) { if (!map.has(v)) { map.set(v, P.length / 3); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); At.push(...A.slice(v * 5, v * 5 + 5)); } I.push(map.get(v)); }
}
let n = P.length / 3; const c = Math.cos(YAW), s = Math.sin(YAW);
let X = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
for (let v = 0; v < n; v++) {
  const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], a = x * c + z * s, b = -x * s + z * c;
  X[v * 3] = a; X[v * 3 + 1] = y; X[v * 3 + 2] = b;
  for (const [k, val] of [[0, a], [1, y], [2, b]]) { lo[k] = Math.min(lo[k], val); hi[k] = Math.max(hi[k], val); }
  N[v * 3] = At[v * 5] * c + At[v * 5 + 2] * s; N[v * 3 + 1] = At[v * 5 + 1]; N[v * 3 + 2] = -At[v * 5] * s + At[v * 5 + 2] * c; U[v * 2] = At[v * 5 + 3]; U[v * 2 + 1] = At[v * 5 + 4];
}
if (CUT > 0) { // drop the base slab: keep triangles with at least one vertex above the threshold, compact the vertices, refit the bounds
  const thr = lo[1] + CUT * (hi[1] - lo[1]), map = new Map(), nI = [], nX = [], nU = [], nA = [];
  for (let t = 0; t < I.length; t += 3) { if (Math.max(X[I[t] * 3 + 1], X[I[t + 1] * 3 + 1], X[I[t + 2] * 3 + 1]) < thr) continue; for (let k = 0; k < 3; k++) { const v = I[t + k]; if (!map.has(v)) { map.set(v, nX.length / 3); nX.push(X[v * 3], X[v * 3 + 1], X[v * 3 + 2]); nU.push(U[v * 2], U[v * 2 + 1]); nA.push(...At.slice(v * 5, v * 5 + 5)); } nI.push(map.get(v)); } }
  I = nI; X = new Float32Array(nX); U = new Float32Array(nU); At = nA; n = nX.length / 3; N = new Float32Array(n * 3);
  lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9]; for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], X[v * 3 + k]); hi[k] = Math.max(hi[k], X[v * 3 + k]); }
}
// recompute smooth normals from the decimated geometry (the simplifier's attribute normals drift)
N.fill(0);
for (let t = 0; t < I.length; t += 3) { const [a, b, d] = [I[t], I[t + 1], I[t + 2]]; const ux = X[b * 3] - X[a * 3], uy = X[b * 3 + 1] - X[a * 3 + 1], uz = X[b * 3 + 2] - X[a * 3 + 2], vx = X[d * 3] - X[a * 3], vy = X[d * 3 + 1] - X[a * 3 + 1], vz = X[d * 3 + 2] - X[a * 3 + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, d]) { N[q * 3] += nx; N[q * 3 + 1] += ny; N[q * 3 + 2] += nz; } }
for (let v = 0; v < n; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; N[v * 3] /= l; N[v * 3 + 1] /= l; N[v * 3 + 2] /= l; }
const K = 1 / (AXMAX ? Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : hi[1] - lo[1]), bx = (lo[0] + hi[0]) / 2, bz = (lo[2] + hi[2]) / 2;
for (let v = 0; v < n; v++) { X[v * 3] = (X[v * 3] - bx) * K; X[v * 3 + 1] = (X[v * 3 + 1] - lo[1]) * K; X[v * 3 + 2] = (X[v * 3 + 2] - bz) * K; }
const size = [(hi[0] - lo[0]) * K, (hi[1] - lo[1]) * K, (hi[2] - lo[2]) * K];
const E = new Map(); let flipped = 0;
for (let t = 0; t < I.length; t += 3) {
  const [a, b, d] = [I[t], I[t + 1], I[t + 2]];
  for (const [p, q] of [[a, b], [b, d], [d, a]]) { const k = p < q ? p * n + q : q * n + p; E.set(k, (E.get(k) ?? 0) + 1); }
}
// winding vs the ORIGINAL (pre-simplify) vertex normals as a sanity check on the first mesh
let wrong = 0, chk = 0;
for (let t = 0; t < I.length; t += 3) { const [a, b, d] = [I[t], I[t + 1], I[t + 2]]; const ox = [At[a * 5], At[a * 5 + 1], At[a * 5 + 2]]; if (!ox[0] && !ox[1] && !ox[2]) continue; chk++; const ux = X[b * 3] - X[a * 3], uy = X[b * 3 + 1] - X[a * 3 + 1], uz = X[b * 3 + 2] - X[a * 3 + 2], vx = X[d * 3] - X[a * 3], vy = X[d * 3 + 1] - X[a * 3 + 1], vz = X[d * 3 + 2] - X[a * 3 + 2]; const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; if (fx * At[a * 5] + fy * At[a * 5 + 1] + fz * At[a * 5 + 2] < 0) wrong++; }
let open = 0; for (const v of E.values()) if (v === 1) open++;
const tex0 = mat0.getBaseColorTexture();
const base = await sharp(Buffer.from(tex0.getImage())).resize(TEX, TEX, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const srcTex = (await sharp(Buffer.from(tex0.getImage())).metadata());
const jpg = await sharp(base.data, { raw: { width: base.info.width, height: base.info.height, channels: 3 } }).jpeg({ quality: Q, mozjpeg: true }).toBuffer();
const od = new Document(); const buf = od.createBuffer();
const texture = od.createTexture('albedo').setImage(new Uint8Array(jpg)).setMimeType('image/jpeg');
const material = od.createMaterial('animal').setBaseColorTexture(texture).setRoughnessFactor(1).setMetallicFactor(0).setDoubleSided(false);
const acc = (arr, type) => od.createAccessor().setBuffer(buf).setType(type).setArray(arr);
const p = od.createPrimitive().setMaterial(material).setAttribute('POSITION', acc(X, 'VEC3')).setAttribute('NORMAL', acc(N, 'VEC3')).setAttribute('TEXCOORD_0', acc(U, 'VEC2')).setIndices(acc(new Uint16Array(I), 'SCALAR'));
const scene = od.createScene('s'); scene.addChild(od.createNode('animal').setMesh(od.createMesh('animal').addPrimitive(p)));
await io.write(out, od);
console.log(JSON.stringify({ out, rawMeshes: nMeshes, rawMaterials: nMats, trisBefore: before, tris: I.length / 3, verts: n, size: size.map((x) => +x.toFixed(3)), openEdgeRatio: +(open / E.size).toFixed(3), windingVsNormal: `${wrong}/${chk}`, rawTex: `${srcTex.width}x${srcTex.height}`, tex: `${base.info.width}x${base.info.height}`, bytes: statSync(out).size, texBytes: jpg.length }));
