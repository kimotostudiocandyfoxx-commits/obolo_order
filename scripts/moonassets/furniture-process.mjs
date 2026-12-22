// Raw Tripo furniture GLB -> a placeable catalog item (PLACEMENT.md rules): ONE mesh, ONE material, ONE 512 texture, no emissive, origin at the centre of the base on y = 0, scaled to a target height (avatar heights), decimated.
//   node scripts/moonassets/furniture-process.mjs raw.glb out.glb --height 0.55 [--tris 2500] [--tex 512] [--yaw 0] [--center base|bbox] [--peach2cream] [--q 82] [--roughfix]    env: M3D_TOOLS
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
const CENTER = rest.includes('--center') ? rest[rest.indexOf('--center') + 1] : 'base';
const HEIGHT = arg('height', 0.5), TRIS = arg('tris', 2500), TEX = arg('tex', 512), YAW = arg('yaw', 0) * Math.PI / 180, Q = arg('q', 82);
await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const mat0 = doc.getRoot().listMaterials()[0];
const pos = Array.from(prim.getAttribute('POSITION').getArray()), nor = Array.from(prim.getAttribute('NORMAL').getArray()), uv = Array.from(prim.getAttribute('TEXCOORD_0').getArray()), idx = Array.from(prim.getIndices().getArray());
const before = idx.length / 3;
// simplify with the uv as an attribute (seams kept)
const A = []; for (let v = 0; v < pos.length / 3; v++) A.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2], uv[v * 2], uv[v * 2 + 1]);
let I = idx, P = pos, At = A;
if (before > TRIS) {
  const [ni] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), new Float32Array(pos), 3, new Float32Array(A), 5, [0.5, 0.5, 0.5, 4, 4], null, TRIS * 3, 0.05, []);
  const map = new Map(); P = []; At = []; I = [];
  for (const v of ni) { if (!map.has(v)) { map.set(v, P.length / 3); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); At.push(...A.slice(v * 5, v * 5 + 5)); } I.push(map.get(v)); }
}
// yaw, centre on the base, scale to the height
const c = Math.cos(YAW), s = Math.sin(YAW);
const n = P.length / 3;
const X = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
for (let v = 0; v < n; v++) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; const a = x * c + z * s, b = -x * s + z * c; X[v * 3] = a; X[v * 3 + 1] = y; X[v * 3 + 2] = b; lo = [Math.min(lo[0], a), Math.min(lo[1], y), Math.min(lo[2], b)]; hi = [Math.max(hi[0], a), Math.max(hi[1], y), Math.max(hi[2], b)]; N[v * 3] = At[v * 5] * c + At[v * 5 + 2] * s; N[v * 3 + 1] = At[v * 5 + 1]; N[v * 3 + 2] = -At[v * 5] * s + At[v * 5 + 2] * c; U[v * 2] = At[v * 5 + 3]; U[v * 2 + 1] = At[v * 5 + 4]; }
const K = HEIGHT / (hi[1] - lo[1]);
// the centre: the middle of the lowest 8% slab (the base), so a tilted top does not shift the footprint
let bx = 0, bz = 0, bn = 0; for (let v = 0; v < n; v++) if (X[v * 3 + 1] < lo[1] + 0.08 * (hi[1] - lo[1])) { bx += X[v * 3]; bz += X[v * 3 + 2]; bn++; }
bx /= bn; bz /= bn;
if (CENTER === 'bbox') { bx = (lo[0] + hi[0]) / 2; bz = (lo[2] + hi[2]) / 2; }
let reach = 0; for (let v = 0; v < n; v++) { X[v * 3] = (X[v * 3] - bx) * K; X[v * 3 + 1] = (X[v * 3 + 1] - lo[1]) * K; X[v * 3 + 2] = (X[v * 3 + 2] - bz) * K; reach = Math.max(reach, Math.hypot(X[v * 3], X[v * 3 + 2])); }
// the texture: 512 px JPEG
const tex0 = mat0.getBaseColorTexture();
let img = sharp(Buffer.from(tex0.getImage())).resize(TEX, TEX, { fit: 'fill' }).removeAlpha();
if (rest.includes('--peach2cream')) {
  // Tripo invents a salmon colour for faces the 3 views never show (a thin crescent's edge): recolour light orange-pink (hue 8-32, saturation 0.18-0.6) to the concept's cream; dark outlines and lavender are kept
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < 1e-4) continue;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
    const sat = d / mx;
    if (h >= 6 && h <= 34 && sat >= 0.16 && sat <= 0.65 && mx > 0.66) { const k = mx / 0.95; data[i] = Math.min(255, 250 * k); data[i + 1] = Math.min(255, 236 * k); data[i + 2] = Math.min(255, 196 * k); }
  }
  img = sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } });
}
const jpg = await img.jpeg({ quality: Q, mozjpeg: true }).toBuffer();
const od = new Document(); const buf = od.createBuffer();
const texture = od.createTexture('tex').setImage(new Uint8Array(jpg)).setMimeType('image/jpeg');
const material = od.createMaterial('item').setBaseColorTexture(texture).setRoughnessFactor(1).setMetallicFactor(0).setEmissiveFactor([0, 0, 0]).setDoubleSided(false);
const acc = (arr, type) => od.createAccessor().setBuffer(buf).setType(type).setArray(arr);
const p = od.createPrimitive().setMaterial(material).setAttribute('POSITION', acc(X, 'VEC3')).setAttribute('NORMAL', acc(N, 'VEC3')).setAttribute('TEXCOORD_0', acc(U, 'VEC2')).setIndices(acc(new Uint16Array(I), 'SCALAR'));
const node = od.createNode('item').setMesh(od.createMesh('item').addPrimitive(p));
od.createScene('s').addChild(node);
await io.write(out, od);
console.log(JSON.stringify({ out, trisBefore: before, tris: I.length / 3, height: HEIGHT, reach: +reach.toFixed(3), rawBox: { lo, hi }, bytes: statSync(out).size, texBytes: jpg.length }));
