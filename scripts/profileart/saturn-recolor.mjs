// Repaint the baked texture of a processed Saturn prop toward the concept: the cream FACE of the trike body becomes the body pink (the concept's face is pink with rosy cheeks), optional global saturation / hue.
//   node scripts/profileart/saturn-recolor.mjs in.glb out.glb [--face 1] [--pink f4a6bd] [--sat 1.1] [--zmin 0.12] [--ymax 0.46]      env: M3D_TOOLS
// Face = the triangles whose centroid is in front (z > zmin) and low (y < ymax); their UV texels (rasterised, dilated 3 px) that are LIGHT and weakly coloured (cream / white) are pulled to `pink`, keeping the painted shading (luma ratio). Dark pixels (eyes, mouth) are left alone.
import { createRequire } from 'node:module';
import { join } from 'node:path';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core'); const sharp = req('sharp');
const [inp, out, ...rest] = process.argv.slice(2); const arg = (k, d) => (rest.includes(`--${k}`) ? rest[rest.indexOf(`--${k}`) + 1] : d);
const PINK = [0, 2, 4].map((i) => parseInt(arg('pink', 'f4a6bd').slice(i, i + 2), 16)), SAT = +arg('sat', 1), ZMIN = +arg('zmin', 0.12), YMAX = +arg('ymax', 0.46), FACE = +arg('face', 1);
const doc = await new NodeIO().read(inp); const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0]; const P = prim.getAttribute('POSITION').getArray(), UV = prim.getAttribute('TEXCOORD_0').getArray(), I = prim.getIndices().getArray();
const tex = doc.getRoot().listTextures()[0]; const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height;
const mask = new Uint8Array(W * H);
if (FACE) for (let t = 0; t < I.length; t += 3) {
  const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; const cy = (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3, cz = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3; if (!(cz > ZMIN && cy < YMAX)) continue;
  const pts = [a, b, c].map((v) => [UV[v * 2] * W, UV[v * 2 + 1] * H]); const x0 = Math.floor(Math.min(...pts.map((p) => p[0]))) - 3, x1 = Math.ceil(Math.max(...pts.map((p) => p[0]))) + 3, y0 = Math.floor(Math.min(...pts.map((p) => p[1]))) - 3, y1 = Math.ceil(Math.max(...pts.map((p) => p[1]))) + 3;
  const [A, B, C] = pts, den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]); if (Math.abs(den) < 1e-9) continue;
  for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) { const u = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / den, v = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / den, w = 1 - u - v, e = -0.04; if (u >= e && v >= e && w >= e) mask[y * W + x] = 1; }
}
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b; const pl = lum(...PINK); let n = 0;
for (let i = 0; i < W * H; i++) {
  let r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2]; const L = lum(r, g, b), mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = (mx - mn) / (mx || 1);
  if (mask[i] && L > 150 && sat < 0.28) { const k = Math.min(1, (0.28 - sat) / 0.14) * Math.min(1, (L - 150) / 40); const f = Math.min(1.25, L / 215); r = r + (PINK[0] * f - r) * k; g = g + (PINK[1] * f - g) * k; b = b + (PINK[2] * f - b) * k; n++; }
  if (SAT !== 1) { const l = lum(r, g, b); r = l + (r - l) * SAT; g = l + (g - l) * SAT; b = l + (b - l) * SAT; }
  data[i * 3] = Math.max(0, Math.min(255, r)); data[i * 3 + 1] = Math.max(0, Math.min(255, g)); data[i * 3 + 2] = Math.max(0, Math.min(255, b));
}
const jpg = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 90, mozjpeg: true }).toBuffer(); tex.setImage(new Uint8Array(jpg)).setMimeType('image/jpeg');
await new NodeIO().write(out, doc); console.log(JSON.stringify({ out, recoloured: n, maskPct: +(100 * mask.reduce((a, b) => a + b, 0) / mask.length).toFixed(1), bytes: jpg.length }));
