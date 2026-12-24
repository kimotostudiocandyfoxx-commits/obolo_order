// Shared by a3d-masks.mjs and a3d-looks.mjs: rasterise a processed animal GLB into its UV atlas. Every texel knows its 3D position + face normal; also the albedo bytes.
import { createRequire } from 'node:module';
import { join } from 'node:path';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const sharp = req('sharp');
export async function buildAtlas(glbPath) {
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(glbPath);
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute('POSITION').getArray(), UV = prim.getAttribute('TEXCOORD_0').getArray(), IDX = prim.getIndices().getArray();
const tex = doc.getRoot().listMaterials()[0].getBaseColorTexture();
const T = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = T.info.width, H = T.info.height, TD = T.data;
const cover = new Uint8Array(W * H), POS = new Float32Array(W * H * 3), NRM = new Float32Array(W * H * 3);
for (let t = 0; t < IDX.length; t += 3) {
  const ia = IDX[t], ib = IDX[t + 1], ic = IDX[t + 2];
  const u = [UV[ia * 2] * W, UV[ib * 2] * W, UV[ic * 2] * W], v = [UV[ia * 2 + 1] * H, UV[ib * 2 + 1] * H, UV[ic * 2 + 1] * H];
  const e1 = [P[ib * 3] - P[ia * 3], P[ib * 3 + 1] - P[ia * 3 + 1], P[ib * 3 + 2] - P[ia * 3 + 2]], e2 = [P[ic * 3] - P[ia * 3], P[ic * 3 + 1] - P[ia * 3 + 1], P[ic * 3 + 2] - P[ia * 3 + 2]];
  let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
  const den = (v[1] - v[2]) * (u[0] - u[2]) + (u[2] - u[1]) * (v[0] - v[2]); if (Math.abs(den) < 1e-9) continue;
  const x0 = Math.max(0, Math.floor(Math.min(...u) - 1)), x1 = Math.min(W - 1, Math.ceil(Math.max(...u) + 1)), y0 = Math.max(0, Math.floor(Math.min(...v) - 1)), y1 = Math.min(H - 1, Math.ceil(Math.max(...v) + 1));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    const l0 = ((v[1] - v[2]) * (px - u[2]) + (u[2] - u[1]) * (py - v[2])) / den, l1 = ((v[2] - v[0]) * (px - u[2]) + (u[0] - u[2]) * (py - v[2])) / den, l2 = 1 - l0 - l1;
    const eps = -0.02; if (l0 < eps || l1 < eps || l2 < eps) continue;
    const o = y * W + x; cover[o] = 1;
    for (let k = 0; k < 3; k++) { POS[o * 3 + k] = l0 * P[ia * 3 + k] + l1 * P[ib * 3 + k] + l2 * P[ic * 3 + k]; NRM[o * 3 + k] = k === 0 ? nx : k === 1 ? ny : nz; }
  }
}
  return { W, H, cover, POS, NRM, TD, P, UV, IDX, doc, tex };
}
