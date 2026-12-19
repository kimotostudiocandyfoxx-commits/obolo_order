// Tier derivation (design/spec/user-head-pipeline.md §3, step 7): ONE Tripo master head -> R / M / S GLBs, offline, on CPU.
// UV-preserving decimation: weld (vertices that differ in UV stay split), then meshopt edge collapse; every kept vertex keeps
// its ORIGINAL UV, so the painted texture is never re-baked, only resized.
//   node scripts/head3d/derive.mjs master.glb outDir [--r 14000] [--m 3500] [--s 700]
// Writes outDir/{r,m,s}.glb and prints one JSON line {tier: {tris, bytes, tex, err}}. Needs M3D_TOOLS (gltf-transform,
// meshoptimizer, sharp). Floats are kept until the last step (quantised only on write: lab lesson r7-r10).
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO, Document } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dequantize, weld, dedup, prune, textureCompress, quantize, meshopt, flatten, join: joinMeshes, simplify, compactPrimitive } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
const sharp = req('sharp');

const [inp, outDir, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.includes(`--${k}`) ? Number(rest[rest.indexOf(`--${k}`) + 1]) : d);
export const TIERS = [
  { name: 'r', tris: arg('r', 14000), tex: 2048, q: 85, error: 0.01 },
  { name: 'm', tris: arg('m', 3500), tex: 1024, q: 82, error: 0.05, sloppy: false },
  { name: 's', tris: arg('s', 700), tex: 256, q: 80, wrap: true },
];
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
mkdirSync(outDir, { recursive: true });

const triCount = (doc) => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);

async function tier(t) {
  const doc = await io.read(inp); // fresh floats from the master for every tier (never decimate a quantised copy)
  await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
  // gltf-transform's meshopt simplify on the welded mesh: vertices that differ only in UV stay split by the weld, so
  // texture seams are kept and every remaining vertex keeps its own UV (no re-bake). Tried simplifyWithAttributes
  // directly first (round e2e-1): it smeared the face texture at M and S; this path keeps the paint intact.
  let doc2 = doc;
  const cur = triCount(doc);
  if (cur > t.tris) {
    // seams stop the collapse short of a small target: step the ratio down (fresh copy each time) until inside the budget
    for (let k = 0, ratio = t.tris / cur; k < 4; k++, ratio *= 0.8) {
      doc2 = k ? await io.read(inp) : doc;
      if (k) await doc2.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
      await doc2.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: t.error, lockBorder: false }));
      if (triCount(doc2) <= t.tris * 1.1) break;
    }
  }
  // still over budget (the S tier: Tripo's many UV islands stop the edge collapse at ~1-5k): a sloppy pass that ignores
  // seams. It keeps the original vertices, so the paint stays put; only triangles that now span two UV islands smear a
  // little, invisible at S size (a head ~20-40 px tall). Measured in the e2e test (15 heads).
  if (t.sloppy && triCount(doc2) > t.tris * 1.15)
    for (const mesh of doc2.getRoot().listMeshes())
      for (const prim of mesh.listPrimitives()) {
        const P = Float32Array.from(prim.getAttribute('POSITION').getArray());
        const [out] = MeshoptSimplifier.simplifySloppy(Uint32Array.from(prim.getIndices().getArray()), P, 3, null, t.tris * 3, 1.0);
        prim.getIndices().setArray(Uint32Array.from(out));
        compactPrimitive(prim);
      }
  return finish(t, doc2);
}

async function finish(t, doc) {
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [t.tex, t.tex], quality: t.q }), prune());
  for (const m of doc.getRoot().listMaterials()) {
    m.setMetallicFactor(0);
    m.setRoughnessFactor(1);
  }
  await doc.transform(quantize({ quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 10 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const file = join(outDir, `${t.name}.glb`);
  await io.write(file, doc);
  return { tris: Math.round(triCount(doc)), bytes: statSync(file).size, tex: t.tex };
}

/**
 * The S tier as a SHRINK-WRAP (e2e test: edge collapse stops at 1-5k tris on Tripo's many UV islands, and a sloppy pass
 * smeared the paint on 8 of 14 heads): a UV sphere (~nLon x nLat quads) whose every vertex is pulled onto the master's
 * outer surface along its direction from the head's centre, and a fresh equirectangular texture whose every texel is the
 * master's colour where the same ray hits. No seams but one at the back; the paint is re-sampled, not smeared.
 */
async function wrapTier(t) {
  const doc = await io.read(inp);
  await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  // world positions: the node's transform (a quantised file keeps its scale there) applied to the vertices
  const P = Float32Array.from(prim.getAttribute('POSITION').getArray());
  const node0 = doc.getRoot().listNodes().find((n) => n.getMesh());
  if (node0) {
    const M = node0.getWorldMatrix();
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      P[i] = M[0] * x + M[4] * y + M[8] * z + M[12];
      P[i + 1] = M[1] * x + M[5] * y + M[9] * z + M[13];
      P[i + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
    }
  }
  const UV = Float32Array.from(prim.getAttribute('TEXCOORD_0').getArray());
  const I = Uint32Array.from(prim.getIndices().getArray());
  const img = prim.getMaterial().getBaseColorTexture().getImage();
  const { data: tex, info } = await sharp(Buffer.from(img)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const TW = info.width, TH = info.height;
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) (mn[k] = Math.min(mn[k], P[i + k])), (mx[k] = Math.max(mx[k], P[i + k]));
  const C = [0, 1, 2].map((k) => (mn[k] + mx[k]) / 2);
  const R0 = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  const nT = I.length / 3;
  // per triangle: v0 and edges (Moller-Trumbore), for one ray at a time from outside toward the centre
  const T = new Float32Array(nT * 9);
  for (let f = 0; f < nT; f++) {
    const a = I[f * 3] * 3, b = I[f * 3 + 1] * 3, c = I[f * 3 + 2] * 3;
    for (let k = 0; k < 3; k++) (T[f * 9 + k] = P[a + k]), (T[f * 9 + 3 + k] = P[b + k] - P[a + k]), (T[f * 9 + 6 + k] = P[c + k] - P[a + k]);
  }
  const cast = (d) => {
    const o = [C[0] + d[0] * R0, C[1] + d[1] * R0, C[2] + d[2] * R0], dir = [-d[0], -d[1], -d[2]];
    let best = 1e9, bf = -1, bu = 0, bv = 0;
    for (let f = 0; f < nT; f++) {
      const q = f * 9;
      const e1x = T[q + 3], e1y = T[q + 4], e1z = T[q + 5], e2x = T[q + 6], e2y = T[q + 7], e2z = T[q + 8];
      const px = dir[1] * e2z - dir[2] * e2y, py = dir[2] * e2x - dir[0] * e2z, pz = dir[0] * e2y - dir[1] * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-12 && det < 1e-12) continue;
      const inv = 1 / det, tx = o[0] - T[q], ty = o[1] - T[q + 1], tz = o[2] - T[q + 2];
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (dist > 0 && dist < best) (best = dist), (bf = f), (bu = u), (bv = v);
    }
    if (bf < 0) return null;
    const ia = I[bf * 3], ib = I[bf * 3 + 1], ic = I[bf * 3 + 2], w = 1 - bu - bv;
    return { p: [o[0] + dir[0] * best, o[1] + dir[1] * best, o[2] + dir[2] * best], uv: [UV[ia * 2] * w + UV[ib * 2] * bu + UV[ic * 2] * bv, UV[ia * 2 + 1] * w + UV[ib * 2 + 1] * bu + UV[ic * 2 + 1] * bv] };
  };
  const dirOf = (lon, lat) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
  // geometry: nLon x nLat grid (poles excluded: rings only, then a fan to each pole vertex)
  const nLon = 24, nLat = Math.max(4, Math.round(t.tris / (2 * nLon)) + 1);
  const pos = [], uvs = [], idx = [];
  const fallback = [];
  for (let j = 0; j <= nLat; j++) {
    const lat = -Math.PI / 2 + (Math.PI * j) / nLat;
    for (let i = 0; i <= nLon; i++) {
      const lon = (2 * Math.PI * i) / nLon - Math.PI; // the seam at the back of the head
      const d = dirOf(lon, lat);
      const h = cast(d);
      if (!h) fallback.push(pos.length / 3);
      const p = h ? h.p : [C[0] + d[0] * 0.05 * R0, C[1] + d[1] * 0.05 * R0, C[2] + d[2] * 0.05 * R0];
      pos.push(...p);
      uvs.push(i / nLon, 1 - j / nLat);
    }
  }
  for (let j = 0; j < nLat; j++)
    for (let i = 0; i < nLon; i++) {
      const a = j * (nLon + 1) + i, b = a + 1, c = a + nLon + 1, d = c + 1;
      if (j > 0) idx.push(a, b, d);
      if (j < nLat - 1) idx.push(a, d, c);
    }
  // texture: every texel = the master's colour along its own ray (equirectangular)
  const W = t.tex, H = t.tex / 2, out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const lon = (2 * Math.PI * (x + 0.5)) / W - Math.PI, lat = Math.PI / 2 - (Math.PI * (y + 0.5)) / H;
      const h = cast(dirOf(lon, lat));
      if (!h) continue;
      const tx = Math.min(TW - 1, Math.max(0, Math.floor(h.uv[0] * TW))), ty = Math.min(TH - 1, Math.max(0, Math.floor(h.uv[1] * TH)));
      const s0 = (ty * TW + tx) * 4, o = (y * W + x) * 4;
      out[o] = tex[s0], out[o + 1] = tex[s0 + 1], out[o + 2] = tex[s0 + 2], out[o + 3] = 255;
    }
  // the few texels with no hit (the open neck below): the nearest painted texel above them
  for (let x = 0; x < W; x++) for (let y = H - 2; y >= 0; y--) if (!out[(y * W + x) * 4 + 3]) { const a = (y * W + x) * 4, b = ((y + 1) * W + x) * 4; if (out[b + 3]) out.copy(out, a, b, b + 4); }
  for (let x = 0; x < W; x++) for (let y = 1; y < H; y++) if (!out[(y * W + x) * 4 + 3]) { const a = (y * W + x) * 4, b = ((y - 1) * W + x) * 4; if (out[b + 3]) out.copy(out, a, b, b + 4); }
  const png = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).removeAlpha().webp({ quality: t.q }).toBuffer();
  const d2 = new Document();
  const buf = d2.createBuffer();
  const tx2 = d2.createTexture('s').setImage(png).setMimeType('image/webp');
  const mat = d2.createMaterial('s').setBaseColorTexture(tx2).setMetallicFactor(0).setRoughnessFactor(1);
  const pr = d2
    .createPrimitive()
    .setAttribute('POSITION', d2.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buf))
    .setAttribute('TEXCOORD_0', d2.createAccessor().setType('VEC2').setArray(new Float32Array(uvs)).setBuffer(buf))
    .setIndices(d2.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx)).setBuffer(buf))
    .setMaterial(mat);
  const node = d2.createNode('head').setMesh(d2.createMesh('head').addPrimitive(pr));
  d2.createScene().addChild(node);
  await d2.transform(quantize({ quantizePosition: 14, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const file = join(outDir, `${t.name}.glb`);
  await io.write(file, d2);
  return { tris: idx.length / 3, bytes: statSync(file).size, tex: `${W}x${H}`, missed: fallback.length };
}

const t0 = Date.now();
const res = { master: inp };
{
  const d = await io.read(inp);
  res.masterTris = Math.round(triCount(d));
  res.masterTex = d.getRoot().listTextures().map((x) => x.getSize()?.join('x'))[0];
}
for (const t of TIERS) res[t.name] = t.wrap ? await wrapTier(t) : await tier(t);
// the neck line on R (fix (a), e2e 2026-12-19): --eyes eyeY,eyeFrac (the eye measure of the clean front view)
if (rest.includes('--eyes')) {
  const [eyeY, eyeFrac] = rest[rest.indexOf('--eyes') + 1].split(',').map(Number);
  const { execFileSync } = await import('node:child_process');
  const { neckRule } = await import('./neck.mjs');
  const qa = JSON.parse(execFileSync(process.execPath, [new URL('../planet-mini/qa_head.mjs', import.meta.url).pathname, join(outDir, 'r.glb')], { encoding: 'utf8' }).trim().split('\n').pop());
  res.neck = { ...neckRule(qa.neckY, eyeY, eyeFrac), eyeY, eyeFrac };
  // the seat on the body (packages/shared head3dSeat): stored with the head, used for every tier; its QA flags the head
  const { measureOf, seatCheck } = await import('./seat.mjs');
  const measure = await measureOf(join(outDir, 'r.glb'), res.neck.neckY, { eyeY, eyeFrac });
  res.neck.measure = measure;
  res.seatQa = await seatCheck(measure, { eyeY, eyeFrac });
}
res.ms = Date.now() - t0;
console.log(JSON.stringify(res));
