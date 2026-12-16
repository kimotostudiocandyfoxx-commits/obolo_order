// Landmarks of a Tripo body/head GLB (front = +x as Tripo gives it): per height slice, the extent and the colour class
// of the triangles (skin / red cloth / dark / cream / other). node measure.mjs body.glb [--slices 40]
import { createRequire } from 'node:module';
const require = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`);
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { MeshoptDecoder } = require('meshoptimizer');
const sharp = require('sharp');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
const NS = Number(process.argv[process.argv.indexOf('--slices') + 1]) || 40;
const tris = [];
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const M = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0'), idx = prim.getIndices();
    const tex = prim.getMaterial()?.getBaseColorTexture();
    let img = null, W = 0, H = 0;
    if (tex) { const r = await sharp(Buffer.from(tex.getImage())).raw().ensureAlpha().toBuffer({ resolveWithObject: true }); img = r.data; W = r.info.width; H = r.info.height; }
    const P = (i) => { const p = pos.getElement(i, []); return [M[0]*p[0]+M[4]*p[1]+M[8]*p[2]+M[12], M[1]*p[0]+M[5]*p[1]+M[9]*p[2]+M[13], M[2]*p[0]+M[6]*p[1]+M[10]*p[2]+M[14]]; };
    for (let t = 0; t < idx.getCount(); t += 3) {
      const ids = [idx.getScalar(t), idx.getScalar(t + 1), idx.getScalar(t + 2)];
      const c = [0, 0, 0]; let u = 0, v = 0;
      for (const i of ids) { const p = P(i); c[0] += p[0] / 3; c[1] += p[1] / 3; c[2] += p[2] / 3; const q = uv.getElement(i, []); u += q[0] / 3; v += q[1] / 3; }
      let col = [0, 0, 0];
      if (img) { const x = Math.min(W - 1, Math.max(0, Math.floor(u * W))), y = Math.min(H - 1, Math.max(0, Math.floor(v * H))); const k = (y * W + x) * 4; col = [img[k], img[k + 1], img[k + 2]]; }
      tris.push({ c, col });
    }
  }
}
const cls = ([r, g, b]) => (r < 75 && g < 75 && b < 75 ? 'dark' : r > 200 && g > 170 && b > 150 ? 'cream' : r > 150 && g > 0.5 * r && g < 0.85 * r && b < 0.75 * g + 20 ? 'skin' : r > 1.6 * g && r > 90 ? 'red' : b > r && b > 90 ? 'blue' : 'other');
let y0 = Infinity, y1 = -Infinity; for (const t of tris) { y0 = Math.min(y0, t.c[1]); y1 = Math.max(y1, t.c[1]); }
console.log('tris', tris.length, 'y', y0.toFixed(3), y1.toFixed(3));
for (let s = NS - 1; s >= 0; s--) {
  const a = y0 + ((y1 - y0) * s) / NS, b = y0 + ((y1 - y0) * (s + 1)) / NS;
  const sl = tris.filter((t) => t.c[1] >= a && t.c[1] < b); if (!sl.length) continue;
  const n = {}; let xm = [9, -9], zm = [9, -9];
  for (const t of sl) { const k = cls(t.col); n[k] = (n[k] || 0) + 1; xm = [Math.min(xm[0], t.c[0]), Math.max(xm[1], t.c[0])]; zm = [Math.min(zm[0], t.c[2]), Math.max(zm[1], t.c[2])]; }
  const sk = sl.filter((t) => cls(t.col) === 'skin'); let sz = '';
  if (sk.length) { let a0 = 9, a1 = -9; for (const t of sk) { a0 = Math.min(a0, t.c[2]); a1 = Math.max(a1, t.c[2]); } sz = ` skinZ ${a0.toFixed(2)}..${a1.toFixed(2)}`; }
  console.log(`h ${((a - y0) / (y1 - y0)).toFixed(3)} x ${xm[0].toFixed(2)}..${xm[1].toFixed(2)} z ${zm[0].toFixed(2)}..${zm[1].toFixed(2)} ${JSON.stringify(n)}${sz}`);
}
