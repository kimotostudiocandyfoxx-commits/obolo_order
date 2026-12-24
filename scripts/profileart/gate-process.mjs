// Raw Tripo gate GLB -> a placeable gate asset (GATE-ASSETS-PLAN.md section 4): ONE mesh, ONE material, ONE <=1024 JPEG texture re-graded offline to the pastel watercolour palette, front on +z, base on y=0, centred, scaled.
//   node scripts/profileart/gate-process.mjs raw.glb out.glb --height 14 [--width W] [--tris 9000] [--tex 1024] [--yaw -90] [--center bbox|base] [--grade 1] [--q 84]     env: M3D_TOOLS
// Grade (CPU, no API): remove part of the baked broad shading (luminance divided by its heavy blur, strength 0.35), cap saturation, soft-snap hues to the hall's palette swatches (blend 0.22, in Lab), a little paper grain.
// Prints one JSON line: tris before/after, size, bytes. Checks: single material, texture size, watertight-ish (open edge ratio), inverted faces (normal vs winding).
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
const CENTER = rest.includes('--center') ? rest[rest.indexOf('--center') + 1] : 'bbox';
const HEIGHT = arg('height', 0), WIDTH = arg('width', 0), TRIS = arg('tris', 9000), TEX = arg('tex', 1024), YAW = arg('yaw', 0) * Math.PI / 180, Q = arg('q', 84), GRADE = arg('grade', 1), HULL = arg('hull', 0), ERR = arg('err', 0.05), UVW = arg('uvw', 4), TINTK = arg('tintk', 0), TINT = rest.includes('--tint') ? rest[rest.indexOf('--tint') + 1] : '#6f9a5c';
await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const mat0 = doc.getRoot().listMaterials()[0];
const pos = Array.from(prim.getAttribute('POSITION').getArray()), nor = Array.from(prim.getAttribute('NORMAL').getArray()), uv = Array.from(prim.getAttribute('TEXCOORD_0').getArray()), idx = Array.from(prim.getIndices().getArray());
const before = idx.length / 3;
const A = []; for (let v = 0; v < pos.length / 3; v++) A.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2], uv[v * 2], uv[v * 2 + 1]);
let I = idx, P = pos, At = A;
if (before > TRIS) {
  const [ni] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), new Float32Array(pos), 3, new Float32Array(A), 5, [0.5, 0.5, 0.5, UVW, UVW], null, TRIS * 3, ERR, []);
  const map = new Map(); P = []; At = []; I = [];
  for (const v of ni) { if (!map.has(v)) { map.set(v, P.length / 3); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); At.push(...A.slice(v * 5, v * 5 + 5)); } I.push(map.get(v)); }
}
const c = Math.cos(YAW), s = Math.sin(YAW), n = P.length / 3;
const X = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
for (let v = 0; v < n; v++) {
  const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], a = x * c + z * s, b = -x * s + z * c;
  X[v * 3] = a; X[v * 3 + 1] = y; X[v * 3 + 2] = b;
  lo = [Math.min(lo[0], a), Math.min(lo[1], y), Math.min(lo[2], b)]; hi = [Math.max(hi[0], a), Math.max(hi[1], y), Math.max(hi[2], b)];
  N[v * 3] = At[v * 5] * c + At[v * 5 + 2] * s; N[v * 3 + 1] = At[v * 5 + 1]; N[v * 3 + 2] = -At[v * 5] * s + At[v * 5 + 2] * c; U[v * 2] = At[v * 5 + 3]; U[v * 2 + 1] = At[v * 5 + 4];
}
const K = HEIGHT ? HEIGHT / (hi[1] - lo[1]) : WIDTH ? WIDTH / (hi[0] - lo[0]) : 1;
let bx = (lo[0] + hi[0]) / 2, bz = (lo[2] + hi[2]) / 2;
if (CENTER === 'base') { let sx = 0, sz = 0, k = 0; for (let v = 0; v < n; v++) if (X[v * 3 + 1] < lo[1] + 0.06 * (hi[1] - lo[1])) { sx += X[v * 3]; sz += X[v * 3 + 2]; k++; } bx = sx / k; bz = sz / k; }
for (let v = 0; v < n; v++) { X[v * 3] = (X[v * 3] - bx) * K; X[v * 3 + 1] = (X[v * 3 + 1] - lo[1]) * K; X[v * 3 + 2] = (X[v * 3 + 2] - bz) * K; }
const size = [(hi[0] - lo[0]) * K, (hi[1] - lo[1]) * K, (hi[2] - lo[2]) * K];
// checks: open edges (boundary) ratio, faces whose winding disagrees with the vertex normals
const E = new Map(); let wrong = 0;
for (let t = 0; t < I.length; t += 3) {
  const [a, b, d] = [I[t], I[t + 1], I[t + 2]];
  for (const [p, q] of [[a, b], [b, d], [d, a]]) { const k = p < q ? p * n + q : q * n + p; E.set(k, (E.get(k) ?? 0) + 1); }
  const ux = X[b * 3] - X[a * 3], uy = X[b * 3 + 1] - X[a * 3 + 1], uz = X[b * 3 + 2] - X[a * 3 + 2], vx = X[d * 3] - X[a * 3], vy = X[d * 3 + 1] - X[a * 3 + 1], vz = X[d * 3 + 2] - X[a * 3 + 2];
  const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
  if (fx * (N[a * 3] + N[b * 3] + N[d * 3]) + fy * (N[a * 3 + 1] + N[b * 3 + 1] + N[d * 3 + 1]) + fz * (N[a * 3 + 2] + N[b * 3 + 2] + N[d * 3 + 2]) < 0) wrong++;
}
let open = 0; for (const v of E.values()) if (v === 1) open++;
// ---- texture grade ----
const tex0 = mat0.getBaseColorTexture();
const base = await sharp(Buffer.from(tex0.getImage())).resize(TEX, TEX, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = base.info.width, H = base.info.height, d = base.data;
if (GRADE) {
  // 1. broad shading: luminance / heavy blur of luminance, strength 0.35
  const lum = Buffer.alloc(W * H); for (let i = 0; i < W * H; i++) lum[i] = Math.round(0.299 * d[i * 3] + 0.587 * d[i * 3 + 1] + 0.114 * d[i * 3 + 2]);
  const blur = await sharp(lum, { raw: { width: W, height: H, channels: 1 } }).blur(Math.max(2, TEX / 12)).raw().toBuffer();
  let mean = 0; for (let i = 0; i < W * H; i++) mean += blur[i]; mean /= W * H;
  // palette (sRGB) swatches of the hall / gate
  const PAL = ['#f6eedf', '#ebdfca', '#c9bbe6', '#b3a2d6', '#bfaee3', '#c9d9f2', '#bcd6ee', '#d9c68f', '#f3f8e6', '#cfe0b8', '#fbd0de', '#e6eddc', '#8c6f58'];
  const lab = (r, g, b) => { const f = (u) => { u /= 255; return u > 0.04045 ? ((u + 0.055) / 1.055) ** 2.4 : u / 12.92; }; const R = f(r), G = f(g), B = f(b); const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883; const h = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); return [116 * h(y) - 16, 500 * (h(x) - h(y)), 200 * (h(y) - h(z))]; };
  const PL = PAL.map((h) => lab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)));
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < W * H; i++) {
    let r = d[i * 3], g = d[i * 3 + 1], b = d[i * 3 + 2];
    const k = Math.min(1.18, Math.max(0.85, (mean / Math.max(40, blur[i])) ** 0.35)); r *= k; g *= k; b *= k;
    // 2. saturation cap (keeps gold and lavender, tames the strongest blues)
    const l = 0.299 * r + 0.587 * g + 0.114 * b, mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0 ? (mx - mn) / mx : 0, cap = 0.5;
    if (sat > cap) { const f = cap / sat; r = l + (r - l) * f; g = l + (g - l) * f; b = l + (b - l) * f; }
    // 3. soft snap toward the nearest swatch (Lab), blend 0.22; dark ink lines (L < 40) are left alone
    const [L, a, bb] = lab(r, g, b);
    if (L > 40) {
      let bi = 0, bd = 1e9; for (let p = 0; p < PL.length; p++) { const dd = (L - PL[p][0]) ** 2 * 0.5 + (a - PL[p][1]) ** 2 + (bb - PL[p][2]) ** 2; if (dd < bd) { bd = dd; bi = p; } }
      const sw = PAL[bi], t = 0.22, sr = parseInt(sw.slice(1, 3), 16), sg = parseInt(sw.slice(3, 5), 16), sb = parseInt(sw.slice(5, 7), 16);
      // keep the pixel's own lightness (shading), move only its colour toward the swatch
      const ls = 0.299 * sr + 0.587 * sg + 0.114 * sb, lp = 0.299 * r + 0.587 * g + 0.114 * b, sc = lp / Math.max(30, ls);
      r += (sr * sc - r) * t; g += (sg * sc - g) * t; b += (sb * sc - b) * t;
    }
    // 3b. optional tint (the faces a single picture never showed come back olive/yellow): keep the pixel's lightness, move its colour toward --tint by --tintk
    if (TINTK) { const tr = parseInt(TINT.slice(1, 3), 16), tg = parseInt(TINT.slice(3, 5), 16), tb = parseInt(TINT.slice(5, 7), 16), lt = 0.299 * tr + 0.587 * tg + 0.114 * tb, lp = 0.299 * r + 0.587 * g + 0.114 * b, sc = lp / Math.max(30, lt); r += (tr * sc - r) * TINTK; g += (tg * sc - g) * TINTK; b += (tb * sc - b) * TINTK; }
    // 4. paper grain
    const gr = (rnd() - 0.5) * 5; d[i * 3] = Math.max(0, Math.min(255, r + gr)); d[i * 3 + 1] = Math.max(0, Math.min(255, g + gr)); d[i * 3 + 2] = Math.max(0, Math.min(255, b + gr));
  }
}
const jpg = await sharp(d, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: Q, mozjpeg: true }).toBuffer();
const od = new Document(); const buf = od.createBuffer();
const texture = od.createTexture('tex').setImage(new Uint8Array(jpg)).setMimeType('image/jpeg');
const material = od.createMaterial('gate').setBaseColorTexture(texture).setRoughnessFactor(1).setMetallicFactor(0).setEmissiveFactor([0, 0, 0]).setDoubleSided(false);
const acc = (arr, type) => od.createAccessor().setBuffer(buf).setType(type).setArray(arr);
const p = od.createPrimitive().setMaterial(material).setAttribute('POSITION', acc(X, 'VEC3')).setAttribute('NORMAL', acc(N, 'VEC3')).setAttribute('TEXCOORD_0', acc(U, 'VEC2')).setIndices(acc(new Uint16Array(I), 'SCALAR'));
const scene = od.createScene('s'); scene.addChild(od.createNode('gate').setMesh(od.createMesh('gate').addPrimitive(p)));
// outline hull (second mesh 'hull', no material): the model's positions welded by position, simplified hard, smooth area-weighted normals; the scene pushes it out along the normals as the brown brush outline (makeOutlineMat)
let hullTris = 0;
if (HULL) {
  const q = (v) => `${Math.round(X[v * 3] * 400)},${Math.round(X[v * 3 + 1] * 400)},${Math.round(X[v * 3 + 2] * 400)}`;
  const ids = new Map(), hp = []; const hi2 = [];
  for (const v of I) { const k = q(v); if (!ids.has(k)) { ids.set(k, hp.length / 3); hp.push(X[v * 3], X[v * 3 + 1], X[v * 3 + 2]); } hi2.push(ids.get(k)); }
  const [si] = MeshoptSimplifier.simplify(new Uint32Array(hi2), new Float32Array(hp), 3, HULL * 3, 0.25, ['LockBorder'].slice(0, 0));
  const remap = new Map(), HP = [], HI = [];
  for (const v of si) { if (!remap.has(v)) { remap.set(v, HP.length / 3); HP.push(hp[v * 3], hp[v * 3 + 1], hp[v * 3 + 2]); } HI.push(remap.get(v)); }
  const HN = new Float32Array(HP.length);
  for (let t = 0; t < HI.length; t += 3) { const [a, b, d2] = [HI[t], HI[t + 1], HI[t + 2]]; const ux = HP[b * 3] - HP[a * 3], uy = HP[b * 3 + 1] - HP[a * 3 + 1], uz = HP[b * 3 + 2] - HP[a * 3 + 2], vx = HP[d2 * 3] - HP[a * 3], vy = HP[d2 * 3 + 1] - HP[a * 3 + 1], vz = HP[d2 * 3 + 2] - HP[a * 3 + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const v of [a, b, d2]) { HN[v * 3] += nx; HN[v * 3 + 1] += ny; HN[v * 3 + 2] += nz; } }
  for (let v = 0; v < HN.length / 3; v++) { const l = Math.hypot(HN[v * 3], HN[v * 3 + 1], HN[v * 3 + 2]) || 1; HN[v * 3] /= l; HN[v * 3 + 1] /= l; HN[v * 3 + 2] /= l; }
  const hprim = od.createPrimitive().setAttribute('POSITION', acc(new Float32Array(HP), 'VEC3')).setAttribute('NORMAL', acc(HN, 'VEC3')).setIndices(acc(new Uint16Array(HI), 'SCALAR'));
  scene.addChild(od.createNode('hull').setMesh(od.createMesh('hull').addPrimitive(hprim)));
  hullTris = HI.length / 3;
}
await io.write(out, od);
console.log(JSON.stringify({ out, trisBefore: before, tris: I.length / 3, size: size.map((x) => +x.toFixed(2)), openEdgeRatio: +(open / E.size).toFixed(3), windingVsNormal: wrong, materials: 1, hullTris, tex: `${W}x${H}`, bytes: statSync(out).size, texBytes: jpg.length }));
