// Region masks in UV space for a processed animal GLB (PROFILE-3D.md section 3).
//   node scripts/profileart/a3d-masks.mjs <animal> <model.glb> <outdir>      env: M3D_TOOLS
// 1. rasterise the mesh into its UV atlas (every texel knows its 3D position + normal),
// 2. calibrate an orthographic FRONT projection of the model onto the 2D base art (grid search on colour agreement of front-facing texels),
// 3. labels of the art's region map (regions/<animal>.region.png) are read for confident front texels = TRAINING set; a kd-tree kNN on
//    (blurred OKLab colour, local contrast, 3D position) labels EVERY texel (back, sides, tail), confident front texels keep the projected label,
// 4. soft weights (UV-space gaussian, gutters filled from the nearest island texel) packed in two RGBA PNGs: maskA = robe, trim, boot, ear; maskB = forehead, cheek, blush, tail,
// 5. region source stats (L, C, h) measured on the 3D texture itself (the recolour works from the region's own mean).
// Outputs: <outdir>/<animal>.maskA.png, .maskB.png, .stats.json (stats + calibration + counts), .debug-labels.png, .debug-front.png
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';
import { ROOT, SOURCES, mapPath, loadLabels, loadRgba } from '../profile/io.mjs';
import { rgbToOklab } from '../profile/recolour-core.mjs';
import { buildAtlas } from './a3d-atlas.mjs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const sharp = req('sharp');
const [animal, glbPath, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const ID_COL = [[255, 255, 255], [60, 160, 60], [240, 220, 120], [60, 120, 230], [240, 140, 200], [140, 70, 200], [230, 130, 40], [240, 60, 90], [40, 200, 200]];
// ---------- model + atlas
const { W, H, cover, POS, NRM, TD, doc, tex } = await buildAtlas(glbPath);
const nCover = cover.reduce((s, v) => s + v, 0);
// ---------- art + region map
const art = await loadRgba(`${ROOT}/${SOURCES[animal]}`), lab = await loadLabels(mapPath(animal));
const AW = art.w, AH = art.h;
let ax0 = 1e9, ax1 = -1, ay0 = 1e9, ay1 = -1; // art figure bbox (any non-paper pixel = alpha of the cut front)
{ const fr = await sharp(`${ROOT}/scripts/profileart/a3d-refs/${animal}-front.jpg`).removeAlpha().raw().toBuffer(); for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) { const i = (y * AW + x) * 3; if (Math.min(fr[i], fr[i + 1], fr[i + 2]) < 236) { ax0 = Math.min(ax0, x); ax1 = Math.max(ax1, x); ay0 = Math.min(ay0, y); ay1 = Math.max(ay1, y); } } }
let mx0 = 1e9, mx1 = -1e9; for (let o = 0; o < W * H; o++) if (cover[o]) { mx0 = Math.min(mx0, POS[o * 3]); mx1 = Math.max(mx1, POS[o * 3]); }
const FH = ay1 - ay0 + 1;
const artRgb = (x, y) => { const i = (Math.max(0, Math.min(AH - 1, Math.round(y))) * AW + Math.max(0, Math.min(AW - 1, Math.round(x)))) * 4; return [art.rgba[i], art.rgba[i + 1], art.rgba[i + 2]]; };
// front-facing sample set (subsampled) for the calibration
const fronts = []; for (let o = 0; o < W * H; o += 3) if (cover[o] && NRM[o * 3 + 2] > 0.55) fronts.push(o);
const proj = (o, cal) => [cal.cx + (POS[o * 3] - (mx0 + mx1) / 2) * cal.sx, cal.by - POS[o * 3 + 1] * cal.sy];
const cost = (cal) => { let s = 0, n = 0; for (let k = 0; k < fronts.length; k += 7) { const o = fronts[k], [x, y] = proj(o, cal); const a = artRgb(x, y); s += Math.min(120, Math.abs(a[0] - TD[o * 3]) + Math.abs(a[1] - TD[o * 3 + 1]) + Math.abs(a[2] - TD[o * 3 + 2])); n++; } return s / n; };
let cal = { cx: (ax0 + ax1) / 2, by: ay1, sx: FH, sy: FH }, best = cost(cal);
for (const step of [24, 12, 6, 3, 1.5]) for (let it = 0; it < 4; it++) {
  let moved = false;
  for (const d of [[step, 0, 0, 0], [-step, 0, 0, 0], [0, step, 0, 0], [0, -step, 0, 0], [0, 0, step * 0.004, 0], [0, 0, -step * 0.004, 0], [0, 0, 0, step * 0.004], [0, 0, 0, -step * 0.004]]) {
    const c2 = { cx: cal.cx + d[0], by: cal.by + d[1], sx: cal.sx * (1 + d[2]), sy: cal.sy * (1 + d[3]) }; const c = cost(c2); if (c < best - 1e-6) { best = c; cal = c2; moved = true; }
  }
  if (!moved) break;
}
console.log('calibration', JSON.stringify(cal), 'cost', best.toFixed(1), 'cover', nCover);
// ---------- features
const okl = new Float32Array(W * H * 3); for (let o = 0; o < W * H; o++) if (cover[o]) { const q = rgbToOklab(TD[o * 3], TD[o * 3 + 1], TD[o * 3 + 2]); okl[o * 3] = q[0]; okl[o * 3 + 1] = q[1]; okl[o * 3 + 2] = q[2]; }
const blur3 = async (arr, ch, sigma) => { const buf = Buffer.alloc(W * H * ch * 4); const f = new Float32Array(buf.buffer, buf.byteOffset, W * H * ch); f.set(arr); return null; };
// local mean / std of L in a (2r+1)^2 box (cover-aware)
const R2 = +(process.env.A3D_R2 ?? 2); const mL = new Float32Array(W * H), sL = new Float32Array(W * H), mA = new Float32Array(W * H), mB = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = y * W + x; if (!cover[o]) continue; let s = 0, s2 = 0, a = 0, b = 0, n = 0;
  for (let dy = -R2; dy <= R2; dy++) for (let dx = -R2; dx <= R2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (!cover[q]) continue; const L = okl[q * 3]; s += L; s2 += L * L; a += okl[q * 3 + 1]; b += okl[q * 3 + 2]; n++; }
  mL[o] = s / n; sL[o] = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)); mA[o] = a / n; mB[o] = b / n;
}
const WC = +(process.env.A3D_WC ?? 12), WP = +(process.env.A3D_WP ?? 0.4);
const FD = 10, feat = (o) => [mL[o] * 3, mA[o] * WC * 0.7, mB[o] * WC * 0.7, sL[o] * 8, okl[o * 3] * 2, okl[o * 3 + 1] * WC, okl[o * 3 + 2] * WC, POS[o * 3] * WP, POS[o * 3 + 1] * WP * 1.4, POS[o * 3 + 2] * WP];
// ---------- training set from the front projection
const train = [], trainLab = [];
let agree = 0, tot = 0;
for (let o = 0; o < W * H; o++) {
  if (!cover[o] || NRM[o * 3 + 2] < 0.6) continue;
  const [x, y] = proj(o, cal); const xi = Math.round(x), yi = Math.round(y); if (xi < 3 || yi < 3 || xi >= AW - 3 || yi >= AH - 3) continue;
  const l0 = lab.labels[yi * AW + xi]; let uniform = true; for (let dy = -3; dy <= 3 && uniform; dy += 3) for (let dx = -3; dx <= 3; dx += 3) if (lab.labels[(yi + dy) * AW + xi + dx] !== l0) { uniform = false; break; }
  if (!uniform) continue; const a = artRgb(x, y); const diff = Math.abs(a[0] - TD[o * 3]) + Math.abs(a[1] - TD[o * 3 + 1]) + Math.abs(a[2] - TD[o * 3 + 2]); tot++;
  if (diff > 60) continue; agree++;
  train.push(o); trainLab.push(l0);
}
console.log('train', train.length, 'agree', agree, '/', tot);
// ---------- kd-tree kNN
const nT = train.length, TF = new Float32Array(nT * FD); for (let i = 0; i < nT; i++) TF.set(feat(train[i]), i * FD);
const order = Array.from({ length: nT }, (_, i) => i); const nodes = [];
const build = (lo, hi, depth) => { if (hi - lo <= 8) return { leaf: [lo, hi] }; const ax = depth % FD; const seg = order.slice(lo, hi).sort((a, b) => TF[a * FD + ax] - TF[b * FD + ax]); for (let i = 0; i < seg.length; i++) order[lo + i] = seg[i]; const mid = (lo + hi) >> 1; return { ax, val: TF[order[mid] * FD + ax], l: build(lo, mid, depth + 1), r: build(mid, hi, depth + 1) }; };
const tree = build(0, nT, 0);
const KNN = 11;
const query = (f) => {
  const bd = new Float32Array(KNN).fill(1e30), bi = new Int32Array(KNN).fill(-1);
  const visit = (nd) => {
    if (nd.leaf) { for (let k = nd.leaf[0]; k < nd.leaf[1]; k++) { const i = order[k]; let d = 0; for (let a = 0; a < FD; a++) { const df = TF[i * FD + a] - f[a]; d += df * df; } if (d < bd[KNN - 1]) { let p = KNN - 1; while (p > 0 && bd[p - 1] > d) { bd[p] = bd[p - 1]; bi[p] = bi[p - 1]; p--; } bd[p] = d; bi[p] = i; } } return; }
    const df = f[nd.ax] - nd.val, [near, far] = df < 0 ? [nd.l, nd.r] : [nd.r, nd.l]; visit(near); if (df * df < bd[KNN - 1]) visit(far);
  };
  visit(tree); const votes = new Float32Array(9); for (let k = 0; k < KNN; k++) if (bi[k] >= 0) votes[trainLab[bi[k]]] += 1 / (1 + bd[k] * 20); let b = 0; for (let k = 1; k < 9; k++) if (votes[k] > votes[b]) b = k; return b;
};
const L = new Uint8Array(W * H);
for (let o = 0; o < W * H; o++) if (cover[o]) L[o] = query(feat(o));
// confident front texels keep the projected label
const direct = new Set(train); for (let i = 0; i < nT; i++) if (trainLab[i] !== L[train[i]]) { /* kNN disagrees: trust the painted map only if colour agrees closely */ const o = train[i]; const [x, y] = proj(o, cal); const a = artRgb(x, y); if (Math.abs(a[0] - TD[o * 3]) + Math.abs(a[1] - TD[o * 3 + 1]) + Math.abs(a[2] - TD[o * 3 + 2]) < 24) L[o] = trainLab[i]; }
// colour rescue: texels the kNN left as fixed whose hue/chroma sit inside the robe's own window (hood lining in shade, robe edges seen from the side). Only when the animal's
// fixed texels are far from the robe hue (a blue wolf or an orange sheep keeps the kNN result).
{
  const rs = {}; for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] !== 1) continue; rs.n = (rs.n ?? 0) + 1; rs.L = (rs.L ?? 0) + okl[o * 3]; rs.a = (rs.a ?? 0) + okl[o * 3 + 1]; rs.b = (rs.b ?? 0) + okl[o * 3 + 2]; }
  if (rs.n) {
    const rh = (Math.atan2(rs.b, rs.a) * 180) / Math.PI, rL = rs.L / rs.n, rC = Math.hypot(rs.a, rs.b) / rs.n; const dh = (h) => Math.abs(((h - rh + 540) % 360) - 180);
    let fa = 0, fb = 0, fn = 0; for (let o = 0; o < W * H; o += 7) { if (!cover[o] || L[o] !== 0) continue; const C = Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]); if (C < 0.03) continue; fa += okl[o * 3 + 1]; fb += okl[o * 3 + 2]; fn++; }
    const fh = fn ? (Math.atan2(fb, fa) * 180) / Math.PI : rh + 180; const enable = process.env.A3D_RESCUE ? process.env.A3D_RESCUE === '1' : dh(fh) > 45;
    // trim window (cream-gold band whose hue sits next to the robe's): same idea, narrower
    const ts = {}; for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] !== 2) continue; ts.n = (ts.n ?? 0) + 1; ts.L = (ts.L ?? 0) + okl[o * 3]; ts.a = (ts.a ?? 0) + okl[o * 3 + 1]; ts.b = (ts.b ?? 0) + okl[o * 3 + 2]; }
    const th = ts.n ? (Math.atan2(ts.b, ts.a) * 180) / Math.PI : null, tC = ts.n ? Math.hypot(ts.a, ts.b) / ts.n : 0, tL = ts.n ? ts.L / ts.n : 0; const dht = (h) => Math.abs(((h - th + 540) % 360) - 180);
    let n = 0, nt = 0; if (enable) for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] !== 0) continue; const a = okl[o * 3 + 1], b = okl[o * 3 + 2], C = Math.hypot(a, b); const h = (Math.atan2(b, a) * 180) / Math.PI;
      if (C > 0.45 * rC && dh(h) < 22 && okl[o * 3] > rL - 0.32 && okl[o * 3] < rL + 0.2) { L[o] = 1; n++; }
      else if (th !== null && dht(fh) > 25 && C > 0.8 * tC && dht(h) < 12 && okl[o * 3] > tL - 0.2 && okl[o * 3] < tL + 0.12) { L[o] = 2; nt++; } }
    console.log('trim rescue added', nt);
    // animals whose fur hue sits next to the robe's (orange sheep, blue wolf): the same window, but only inside a robe-dominated neighbourhood (>= 60 % robe texels within 11 px)
    let nd2 = 0; if (!enable) { const ind = new Float32Array(W * H), cvf = Float32Array.from(cover); for (let o = 0; o < W * H; o++) if (cover[o] && L[o] === 1) ind[o] = 1; const bx = (src, r) => { const t = new Float32Array(W * H), o2 = new Float32Array(W * H); for (let y = 0; y < H; y++) { let acc = 0; for (let x = -r; x <= r; x++) acc += x >= 0 && x < W ? src[y * W + x] : 0; for (let x = 0; x < W; x++) { t[y * W + x] = acc; acc += (x + r + 1 < W ? src[y * W + x + r + 1] : 0) - (x - r >= 0 ? src[y * W + x - r] : 0); } } for (let x = 0; x < W; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += y >= 0 && y < H ? t[y * W + x] : 0; for (let y = 0; y < H; y++) { o2[y * W + x] = acc; acc += (y + r + 1 < H ? t[(y + r + 1) * W + x] : 0) - (y - r >= 0 ? t[(y - r) * W + x] : 0); } } return o2; };
      const dn = bx(ind, 11), cd = bx(cvf, 11); for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] !== 0 || dn[o] / Math.max(1, cd[o]) < 0.6) continue; const a = okl[o * 3 + 1], b = okl[o * 3 + 2], C = Math.hypot(a, b); const h = (Math.atan2(b, a) * 180) / Math.PI; if (C > 0.45 * rC && dh(h) < 22 && okl[o * 3] > rL - 0.32 && okl[o * 3] < rL + 0.2) { L[o] = 1; nd2++; } } }
    console.log('dense robe rescue added', nd2);
    // robe demote: pale low-chroma texels labelled robe (a white tail ball, wool) are not the robe cloth
    let nrd = 0; for (let o = 0; o < W * H; o++) if (cover[o] && L[o] === 1 && Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]) < 0.3 * rC && okl[o * 3] > rL) { L[o] = 0; nrd++; }
    console.log('robe demote', nrd);
    // boot demote: texels of the boot class that are white / cream (the boot body is fixed, only the cuff band, laces and sole line carry the colour)
    let nd = 0; const bs = {}; for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] !== 3) continue; bs.n = (bs.n ?? 0) + 1; bs.C = (bs.C ?? 0) + Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]); }
    if (bs.n) { const bC = bs.C / bs.n; for (let o = 0; o < W * H; o++) if (cover[o] && L[o] === 3 && Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]) < 0.38 * bC) { L[o] = 0; nd++; } }
    console.log('boot demote', nd);
    // trim demote: white / near-white texels labelled trim (a white tail tip, white fur) are not the coloured lattice band
    let ndt = 0; if (ts.n) for (let o = 0; o < W * H; o++) if (cover[o] && L[o] === 2 && Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]) < 0.3 * tC && okl[o * 3] > tL) { L[o] = 0; ndt++; }
    console.log('trim demote', ndt);
    console.log('robe rescue', enable ? 'on' : 'off', 'fixed-fur hue', fh.toFixed(0), 'robe hue', rh.toFixed(0), 'added', n);
  }
}
// side-seam stripe clean-up (Tripo smears the painted silhouette outline across the side faces as thick dark red-brown bars inside the robe): texels left as FIXED that are dark and
// warm inside a robe-dominated neighbourhood are repainted from the robe around them (diffusion fill in the atlas) and become robe. Off with A3D_STRIPES=0.
let nStripe = 0;
if (process.env.A3D_STRIPES !== '0') {
  const ind = new Float32Array(W * H); let rL = 0, rn = 0, ra = 0, rb = 0; for (let o = 0; o < W * H; o++) if (cover[o] && L[o] === 1) { ind[o] = 1; rL += okl[o * 3]; ra += okl[o * 3 + 1]; rb += okl[o * 3 + 2]; rn++; }
  if (rn > 5000) {
    rL /= rn; const rh = (Math.atan2(rb, ra) * 180) / Math.PI;
    const cv = Float32Array.from(cover); const box = (src, r) => { const t = new Float32Array(W * H), o2 = new Float32Array(W * H); for (let y = 0; y < H; y++) { let acc = 0; for (let x = -r; x <= r; x++) acc += x >= 0 && x < W ? src[y * W + x] : 0; for (let x = 0; x < W; x++) { t[y * W + x] = acc; acc += (x + r + 1 < W ? src[y * W + x + r + 1] : 0) - (x - r >= 0 ? src[y * W + x - r] : 0); } } for (let x = 0; x < W; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += y >= 0 && y < H ? t[y * W + x] : 0; for (let y = 0; y < H; y++) { o2[y * W + x] = acc; acc += (y + r + 1 < H ? t[(y + r + 1) * W + x] : 0) - (y - r >= 0 ? t[(y - r) * W + x] : 0); } } return o2; };
    const dens = box(ind, 11), cd = box(cv, 11); const stripe = new Uint8Array(W * H);
    for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] > 1) continue; if (dens[o] / Math.max(1, cd[o]) < 0.5) continue; if (L[o] === 1 && okl[o * 3] > rL - 0.28) continue; /* robe-labelled texels count only when very dark (the outline protection would leave them dark) */ const a = okl[o * 3 + 1], b = okl[o * 3 + 2], h = (Math.atan2(b, a) * 180) / Math.PI; const dh = Math.abs(((h - rh + 540) % 360) - 180); if (okl[o * 3] < rL - 0.12 && (dh > 35 || okl[o * 3] < rL - 0.2)) stripe[o] = 1; }
    // grow 2 px, then diffusion fill from the robe texels around
    for (let it = 0; it < 4; it++) { const c = stripe.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (!cover[o] || L[o] === 2) continue; if (stripe[o - 1] || stripe[o + 1] || stripe[o - W] || stripe[o + W]) c[o] = 1; } stripe.set(c); }
    const col = new Float32Array(W * H * 3); for (let o = 0; o < W * H; o++) { col[o * 3] = TD[o * 3]; col[o * 3 + 1] = TD[o * 3 + 1]; col[o * 3 + 2] = TD[o * 3 + 2]; }
    const known = new Uint8Array(W * H); const todo = []; for (let o = 0; o < W * H; o++) { if (stripe[o]) { nStripe++; todo.push(o); } else if (cover[o] && L[o] === 1) known[o] = 1; }
    // init from the nearest known robe texel (peeling), then relax
    let front = todo.slice(), pending = new Set(todo); for (let pass = 0; pass < 40 && pending.size; pass++) { const got = []; for (const o of pending) { let r = 0, g = 0, b = 0, n = 0; for (const q of [o - 1, o + 1, o - W, o + W, o - W - 1, o - W + 1, o + W - 1, o + W + 1]) if (known[q]) { r += col[q * 3]; g += col[q * 3 + 1]; b += col[q * 3 + 2]; n++; } if (n) { col[o * 3] = r / n; col[o * 3 + 1] = g / n; col[o * 3 + 2] = b / n; got.push(o); } } for (const o of got) { known[o] = 1; pending.delete(o); } if (!got.length) break; }
    for (let it = 0; it < 60; it++) for (const o of todo) { let r = 0, g = 0, b = 0, n = 0; for (const q of [o - 1, o + 1, o - W, o + W]) if (cover[q] && (known[q] || stripe[q])) { r += col[q * 3]; g += col[q * 3 + 1]; b += col[q * 3 + 2]; n++; } if (n) { col[o * 3] = r / n; col[o * 3 + 1] = g / n; col[o * 3 + 2] = b / n; } }
    for (const o of todo) { if (!known[o]) continue; // a touch of the robe's own grain: the albedo's high-pass from a robe texel 7 px away
      for (let c = 0; c < 3; c++) { const g = (TD[((o + 7 * W) % (W * H)) * 3 + c] - TD[((o + 7 * W + 1) % (W * H)) * 3 + c]) * 0.5; TD[o * 3 + c] = Math.max(0, Math.min(255, Math.round(col[o * 3 + c] + (L[(o + 7 * W) % (W * H)] === 1 ? g : 0)))); } const q = rgbToOklab(TD[o * 3], TD[o * 3 + 1], TD[o * 3 + 2]); okl[o * 3] = q[0]; okl[o * 3 + 1] = q[1]; okl[o * 3 + 2] = q[2]; L[o] = 1; }
    console.log('stripe clean-up texels', nStripe);
  }
}
// maroon-bar clean-up (opt-in per animal, A3D_MAROON=1: pale-furred animals only, where a thick dark red-brown bar can only be Tripo's smeared silhouette outline; a brown dog or sheep has such colours legitimately):
// texels that are dark, red-brown and still there after a 5x5 opening (thick, so whiskers / outlines / claws stay) are repainted from their neighbours and take their label.
let nMaroon = 0;
if (process.env.A3D_MAROON === '1') {
  const bar = new Uint8Array(W * H); for (let o = 0; o < W * H; o++) { if (!cover[o]) continue; const a = okl[o * 3 + 1], b = okl[o * 3 + 2], C = Math.hypot(a, b), h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360, l0 = okl[o * 3]; if (l0 > 0.26 && l0 < 0.6 && C > 0.05 && h > 5 && h < 55) bar[o] = 1; }
  const er = new Uint8Array(W * H); for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const o = y * W + x; if (!bar[o]) continue; let all = 1; for (let dy = -2; dy <= 2 && all; dy++) for (let dx = -2; dx <= 2; dx++) if (!bar[o + dy * W + dx]) { all = 0; break; } er[o] = all; }
  const thick = new Uint8Array(W * H); for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const o = y * W + x; if (!er[o]) continue; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) thick[o + dy * W + dx] = 1; } // dilate back = the opening
  // keep only bar texels connected to the opening, grow 2 px for the soft edge of the bar
  const m = new Uint8Array(W * H); for (let o = 0; o < W * H; o++) if (thick[o] && bar[o]) m[o] = 1; for (let it = 0; it < 3; it++) { const c = m.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (cover[o] && !c[o] && bar[o] && (m[o - 1] || m[o + 1] || m[o - W] || m[o + W])) c[o] = 1; } m.set(c); }
  for (let it = 0; it < 6; it++) { const c = m.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (cover[o] && !c[o] && (m[o - 1] || m[o + 1] || m[o - W] || m[o + W])) c[o] = 1; } m.set(c); }
  const col = new Float32Array(W * H * 3), lab2 = new Uint8Array(L); for (let o = 0; o < W * H; o++) { col[o * 3] = TD[o * 3]; col[o * 3 + 1] = TD[o * 3 + 1]; col[o * 3 + 2] = TD[o * 3 + 2]; }
  const known = new Uint8Array(W * H), todo = []; for (let o = 0; o < W * H; o++) { if (m[o]) { todo.push(o); nMaroon++; } else if (cover[o]) known[o] = 1; }
  const pending = new Set(todo); for (let pass = 0; pass < 60 && pending.size; pass++) { const got = []; for (const o of pending) { let r = 0, g = 0, b = 0, n = 0; const votes = new Uint16Array(9); for (const q of [o - 1, o + 1, o - W, o + W, o - W - 1, o - W + 1, o + W - 1, o + W + 1]) if (known[q]) { r += col[q * 3]; g += col[q * 3 + 1]; b += col[q * 3 + 2]; n++; votes[L[q]]++; } if (n) { col[o * 3] = r / n; col[o * 3 + 1] = g / n; col[o * 3 + 2] = b / n; let bl = 0; for (let k = 1; k < 9; k++) if (votes[k] > votes[bl]) bl = k; lab2[o] = bl; got.push(o); } } for (const o of got) { known[o] = 1; pending.delete(o); } if (!got.length) break; }
  for (let it = 0; it < 50; it++) for (const o of todo) { let r = 0, g = 0, b = 0, n = 0; for (const q of [o - 1, o + 1, o - W, o + W]) if (cover[q] && known[q]) { r += col[q * 3]; g += col[q * 3 + 1]; b += col[q * 3 + 2]; n++; } if (n) { col[o * 3] = r / n; col[o * 3 + 1] = g / n; col[o * 3 + 2] = b / n; } }
  for (const o of todo) { for (let c = 0; c < 3; c++) TD[o * 3 + c] = Math.max(0, Math.min(255, Math.round(col[o * 3 + c]))); const q = rgbToOklab(TD[o * 3], TD[o * 3 + 1], TD[o * 3 + 2]); okl[o * 3] = q[0]; okl[o * 3 + 1] = q[1]; okl[o * 3 + 2] = q[2]; L[o] = lab2[o]; }
  console.log('maroon bar clean-up texels', nMaroon);
}
// position priors (the model is 1.0 tall, head above ~0.6, boot cuffs below ~0.3): face marks / ears cannot be on the body (a white tail tip is not the wolf's moon), boot accents cannot be high up
let nPrior = 0; for (let o = 0; o < W * H; o++) { const k = L[o]; if (!cover[o] || !k) continue; const y = POS[o * 3 + 1]; if ((k >= 4 && k <= 7 && y < 0.58) || (k === 3 && y > 0.34)) { L[o] = 0; nPrior++; } }
console.log('position prior demoted', nPrior);
// majority smoothing (3x3, one pass) to remove single-texel noise
const L2 = new Uint8Array(L); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (!cover[o]) continue; const c = new Uint8Array(9); let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = o + dy * W + dx; if (cover[q]) { c[L[q]]++; n++; } } let b = L[o]; for (let k = 0; k < 9; k++) if (c[k] > c[b]) b = k; if (c[b] >= 6) L2[o] = b; }
// gutters: nearest covered label (10 px dilation)
let cur = cover.slice(); const Lf = new Uint8Array(L2);
for (let pass = 0; pass < 12; pass++) { const nx = cur.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * W + x; if (cur[o]) continue; for (const q of [o - 1, o + 1, o - W, o + W]) { if (q >= 0 && q < W * H && cur[q]) { Lf[o] = Lf[q]; nx[o] = 1; break; } } } cur = nx; }
// ---------- stats on the 3D texture (covered texels only)
const acc = {}; for (let o = 0; o < W * H; o++) { const k = L2[o]; if (!cover[o] || !k) continue; const s = (acc[k] ??= { n: 0, L: 0, C: 0, x: 0, y: 0 }); s.n++; s.L += okl[o * 3]; s.C += Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]); s.x += okl[o * 3 + 1]; s.y += okl[o * 3 + 2]; }
const NAMES = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
const stats = {}; for (const k of Object.keys(acc)) { const s = acc[k]; stats[NAMES[k]] = { L: +(s.L / s.n).toFixed(4), C: +(s.C / s.n).toFixed(4), h: +((((Math.atan2(s.y, s.x) * 180) / Math.PI) + 360) % 360).toFixed(2), texels: s.n }; }
// ---------- soft weights: gaussian blur (sigma 1.3) of each indicator, packed
const planes = {}; for (let k = 1; k <= 8; k++) { const ind = Buffer.alloc(W * H); let any = 0; for (let o = 0; o < W * H; o++) if (Lf[o] === k) { ind[o] = 255; any++; } planes[k] = any ? await sharp(ind, { raw: { width: W, height: H, channels: 1 } }).blur(1.3).toColourspace('b-w').raw().toBuffer() : ind; }
// mask size: 512 by default (a 2x2 box average per channel; NOT sharp's resize, which premultiplies the alpha channel); A3D_MASK=1024 keeps the full atlas size
const MS = Number(process.env.A3D_MASK ?? 512), F = W / MS;
const pack = async (ids, name) => { const buf = Buffer.alloc(MS * MS * 4); for (let y = 0; y < MS; y++) for (let x = 0; x < MS; x++) for (let c = 0; c < 4; c++) { let sum = 0; for (let dy = 0; dy < F; dy++) for (let dx = 0; dx < F; dx++) sum += planes[ids[c]][(y * F + dy) * W + x * F + dx]; buf[(y * MS + x) * 4 + c] = Math.round(sum / (F * F)); } await sharp(buf, { raw: { width: MS, height: MS, channels: 4 } }).png({ compressionLevel: 9 }).toFile(`${outDir}/${animal}.${name}.png`); };
await pack([1, 2, 3, 4], 'maskA'); await pack([5, 6, 7, 8], 'maskB');
if (nStripe || nMaroon) { const jpg = await sharp(TD, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 90, mozjpeg: true }).toBuffer(); tex.setImage(new Uint8Array(jpg)).setMimeType('image/jpeg'); await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(glbPath, doc); console.log('albedo cleaned in', glbPath, jpg.length, 'bytes'); }
// ---------- debug images
{ const dbg = Buffer.alloc(W * H * 3); for (let o = 0; o < W * H; o++) { const c = cover[o] ? ID_COL[L2[o]] : [40, 40, 40]; const a = cover[o] ? 0.55 : 0; dbg[o * 3] = c[0] * (L2[o] ? 0.8 : 0.3) + TD[o * 3] * (L2[o] ? 0.2 : 0.7); dbg[o * 3 + 1] = c[1] * (L2[o] ? 0.8 : 0.3) + TD[o * 3 + 1] * (L2[o] ? 0.2 : 0.7); dbg[o * 3 + 2] = c[2] * (L2[o] ? 0.8 : 0.3) + TD[o * 3 + 2] * (L2[o] ? 0.2 : 0.7); if (!cover[o]) { dbg[o * 3] = dbg[o * 3 + 1] = dbg[o * 3 + 2] = 30; } } await sharp(dbg, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 85 }).toFile(`${outDir}/${animal}.debug-labels.jpg`); }
writeFileSync(`${outDir}/${animal}.stats.json`, JSON.stringify({ animal, atlas: [W, H], calibration: cal, calibrationCost: +best.toFixed(2), maskSize: MS, train: nT, agree: `${agree}/${tot}`, stats }, null, 1));
console.log(JSON.stringify(stats));
