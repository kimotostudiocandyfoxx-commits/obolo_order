// The plaza body from the Tripo turnaround of the shared 2D body (HEAD3D-3B.md §5): node scripts/head3d/body-derive.mjs body-raw.glb out.glb [--tris 4000] [--tex 1024] [--gem 0.4026]
// 1. front -> +z (the raw front is +x: rotate -90 deg about y), feet at y 0, centred in x / z; 2. uniform scale so the clasp (the blue gem) is at --gem figure units above the feet
//    (the 2D figure's clasp height 373.6 px of 730 x FIGURE_H 0.7867); 3. UV-preserving edge collapse to --tris, texture --tex webp; plain floats (the plaza's GLTFLoader has no meshopt decoder).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const req = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/x.js`);
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dequantize, weld, dedup, prune, textureCompress, flatten, join: joinM, simplify } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptDecoder } = req('meshoptimizer'); const sharp = req('sharp');
const [inp, outp, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.includes(`--${k}`) ? Number(rest[rest.indexOf(`--${k}`) + 1]) : d);
const TRIS = arg('tris', 4000), TEX = arg('tex', 1024), GEM = arg('gem', 0.4026);
await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
await doc.transform(dequantize(), dedup(), flatten(), joinM(), weld({ tolerance: 0.00001 }));
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), n = P.getCount();
const node = doc.getRoot().listNodes().find((x) => x.getMesh());
// world positions first
const M = node ? node.getWorldMatrix() : null; const v = [0, 0, 0];
const pos = new Float32Array(n * 3);
for (let i = 0; i < n; i++) { P.getElement(i, v); const [x, y, z] = v; pos[i * 3] = M ? M[0] * x + M[4] * y + M[8] * z + M[12] : x; pos[i * 3 + 1] = M ? M[1] * x + M[5] * y + M[9] * z + M[13] : y; pos[i * 3 + 2] = M ? M[2] * x + M[6] * y + M[10] * z + M[14] : z; }
if (node) { node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
// the raw front is +x: rotate -90 degrees about y (x' = -z, z' = x), like the heads
for (let i = 0; i < n; i++) { const x = pos[i * 3], z = pos[i * 3 + 2]; pos[i * 3] = -z; pos[i * 3 + 2] = x; }
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i * 3 + k]); mx[k] = Math.max(mx[k], pos[i * 3 + k]); }
// the clasp: the top-most cluster of blue texels, found through the UVs
const img = prim.getMaterial().getBaseColorTexture().getImage(); const UV = prim.getAttribute('TEXCOORD_0');
const { data: tex, info } = await sharp(Buffer.from(img)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
// UV -> 3D lookup: rasterise every triangle into a 1024 x 1024 map of (y, front-facing flag), then read it at the blue texels (the gem is too small for vertex sampling)
const R = 1024, ymap = new Float32Array(R * R).fill(NaN), front = new Uint8Array(R * R); const IDX = prim.getIndices(); const uvv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { }
const uu = [0, 0]; for (let i = 0; i < n; i++) { UV.getElement(i, uu); uvv[i * 2] = uu[0]; uvv[i * 2 + 1] = uu[1]; }
const cz0 = (mn[2] + mx[2]) / 2;
for (let f = 0; f < IDX.getCount(); f += 3) {
  const ia = IDX.getScalar(f), ib = IDX.getScalar(f + 1), ic = IDX.getScalar(f + 2);
  const ax = uvv[ia * 2] * R, ay = uvv[ia * 2 + 1] * R, bx = uvv[ib * 2] * R, by = uvv[ib * 2 + 1] * R, cx_ = uvv[ic * 2] * R, cy_ = uvv[ic * 2 + 1] * R;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx_))), x1 = Math.min(R - 1, Math.ceil(Math.max(ax, bx, cx_))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy_))), y1 = Math.min(R - 1, Math.ceil(Math.max(ay, by, cy_)));
  const den = (by - cy_) * (ax - cx_) + (cx_ - bx) * (ay - cy_); if (Math.abs(den) < 1e-9) continue;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const l1 = ((by - cy_) * (x + 0.5 - cx_) + (cx_ - bx) * (y + 0.5 - cy_)) / den, l2 = ((cy_ - ay) * (x + 0.5 - cx_) + (ax - cx_) * (y + 0.5 - cy_)) / den, l3 = 1 - l1 - l2;
    if (l1 < 0 || l2 < 0 || l3 < 0) continue;
    ymap[y * R + x] = l1 * pos[ia * 3 + 1] + l2 * pos[ib * 3 + 1] + l3 * pos[ic * 3 + 1];
    front[y * R + x] = l1 * pos[ia * 3 + 2] + l2 * pos[ib * 3 + 2] + l3 * pos[ic * 3 + 2] > cz0 ? 1 : 0;
  }
}
const blue = [];
for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const o = ((Math.floor((y / R) * info.height)) * info.width + Math.floor((x / R) * info.width)) * 4; if (!Number.isNaN(ymap[y * R + x]) && front[y * R + x] && tex[o + 2] > tex[o] + 50 && tex[o + 2] > tex[o + 1] + 20) blue.push(ymap[y * R + x]); }
let cov = 0; for (let i = 0; i < R * R; i++) if (!Number.isNaN(ymap[i])) cov++; console.error('blue texels', blue.length, 'covered', cov, 'uv sample', uvv[0], uvv[1], uvv[2], uvv[3], 'tex', info.width, info.height, info.channels);
blue.sort((a, b) => b - a);
const top = blue[0], gemY = blue.filter((y) => y > top - (mx[1] - mn[1]) * 0.06).reduce((s, y) => s + y, 0) / blue.filter((y) => y > top - (mx[1] - mn[1]) * 0.06).length;
const k = GEM / (gemY - mn[1]);
const cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2;
for (let i = 0; i < n; i++) { pos[i * 3] = (pos[i * 3] - cx) * k; pos[i * 3 + 1] = (pos[i * 3 + 1] - mn[1]) * k; pos[i * 3 + 2] = (pos[i * 3 + 2] - cz) * k; }
for (let i = 0; i < n; i++) { P.setElement(i, [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]); }
if (N) for (let i = 0; i < n; i++) { N.getElement(i, v); N.setElement(i, [-v[2], v[1], v[0]]); }
// the pivot (cx, cz) is the box centre: the feet are centred
console.log(JSON.stringify({ scale: +k.toFixed(4), gemSeenY: +gemY.toFixed(4), height: +((mx[1] - mn[1]) * k).toFixed(4), halfWidth: +(((mx[0] - mn[0]) / 2) * k).toFixed(4), depth: +((mx[2] - mn[2]) * k).toFixed(4) }));
const tri = (d) => d.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
for (let t = 0, ratio = TRIS / tri(doc); tri(doc) > TRIS * 1.1 && t < 4; t++, ratio *= 0.8) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, ratio), error: 0.02, lockBorder: false }));
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [TEX, TEX], quality: 85 }), prune());
for (const m of doc.getRoot().listMaterials()) { m.setMetallicFactor(0); m.setRoughnessFactor(1); }
writeFileSync(outp, Buffer.from(await io.writeBinary(doc)));
console.log(JSON.stringify({ tris: Math.round(tri(doc)), bytes: (await import('node:fs')).statSync(outp).size }));
