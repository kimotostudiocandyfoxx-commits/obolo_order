// Raw Tripo SATURN prop GLB (trike body / gramophone house / mic cottage) -> a placeable model: ONE mesh, ONE material, texture <= 1024 JPEG, base on y=0, centred in x/z, facing +z, scaled so the height (or the longest side with --axis max) is 1.0. Copy of a3d-process.mjs plus --cutbelow and --axis.
//   node scripts/profileart/saturn-process.mjs raw.glb out.glb [--yaw 0] [--tris 6000] [--axis y|max (0=y,1=max)] [--cutbelow 0.12 = drop triangles lying wholly in the bottom 12% of the height (the base record disc / ground slab that stays procedural)]
//   [--clip r,ymax,cx,cz,any = after the cut (model height 1.0, y from the base) drop triangles whose centroid (any=1: ANY vertex) is below ymax AND farther than r from the vertical axis (cx,cz): the tonearm boardwalk / ground ring of the house]
//   [--pivotband a,b = put the x/z pivot on the middle of the bounding box of the vertices between a and b of the height (e.g. the cabinet walls) instead of the whole bounding box (a boardwalk / bunting would pull the pivot off the building)]
//   [--sym 1 = pull the vertices towards an X-mirror (each vertex meets the mirror image of the vertex nearest to its own mirror position; reciprocal pairs become exactly symmetric): Tripo bodies are ~1-6 % off; use for the trike, positions only (the texture keeps its own asymmetry)]
//   [--scale S = multiply the normalised size (height 1.0 / longest side 1.0) by S: world units, 1 unit = one rider figure height]
//   [--keep N = after the cut keep only the N biggest connected pieces (components by POSITION, UV seams do not split): drops the posts / leaves / bunting that floated once the ground was cut]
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
const TRIS = arg('tris', 6000), CUT = arg('cutbelow', 0), KEEP = arg('keep', 0), SCALE = arg('scale', 1), SYM = arg('sym', 0), PB = rest.includes('--pivotband') ? rest[rest.indexOf('--pivotband') + 1].split(',').map(Number) : null, CLIP = rest.includes('--clip') ? rest[rest.indexOf('--clip') + 1].split(',').map(Number) : null,  AXMAX = arg('axis', 0) === 1, TEX = arg('tex', 1024), YAW = arg('yaw', 0) * Math.PI / 180, Q = arg('q', 88), HULL = arg('hull', 0), ERR = arg('err', 0.05), UVW = arg('uvw', 4);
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
  At[v * 5] = N[v * 3]; At[v * 5 + 2] = N[v * 3 + 2]; // keep the source normals in the rotated frame (the winding check below)
}
if (CUT > 0) { // drop the base slab: keep triangles with at least one vertex above the threshold, compact the vertices, refit the bounds
  const thr = lo[1] + CUT * (hi[1] - lo[1]), map = new Map(), nI = [], nX = [], nU = [], nA = [];
  for (let t = 0; t < I.length; t += 3) { if (Math.max(X[I[t] * 3 + 1], X[I[t + 1] * 3 + 1], X[I[t + 2] * 3 + 1]) < thr) continue; for (let k = 0; k < 3; k++) { const v = I[t + k]; if (!map.has(v)) { map.set(v, nX.length / 3); nX.push(X[v * 3], X[v * 3 + 1], X[v * 3 + 2]); nU.push(U[v * 2], U[v * 2 + 1]); nA.push(...At.slice(v * 5, v * 5 + 5)); } nI.push(map.get(v)); } }
  I = nI; X = new Float32Array(nX); U = new Float32Array(nU); At = nA; n = nX.length / 3; N = new Float32Array(n * 3);
  lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9]; for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], X[v * 3 + k]); hi[k] = Math.max(hi[k], X[v * 3 + k]); }
}
const keepBig = () => { // keep the N biggest position-connected components (floaters left by the cut are dropped), compact, refit the bounds
  const key = (v) => `${Math.round(X[v * 3] * 1e4)},${Math.round(X[v * 3 + 1] * 1e4)},${Math.round(X[v * 3 + 2] * 1e4)}`, id = new Map(), par = [];
  const gid = (k) => { if (!id.has(k)) { id.set(k, par.length); par.push(par.length); } return id.get(k); }, find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const vk = new Array(n); for (let v = 0; v < n; v++) vk[v] = gid(key(v));
  for (let t = 0; t < I.length; t += 3) { const a = find(vk[I[t]]); par[find(vk[I[t + 1]])] = a; par[find(vk[I[t + 2]])] = a; }
  const cnt = new Map(); for (let t = 0; t < I.length; t += 3) { const r = find(vk[I[t]]); cnt.set(r, (cnt.get(r) ?? 0) + 1); }
  const keep = new Set([...cnt.entries()].sort((p, q) => q[1] - p[1]).slice(0, KEEP).map((e) => e[0])), map = new Map(), nI = [], nX = [], nU = [], nA = [];
  for (let t = 0; t < I.length; t += 3) { if (!keep.has(find(vk[I[t]]))) continue; for (let k = 0; k < 3; k++) { const v = I[t + k]; if (!map.has(v)) { map.set(v, nX.length / 3); nX.push(X[v * 3], X[v * 3 + 1], X[v * 3 + 2]); nU.push(U[v * 2], U[v * 2 + 1]); nA.push(...At.slice(v * 5, v * 5 + 5)); } nI.push(map.get(v)); } }
  console.error(`keep ${KEEP}/${cnt.size} components, dropped ${(I.length - nI.length) / 3} tris`);
  I = nI; X = new Float32Array(nX); U = new Float32Array(nU); At = nA; n = nX.length / 3; N = new Float32Array(n * 3);
  lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9]; for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], X[v * 3 + k]); hi[k] = Math.max(hi[k], X[v * 3 + k]); }
};
if (KEEP > 0) keepBig();
if (CLIP) { // work in the normalised frame (height 1.0 when --axis 0): drop the low, far triangles
  const h = hi[1] - lo[1], [cr, cy, cx = 0, cz = 0, anyV = 0] = CLIP, nI = [];
  let bx0 = (lo[0] + hi[0]) / 2, bz0 = (lo[2] + hi[2]) / 2; // the clip axis = the middle of the --pivotband walls when given (so (cx, cz) = 0 means "the building"), else the bounding box middle
  if (PB) { const y0 = lo[1] + PB[0] * h, y1 = lo[1] + PB[1] * h; let a = [1e9, -1e9, 1e9, -1e9]; for (const v of new Set(I)) if (X[v * 3 + 1] >= y0 && X[v * 3 + 1] <= y1) a = [Math.min(a[0], X[v * 3]), Math.max(a[1], X[v * 3]), Math.min(a[2], X[v * 3 + 2]), Math.max(a[3], X[v * 3 + 2])]; bx0 = (a[0] + a[1]) / 2; bz0 = (a[2] + a[3]) / 2; }
  for (let t = 0; t < I.length; t += 3) { let mx = 0, my = 0, mz = 0; for (let k = 0; k < 3; k++) { mx += X[I[t + k] * 3]; my += X[I[t + k] * 3 + 1]; mz += X[I[t + k] * 3 + 2]; } mx /= 3; my /= 3; mz /= 3; if (anyV ? [0, 1, 2].some((k) => { const v = I[t + k]; return (X[v * 3 + 1] - lo[1]) / h < cy && Math.hypot((X[v * 3] - bx0) / h - cx, (X[v * 3 + 2] - bz0) / h - cz) > cr; }) : (my - lo[1]) / h < cy && Math.hypot((mx - bx0) / h - cx, (mz - bz0) / h - cz) > cr) continue; nI.push(I[t], I[t + 1], I[t + 2]); }
  console.error(`clip dropped ${(I.length - nI.length) / 3} tris`); I = nI; lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9]; { const used = new Set(I); for (const v of used) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], X[v * 3 + k]); hi[k] = Math.max(hi[k], X[v * 3 + k]); } }
}
if (CLIP && KEEP > 0) keepBig();
if (SYM) { // X-mirror pull (before the bbox / normals are finalised, so the pivot refits): positions only
  const cell = 0.02 * Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), g = new Map(), gk = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`, cx = (lo[0] + hi[0]) / 2;
  for (let v = 0; v < n; v++) { const k = gk(X[v * 3], X[v * 3 + 1], X[v * 3 + 2]); (g.get(k) ?? g.set(k, []).get(k)).push(v); }
  const nn = (x, y, z) => { let best = -1, bd = 1e9; for (let r = 1; r <= 3 && best < 0; r++) { const a = Math.floor(x / cell), b = Math.floor(y / cell), c = Math.floor(z / cell); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) for (const u of g.get(`${a + i},${b + j},${c + k}`) ?? []) { const d = Math.hypot(X[u * 3] - x, X[u * 3 + 1] - y, X[u * 3 + 2] - z); if (d < bd) { bd = d; best = u; } } } return best; };
  const nx = new Float32Array(X); for (let v = 0; v < n; v++) { const mx = 2 * cx - X[v * 3], u = nn(mx, X[v * 3 + 1], X[v * 3 + 2]); if (u < 0) continue; nx[v * 3] = (X[v * 3] + (2 * cx - X[u * 3])) / 2; nx[v * 3 + 1] = (X[v * 3 + 1] + X[u * 3 + 1]) / 2; nx[v * 3 + 2] = (X[v * 3 + 2] + X[u * 3 + 2]) / 2; }
  X = nx; lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9]; for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], X[v * 3 + k]); hi[k] = Math.max(hi[k], X[v * 3 + k]); }
}
// recompute smooth normals from the decimated geometry (the simplifier's attribute normals drift)
N.fill(0);
for (let t = 0; t < I.length; t += 3) { const [a, b, d] = [I[t], I[t + 1], I[t + 2]]; const ux = X[b * 3] - X[a * 3], uy = X[b * 3 + 1] - X[a * 3 + 1], uz = X[b * 3 + 2] - X[a * 3 + 2], vx = X[d * 3] - X[a * 3], vy = X[d * 3 + 1] - X[a * 3 + 1], vz = X[d * 3 + 2] - X[a * 3 + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, d]) { N[q * 3] += nx; N[q * 3 + 1] += ny; N[q * 3 + 2] += nz; } }
for (let v = 0; v < n; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; N[v * 3] /= l; N[v * 3 + 1] /= l; N[v * 3 + 2] /= l; }
const K = SCALE / (AXMAX ? Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : hi[1] - lo[1]), [bx, bz] = (() => { if (!PB) return [(lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2]; const y0 = lo[1] + PB[0] * (hi[1] - lo[1]), y1 = lo[1] + PB[1] * (hi[1] - lo[1]); let a = [1e9, -1e9, 1e9, -1e9]; for (let v = 0; v < n; v++) if (X[v * 3 + 1] >= y0 && X[v * 3 + 1] <= y1) { a = [Math.min(a[0], X[v * 3]), Math.max(a[1], X[v * 3]), Math.min(a[2], X[v * 3 + 2]), Math.max(a[3], X[v * 3 + 2])]; } return [(a[0] + a[1]) / 2, (a[2] + a[3]) / 2]; })();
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
