// Raw Tripo rocket GLB -> apps/web/public/lab/moon/rocket.glb:
//   yawed so the porthole faces +z (toward the plaza's default camera), origin at the CENTRE OF THE PAD'S BOTTOM (y = 0 = the ground), height normalised to 1.0 (the plaza scales it: lib/moon3d/rocket.ts),
//   simplified to ~--tris triangles, texture <= --tex px, split into two nodes 'rocket' (nose, body, porthole, fins) and 'base' (the round launch pad + the cloud puffs), no emissive, plain (uncompressed) GLB.
//   node scripts/moonassets/rocket-process.mjs raw.glb out.glb [--tris 3200] [--tex 1024] [--yaw -90]   env: M3D_TOOLS
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { statSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO, Document } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dequantize, weld, dedup, prune, flatten, join: joinMeshes, simplify } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptDecoder } = req('meshoptimizer');
const sharp = req('sharp');
const [inp, out, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.includes(`--${k}`) ? Number(rest[rest.indexOf(`--${k}`) + 1]) : d);
const TRIS = arg('tris', 3200), TEX = arg('tex', 1024), YAW = arg('yaw', -90) * Math.PI / 180;
const PAD_LOW = arg('padlow', 0.125), PAD_TOP = arg('padtop', 0.185), CLOUD_R = arg('cloudr', 0.3), CLOUD_Y = arg('cloudy', 0.27);
await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
const count = () => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
const before = count();
if (before > TRIS) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TRIS / before, error: 0.01, lockBorder: false }));
await doc.transform(prune());
const mat0 = doc.getRoot().listMaterials()[0];
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const pos = Array.from(prim.getAttribute('POSITION').getArray()), nor = Array.from(prim.getAttribute('NORMAL').getArray()), uv = Array.from(prim.getAttribute('TEXCOORD_0').getArray()), idx = Array.from(prim.getIndices().getArray());
const c = Math.cos(YAW), s = Math.sin(YAW);
for (let i = 0; i < pos.length; i += 3) { const x = pos[i], z = pos[i + 2]; pos[i] = x * c + z * s; pos[i + 2] = -x * s + z * c; const nx = nor[i], nz = nor[i + 2]; nor[i] = nx * c + nz * s; nor[i + 2] = -nx * s + nz * c; }
// origin: the middle of the pad's bottom ring (vertices in the lowest 4 %), ground = the lowest vertex, height 1
let minY = Infinity, maxY = -Infinity; for (let i = 1; i < pos.length; i += 3) { minY = Math.min(minY, pos[i]); maxY = Math.max(maxY, pos[i]); }
let sx = 0, sz = 0, sn = 0; for (let i = 0; i < pos.length; i += 3) if (pos[i + 1] < minY + 0.04 * (maxY - minY)) { sx += pos[i]; sz += pos[i + 2]; sn++; }
const cx = sx / sn, cz = sz / sn, K = 1 / (maxY - minY);
for (let i = 0; i < pos.length; i += 3) { pos[i] = (pos[i] - cx) * K; pos[i + 1] = (pos[i + 1] - minY) * K; pos[i + 2] = (pos[i + 2] - cz) * K; }
// split: base = the pad (below PAD_TOP) + the cloud puffs (out at the pad's edge, low); the rest is the rocket
const isBase = (t) => {
  let y = 0, x = 0, z = 0, ny = 0;
  for (let j = 0; j < 3; j++) { const v = idx[t * 3 + j]; y += pos[v * 3 + 1]; x += pos[v * 3]; z += pos[v * 3 + 2]; ny += nor[v * 3 + 1]; }
  y /= 3; x /= 3; z /= 3; ny /= 3;
  const r = Math.hypot(x, z);
  // the pad (flat dome, up-facing, below its crest) · the clouds out at the edge · everything very low; fin feet and the collar above the pad stay with the rocket
  return y < PAD_LOW || (r > CLOUD_R && y < CLOUD_Y) || (y < PAD_TOP && ny > 0.55);
};
const subset = (want) => {
  const map = new Map(), P = [], N = [], U = [], I = [];
  for (let t = 0; t < idx.length / 3; t++) {
    if (isBase(t) !== want) continue;
    for (let j = 0; j < 3; j++) { const v = idx[t * 3 + j]; if (!map.has(v)) { map.set(v, P.length / 3); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); U.push(uv[v * 2], uv[v * 2 + 1]); } I.push(map.get(v)); }
  }
  return { pos: P, nor: N, uv: U, idx: I };
};
const base = subset(true), rocket = subset(false);
let padR = 0, padTop = 0; for (let i = 0; i < base.pos.length; i += 3) { padR = Math.max(padR, Math.hypot(base.pos[i], base.pos[i + 2])); }
let bodyR = 0, topY = 0; for (let i = 0; i < pos.length; i += 3) { if (pos[i + 1] > 0.35 && pos[i + 1] < 0.6) bodyR = Math.max(bodyR, Math.hypot(pos[i], pos[i + 2])); topY = Math.max(topY, pos[i + 1]); }
// where the rocket's own feet stand (the lowest vertex of the rocket part)
let footY = Infinity; for (let i = 1; i < rocket.pos.length; i += 3) footY = Math.min(footY, rocket.pos[i]);
const outDoc = new Document();
const buf = outDoc.createBuffer();
const tex0 = mat0.getBaseColorTexture();
const graded = await sharp(Buffer.from(tex0.getImage())).resize(TEX, TEX, { fit: 'inside' }).jpeg({ quality: 86 }).toBuffer();
const texture = outDoc.createTexture('rocketTex').setImage(new Uint8Array(graded)).setMimeType('image/jpeg');
const material = outDoc.createMaterial('rocket').setBaseColorTexture(texture).setRoughnessFactor(1).setMetallicFactor(0).setEmissiveFactor([0, 0, 0]);
const mk = (name, d) => {
  const acc = (arr, type, Ctor) => outDoc.createAccessor().setBuffer(buf).setType(type).setArray(new Ctor(arr));
  const p = outDoc.createPrimitive().setMaterial(material)
    .setAttribute('POSITION', acc(d.pos, 'VEC3', Float32Array)).setAttribute('NORMAL', acc(d.nor, 'VEC3', Float32Array)).setAttribute('TEXCOORD_0', acc(d.uv, 'VEC2', Float32Array))
    .setIndices(acc(d.idx, 'SCALAR', Uint16Array));
  return outDoc.createNode(name).setMesh(outDoc.createMesh(name).addPrimitive(p));
};
const root = outDoc.createNode('moonRocket');
root.addChild(mk('base', base)).addChild(mk('rocket', rocket));
const tris = (base.idx.length + rocket.idx.length) / 3;
outDoc.createScene('moonRocketScene').addChild(root).setExtras({ height: 1, padR: +padR.toFixed(4), bodyR: +bodyR.toFixed(4), footY: +footY.toFixed(4), padTop: PAD_TOP, tris });
await io.write(out, outDoc);
console.log(JSON.stringify({ out, trisBefore: before, tris, baseTris: base.idx.length / 3, rocketTris: rocket.idx.length / 3, padR, bodyR, footY, bytes: statSync(out).size }));
