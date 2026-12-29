// Fox: EIGHT tails (PROFILE-3D.md section 7k; owner request "狐のしっぽは8本", the painting g14-fox has a fan of tails).
//   node scripts/profileart/a3d-tails8.mjs <in.glb> <dataDirWithMasks> <out.glb> <outMaskDir>      env: M3D_TOOLS (sharp)
// The Tripo model has ONE bushy tail (kept: it is the centre / lowest tail of the fan). Seven more tails are built procedurally in the SAME single mesh / material / atlas:
//   3 pairs (left / right, mirror images) that sweep out and up behind the robe like the fan of the painting, + one short tail rising behind the hood.
// 1. every extra tail = one smooth tube (Catmull-Rom centre line from the rump, plump radius profile, rounded tip, 10 sides), root inside the robe;
// 2. ALL seven tubes share ONE UV strip (same ring / side topology, u = normalised arclength of the canonical tube, v = angle): the strip is a free rectangle of the atlas (texels no triangle uses, 3 texel margin);
// 3. the strip is painted procedurally: white fur (colour = median of the old tail's own white texels) with strands, blue tuft tip with a jagged edge (colour = median of the old tail's blue texels); the blue tip carries the TAIL
//    region weight in maskC.G (soft edge), so member colours tint every tip exactly like the old tail's;
// 4. material.extras.tails8 = { v0, nvT, tubes, K, NV } so the rig (rig/build.mjs) can bind the tube vertices to the three shared tail bones by ring position (no extra bones).
// Deterministic. Mesh, UVs, masks and albedo outside the strip are untouched except that the albedo JPEG is re-encoded (quality 94).
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
import { readGlb, writeGlb } from './rig/glb.mjs';
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [inP, dataDir, outP, outMaskDir] = process.argv.slice(2);
const SIDES = 10, BODY = 12, ROOT_STEPS = 1, CAP_STEPS = 3, ATLAS = 1024, MASK = 512, PAD = 2;
// the extra tails: side = +1 / -1 (the fox's left = +x); phi = initial heading in degrees from straight down towards the side (180 = up); curl = extra turn (deg) over the length; zb = z of the middle (behind the robe)
export const TAILS = [
  { name: 'A', phi: 22, curl: 34, len: 0.28, zb: -0.185, r: 0.058 },
  { name: 'B', phi: 58, curl: 38, len: 0.3, zb: -0.2, r: 0.061 },
  { name: 'C', phi: 92, curl: 34, len: 0.27, zb: -0.215, r: 0.057 },
];
const ROOT = [0, 0.4, -0.03];
const RAD = [0.55, 0.9, 1, 1, 0.97, 0.88, 0.68]; // radius profile (x tail r) at s = 0, 1/6 .. 1 ; the root end is slim, the tip tapers
const specs = [...TAILS.flatMap((t) => [1, -1].map((side) => ({ ...t, side }))), { name: 'U', phi: 166, curl: 10, len: 0.2, zb: -0.2, r: 0.05, side: 1 }];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => mul(a, 1 / (len(a) || 1)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cr = (p0, p1, p2, p3, t) => [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t));
function centreLine(sp) { // control points of one tail
  const N = 6, pts = [ROOT.slice()]; let p = ROOT.slice();
  for (let i = 1; i <= N; i++) { const s = i / N, ang = ((sp.phi + sp.curl * s) * Math.PI) / 180; const step = sp.len / N; const d = nrm([sp.side * Math.sin(ang), -Math.cos(ang), 0]); p = add(p, mul(d, step)); const zz = ROOT[2] + (sp.zb - ROOT[2]) * sm(0, 0.45, s) + 0.012 * sm(0.6, 1, s); pts.push([p[0], p[1], zz]); p = [p[0], p[1], zz]; }
  return pts;
}
function tube(sp) { // rings of one tail: { c, rho, tan, ... }
  const ctrl = centreLine(sp), nc = ctrl.length; const ext = [add(ctrl[0], sub(ctrl[0], ctrl[1])), ...ctrl, add(ctrl[nc - 1], sub(ctrl[nc - 1], ctrl[nc - 2]))];
  const dense = [], denseR = []; for (let i = 0; i < nc - 1; i++) for (let k = 0; k < 30; k++) { const t = k / 30; dense.push(cr(ext[i], ext[i + 1], ext[i + 2], ext[i + 3], t)); const s = t * t * (3 - 2 * t); denseR.push((RAD[i] * (1 - s) + RAD[i + 1] * s) * sp.r); } dense.push(ctrl[nc - 1]); denseR.push(RAD[nc - 1] * sp.r);
  const cum = [0]; for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + len(sub(dense[i], dense[i - 1]))); const L = cum[cum.length - 1];
  const at = (s) => { let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return { c: add(mul(dense[i - 1], 1 - t), mul(dense[i], t)), r: denseR[i - 1] * (1 - t) + denseR[i] * t, tan: nrm(sub(dense[i], dense[i - 1])) }; };
  const rings = [], first = at(0), last = at(L), r0 = first.r, r1 = last.r;
  rings.push({ c: sub(first.c, mul(first.tan, r0)), rho: 0, n: mul(first.tan, -1), pole: true });
  for (let k = ROOT_STEPS; k >= 1; k--) { const ph = (k / (ROOT_STEPS + 1)) * (Math.PI / 2); rings.push({ c: sub(first.c, mul(first.tan, r0 * Math.sin(ph))), rho: r0 * Math.cos(ph), tan: first.tan, capPhi: -ph }); }
  for (let k = 0; k < BODY; k++) { const a = at((L * k) / (BODY - 1)); const a2 = at(Math.min(L, (L * k) / (BODY - 1) + 0.004)), a1 = at(Math.max(0, (L * k) / (BODY - 1) - 0.004)); rings.push({ c: a.c, rho: a.r, tan: a.tan, slope: (a2.r - a1.r) / (len(sub(a2.c, a1.c)) || 1) }); }
  for (let k = 1; k <= CAP_STEPS; k++) { const ph = (k / (CAP_STEPS + 1)) * (Math.PI / 2); rings.push({ c: add(last.c, mul(last.tan, r1 * Math.sin(ph))), rho: r1 * Math.cos(ph), tan: last.tan, capPhi: ph }); }
  rings.push({ c: add(last.c, mul(last.tan, r1)), rho: 0, n: last.tan, pole: true });
  const K = rings.length; let nPrev = nrm(sub([0, 0, 1], mul(first.tan, dot([0, 0, 1], first.tan)))); const frames = []; let tPrev = first.tan;
  for (let k = 0; k < K; k++) { const R = rings[k]; const tg = R.tan ?? (k === 0 ? first.tan : last.tan); if (k > 0) { const ax = cross(tPrev, tg), s = len(ax), c = dot(tPrev, tg); if (s > 1e-9) { const kx = mul(ax, 1 / s), th = Math.atan2(s, c); nPrev = add(add(mul(nPrev, Math.cos(th)), mul(cross(kx, nPrev), Math.sin(th))), mul(kx, dot(kx, nPrev) * (1 - Math.cos(th)))); } } tPrev = tg; nPrev = nrm(sub(nPrev, mul(tg, dot(nPrev, tg)))); frames.push({ n: nPrev, b: cross(tg, nPrev) }); }
  const S = [0]; for (let k = 1; k < K; k++) S.push(S[k - 1] + len(sub(rings[k].c, rings[k - 1].c)));
  const NV = SIDES + 1, pos = [], nor = [];
  for (let k = 0; k < K; k++) { const R = rings[k], F = frames[k]; for (let j = 0; j < NV; j++) { const th = (j / SIDES) * Math.PI * 2; const dir = add(mul(F.n, Math.cos(th)), mul(F.b, Math.sin(th))); let p, nn; if (R.pole) { p = R.c; nn = R.n; } else { p = add(R.c, mul(dir, R.rho)); if (R.capPhi !== undefined) nn = nrm(add(mul(dir, Math.cos(R.capPhi)), mul(R.tan, Math.sin(R.capPhi)))); else nn = nrm(sub(dir, mul(R.tan, R.slope ?? 0))); } pos.push(p); nor.push(nn); } }
  const tri = [];
  for (let k = 0; k < K - 1; k++) for (let j = 0; j < SIDES; j++) { const a = k * NV + j, b = k * NV + j + 1, c = (k + 1) * NV + j, d = (k + 1) * NV + j + 1; if (k === 0) tri.push([a, d, c]); else if (k === K - 2) tri.push([a, b, c]); else { tri.push([a, b, c]); tri.push([b, d, c]); } }
  let bad = 0; for (const t of tri) { const [a, b, c] = t.map((i) => pos[i]); const fn = cross(sub(b, a), sub(c, a)); const cen = mul(add(add(a, b), c), 1 / 3); const ring = Math.floor(t[0] / NV); if (dot(fn, sub(cen, rings[Math.min(K - 1, ring)].c)) < 0) bad++; }
  if (bad > tri.length / 2) for (const t of tri) { const x = t[1]; t[1] = t[2]; t[2] = x; }
  return { pos, nor, tri, K, NV, S };
}
// ---------- model, old tail colours
const m = readGlb(inP); const nV = m.position.length / 3, nT = m.index.length / 3;
const albedo = await sharp(m.image).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const A = Buffer.from(albedo.data);
const mk = []; for (const k of ['A', 'B', 'C']) mk.push(Buffer.from((await sharp(`${dataDir}/fox.mask${k}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data));
// old tail texels: triangles behind the robe (centroid z < -0.12, 0.1 < y < 0.5, |x| < 0.14): median of the white fur and of the blue tip
const furR = [], furG = [], furB = [], bluR = [], bluG = [], bluB = []; const med = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
for (let t = 0; t < nT; t++) { const ids = [0, 1, 2].map((k) => m.index[t * 3 + k]); const cz = (m.position[ids[0] * 3 + 2] + m.position[ids[1] * 3 + 2] + m.position[ids[2] * 3 + 2]) / 3, cy = (m.position[ids[0] * 3 + 1] + m.position[ids[1] * 3 + 1] + m.position[ids[2] * 3 + 1]) / 3, cx = (m.position[ids[0] * 3] + m.position[ids[1] * 3] + m.position[ids[2] * 3]) / 3;
  if (cz > -0.12 || cy < 0.1 || cy > 0.5 || Math.abs(cx) > 0.14) continue; const u = (m.uv[ids[0] * 2] + m.uv[ids[1] * 2] + m.uv[ids[2] * 2]) / 3, v = (m.uv[ids[0] * 2 + 1] + m.uv[ids[1] * 2 + 1] + m.uv[ids[2] * 2 + 1]) / 3; const o = (Math.min(ATLAS - 1, Math.floor(v * ATLAS)) * ATLAS + Math.min(ATLAS - 1, Math.floor(u * ATLAS))) * 3; const r = A[o], g = A[o + 1], b = A[o + 2];
  if (b - r > 70) { bluR.push(r); bluG.push(g); bluB.push(b); } else if (b - r < -5 && r > 225) { furR.push(r); furG.push(g); furB.push(b); } }
const FUR = [med(furR), med(furG), med(furB)], BLUE = [med(bluR), med(bluG), med(bluB)]; console.log('old tail colours: fur', FUR.join(','), `(${furR.length})`, 'blue', BLUE.join(','), `(${bluR.length})`);
// ---------- tubes
const tubes = specs.map((sp) => ({ sp, ...tube(sp) })); const canon = tubes.find((t) => t.sp.name === 'B'); const U01 = canon.S.map((s) => s / canon.S[canon.K - 1]);
// ---------- free atlas rectangle (no triangle texel within 3 texels)
const own = new Uint8Array(ATLAS * ATLAS);
for (let t = 0; t < nT; t++) { const ids = [0, 1, 2].map((k) => m.index[t * 3 + k]); const xs = ids.map((i) => m.uv[i * 2] * ATLAS), ys = ids.map((i) => m.uv[i * 2 + 1] * ATLAS); const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 1), x1 = Math.min(ATLAS - 1, Math.ceil(Math.max(...xs)) + 1), y0 = Math.max(0, Math.floor(Math.min(...ys)) - 1), y1 = Math.min(ATLAS - 1, Math.ceil(Math.max(...ys)) + 1);
  const d = (xs[1] - xs[0]) * (ys[2] - ys[0]) - (xs[2] - xs[0]) * (ys[1] - ys[0]); if (Math.abs(d) < 1e-9) continue;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5; const w1 = ((px - xs[0]) * (ys[2] - ys[0]) - (xs[2] - xs[0]) * (py - ys[0])) / d, w2 = ((xs[1] - xs[0]) * (py - ys[0]) - (px - xs[0]) * (ys[1] - ys[0])) / d, w0 = 1 - w1 - w2; const e = -1.2 / 1024; if (w0 >= e && w1 >= e && w2 >= e) own[y * ATLAS + x] = 1; } }
const DIL = 3, used = new Uint8Array(ATLAS * ATLAS); for (let y = 0; y < ATLAS; y++) for (let x = 0; x < ATLAS; x++) if (own[y * ATLAS + x]) for (let dy = -DIL; dy <= DIL; dy++) for (let dx = -DIL; dx <= DIL; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < ATLAS && yy < ATLAS) used[yy * ATLAS + xx] = 1; }
const sat = new Int32Array((ATLAS + 1) * (ATLAS + 1)); for (let y = 0; y < ATLAS; y++) for (let x = 0; x < ATLAS; x++) sat[(y + 1) * (ATLAS + 1) + x + 1] = used[y * ATLAS + x] + sat[y * (ATLAS + 1) + x + 1] + sat[(y + 1) * (ATLAS + 1) + x] - sat[y * (ATLAS + 1) + x];
const freeRect = (w, h) => { for (let y = 0; y + h <= ATLAS; y += 2) for (let x = 0; x + w <= ATLAS; x += 2) { const s = sat[(y + h) * (ATLAS + 1) + x + w] - sat[y * (ATLAS + 1) + x + w] - sat[(y + h) * (ATLAS + 1) + x] + sat[y * (ATLAS + 1) + x]; if (s === 0) return { x, y, w, h }; } return null; };
// the atlas has no big free block (largest ~64 x 64 texels): the tail strip is a COLS x ROWS grid of 64 x 64 tiles (tile = a range of rings x a range of sides of the tube), each in its own free rectangle
const COLS = +(process.env.T8_COLS ?? 5), ROWS = +(process.env.T8_ROWS ?? 3), TS = +(process.env.T8_TS ?? 40); const tiles = [];
const markUsed = (r) => { for (let y = Math.max(0, r.y - DIL); y < Math.min(ATLAS, r.y + r.h + DIL); y++) for (let x = Math.max(0, r.x - DIL); x < Math.min(ATLAS, r.x + r.w + DIL); x++) used[y * ATLAS + x] = 1; };
const satBuild = () => { for (let y = 0; y < ATLAS; y++) for (let x = 0; x < ATLAS; x++) sat[(y + 1) * (ATLAS + 1) + x + 1] = used[y * ATLAS + x] + sat[y * (ATLAS + 1) + x + 1] + sat[(y + 1) * (ATLAS + 1) + x] - sat[y * (ATLAS + 1) + x]; };
for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) { satBuild(); const rc = freeRect(TS, TS); if (!rc) throw new Error('no free TSxTS atlas rectangle for tail tile ' + c + ',' + r); markUsed(rc); tiles.push({ ...rc, c, r }); }
console.log('tiles', tiles.map((t) => `${t.x},${t.y}`).join(' '));
// ring / side ranges of the tiles
const ringCuts = Array.from({ length: COLS + 1 }, (_, i) => Math.round((i * (canon.K - 1)) / COLS)), sideCuts = Array.from({ length: ROWS + 1 }, (_, i) => Math.round((i * SIDES) / ROWS));
// ---------- paint the tiles (s = normalised arclength u, v = angle fraction; wraps in v)
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const pnoise = (x, y, per) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi; const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); const wy = (v) => ((v % per) + per) % per; const a = hash(xi, wy(yi)), b = hash(xi + 1, wy(yi)), c = hash(xi, wy(yi + 1)), d = hash(xi + 1, wy(yi + 1)); return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy; };
const TIP0 = 0.66;
function paint(s01, v01) { // v01 wraps; returns colour + tip weight q
  const jag = (pnoise(v01 * 11, 3.3, 11) - 0.5) * 0.1 + 0.05 * Math.abs(Math.sin(v01 * Math.PI * 5)); // tuft edge of the blue tip
  const q = sm(TIP0 + jag, TIP0 + jag + 0.17, s01) * (0.94 + 0.06 * pnoise(s01 * 40, v01 * 24, 24));
  const fur = (pnoise(s01 * 60, v01 * 10, 10) - 0.5) * 14 + (pnoise(s01 * 200, v01 * 30, 30) - 0.5) * 12 + (pnoise(s01 * 520, v01 * 60, 60) - 0.5) * 8;
  const shade = 1 + 0.03 * Math.cos(v01 * Math.PI * 2 + 2.2) - 0.05 * (1 - sm(0, 0.18, s01)); // the root end a little darker (sits in the robe's shadow)
  const col = [0, 1, 2].map((k) => Math.max(0, Math.min(255, (FUR[k] * (1 - q) + BLUE[k] * q) * shade + fur * (1 - 0.4 * q))));
  return { col, q };
}
const tileSV = (t, lx, ly) => { const ua = U01[ringCuts[t.c]], ub = U01[ringCuts[t.c + 1]], ja = sideCuts[t.r], jb = sideCuts[t.r + 1]; const fu = (lx - PAD) / (TS - 2 * PAD - 1), fv = (ly - PAD) / (TS - 2 * PAD); return { s: Math.max(0, Math.min(1, ua + fu * (ub - ua))), v: ((((ja + fv * (jb - ja)) / SIDES) % 1) + 1) % 1 }; };
for (const t of tiles) {
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const { s, v } = tileSV(t, x, y); const { col } = paint(s, v); const o = ((t.y + y) * ATLAS + t.x + x) * 3; for (let k = 0; k < 3; k++) A[o + k] = Math.round(col[k]); }
  for (let my = t.y / 2; my < (t.y + TS) / 2; my++) for (let mx = t.x / 2; mx < (t.x + TS) / 2; mx++) { const { s, v } = tileSV(t, mx * 2 + 1 - t.x, my * 2 + 1 - t.y); const { q } = paint(s, v); const o = (my * MASK + mx) * 3; for (let i = 0; i < 3; i++) { mk[i][o] = 0; mk[i][o + 1] = 0; mk[i][o + 2] = 0; } mk[2][o + 1] = Math.round(255 * q); }
}
// ---------- append the tubes
const posO = Array.from(m.position), norO = Array.from(m.normal), uvO = Array.from(m.uv), idxO = Array.from(m.index); const v0 = posO.length / 3; const NVT = 0; let tubeStride = 0;
for (const T of tubes) { const vmap = new Map(); const vid = (k, j, tile) => { const key = `${k},${j},${tile}`; let id = vmap.get(key); if (id === undefined) { id = posO.length / 3; vmap.set(key, id); const i = k * T.NV + j; posO.push(...T.pos[i]); norO.push(...T.nor[i]); const ua = U01[ringCuts[tiles[tile].c]], ub = U01[ringCuts[tiles[tile].c + 1]], ja = sideCuts[tiles[tile].r], jb = sideCuts[tiles[tile].r + 1]; const tl = tiles[tile]; uvO.push((tl.x + PAD + ((U01[k] - ua) / (ub - ua)) * (TS - 2 * PAD - 1) + 0.5) / ATLAS, (tl.y + PAD + ((j - ja) / (jb - ja)) * (TS - 2 * PAD) + 0.5) / ATLAS); } return id; };
  for (const t of T.tri) { const rk = Math.min(...t.map((i) => Math.floor(i / T.NV))), jj = Math.min(...t.map((i) => i % T.NV)), jmax = Math.max(...t.map((i) => i % T.NV)); const jq = Math.min(jj, jmax - 1); let c = ringCuts.findIndex((v, i) => i < COLS && rk >= v && rk < ringCuts[i + 1]); if (c < 0) c = COLS - 1; const r = sideCuts.findIndex((v, i) => i < ROWS && jq >= v && jq < sideCuts[i + 1]); const tile = c * ROWS + r; idxO.push(...t.map((i) => vid(Math.floor(i / T.NV), i % T.NV, tile))); }
  T.vEnd = posO.length / 3; }
const nvOut = posO.length / 3; const out = { ...m, position: Float32Array.from(posO), normal: Float32Array.from(norO), uv: Float32Array.from(uvO), index: nvOut < 65536 ? Uint16Array.from(idxO) : Uint32Array.from(idxO) };
out.image = await sharp(A, { raw: { width: ATLAS, height: ATLAS, channels: 3 } }).jpeg({ quality: 94, progressive: true }).toBuffer(); out.imageMime = 'image/jpeg';
out.material = { ...(m.material ?? {}), extras: { ...(m.material?.extras ?? {}), tails8: { v0, tubes: tubes.map((T) => T.vEnd), K: canon.K, NV: canon.NV, ringOf: 'from the vertex position: nearest ring of the tube (rig/build.mjs)' , roots: specs.map(() => ROOT), tips: tubes.map((T) => T.pos[(T.K - 1) * T.NV]) } } };
writeGlb(outP, out, null); mkdirSync(outMaskDir, { recursive: true });
for (const [q, k] of ['A', 'B', 'C'].entries()) await sharp(mk[q], { raw: { width: MASK, height: MASK, channels: 3 } }).png({ compressionLevel: 9 }).toFile(`${outMaskDir}/fox.mask${k}.png`);
console.log('fox tails8: tris', nT, '->', out.index.length / 3, 'verts', nV, '->', nvOut, 'tubes', tubes.length);
