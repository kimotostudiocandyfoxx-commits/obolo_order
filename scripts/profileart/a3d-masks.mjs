// Region masks in UV space for a processed animal GLB (PROFILE-3D.md section 3).
//   node scripts/profileart/a3d-masks.mjs <animal> <model.glb> <outdir>      env: M3D_TOOLS
// 1. rasterise the mesh into its UV atlas (every texel knows its 3D position + normal),
// 2. calibrate an orthographic FRONT projection of the model onto the 2D base art (grid search on colour agreement of front-facing texels),
// 3. labels of the art's region map (regions/<animal>.region.png) are read for confident front texels = TRAINING set; a kd-tree kNN on
//    (blurred OKLab colour, local contrast, 3D position) labels EVERY texel (back, sides, tail), confident front texels keep the projected label,
// 4. soft weights (UV-space gaussian, gutters filled from the nearest island texel) packed in three RGB PNGs (no alpha): maskA = robe, trim, boot; maskB = ear, forehead, cheek; maskC = blush, tail,
// 5. region source stats (L, C, h) measured on the 3D texture itself (the recolour works from the region's own mean).
// Outputs: <outdir>/<animal>.maskA.png, .maskB.png, .maskC.png, .stats.json (stats + calibration + counts), .debug-labels.png, .debug-front.png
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
const { W, H, cover, POS, NRM, TD, doc, tex, P, UV, IDX } = await buildAtlas(glbPath);
const nCover = cover.reduce((s, v) => s + v, 0);
// ---------- one-sided smear repair (A3D_MIRRORSIDE=-1 | 1): Tripo smeared the painted silhouette outline across ONE side of a (bilaterally symmetric) model (fox: the animal's right side: brown hatching on the head, a dark bar down the robe,
// brown streaks on the paw) while the other side came out clean. The texels facing that side (weight = smoothstep of the outward normal 0.35..0.7, x beyond 0.04 on that side) take the colour of the nearest clean texel at the MIRRORED
// position (x -> -x) on the opposite half (clean texels: outward normal on the other side > 0.2). Done before every other step, so the masks / stats are measured on the repaired albedo.
let nMirror = 0;
if (process.env.A3D_MIRRORSIDE) {
  const sg = Math.sign(+process.env.A3D_MIRRORSIDE), CELL = 0.012, grid = new Map(), key = (i, j, k) => `${i},${j},${k}`;
  for (let o = 0; o < W * H; o++) { if (!cover[o] || Math.sign(POS[o * 3]) !== -sg || NRM[o * 3] * -sg < 0.2 || !cover[o - 1] || !cover[o + 1] || !cover[o - W] || !cover[o + W]) continue; /* chart-border texels carry the bled outline (hairline cracks): never a source */ const k = key(Math.floor(POS[o * 3] / CELL), Math.floor(POS[o * 3 + 1] / CELL), Math.floor(POS[o * 3 + 2] / CELL)); (grid.get(k) ?? grid.set(k, []).get(k)).push(o); }
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const out = new Float32Array(W * H * 3), wgt = new Float32Array(W * H);
  for (let o = 0; o < W * H; o++) {
    if (!cover[o] || Math.sign(POS[o * 3]) !== sg || Math.abs(POS[o * 3]) < 0.04) continue; const w = sm(0.35, 0.7, NRM[o * 3] * sg); if (w <= 0) continue;
    const mx = -POS[o * 3], my = POS[o * 3 + 1], mz = POS[o * 3 + 2], ci = Math.floor(mx / CELL), cj = Math.floor(my / CELL), ck = Math.floor(mz / CELL); let best = -1, bd = 1e9;
    for (let r = 1; r <= 3 && best < 0; r++) { for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) for (let dk = -r; dk <= r; dk++) { const c = grid.get(key(ci + di, cj + dj, ck + dk)); if (!c) continue; for (const q of c) { const d = (POS[q * 3] - mx) ** 2 + (POS[q * 3 + 1] - my) ** 2 + (POS[q * 3 + 2] - mz) ** 2; if (d < bd) { bd = d; best = q; } } } }
    if (best < 0 || bd > (3 * CELL) ** 2) continue; out[o * 3] = TD[best * 3]; out[o * 3 + 1] = TD[best * 3 + 1]; out[o * 3 + 2] = TD[best * 3 + 2]; wgt[o] = w;
  }
  for (let o = 0; o < W * H; o++) if (wgt[o] > 0) { for (let c = 0; c < 3; c++) TD[o * 3 + c] = Math.round(TD[o * 3 + c] * (1 - wgt[o]) + out[o * 3 + c] * wgt[o]); nMirror++; }
  console.log('one-sided smear repair: mirrored texels', nMirror);
}
// head-top hatch (A3D_HEADTOP=1): the bled outline also hatches the TOP of the head (seen from the temple's overhead camera); warm brownish texels on up-facing head texels (y > 0.6, normal y > 0.3, not the ear rims) are fur: set to the fur colour
let nTop = 0;
if (process.env.A3D_HEADTOP === '1') {
  const ls = []; for (let o = 0; o < W * H; o += 3) if (cover[o] && POS[o * 3 + 1] > 0.62 && NRM[o * 3 + 1] > 0.3 && TD[o * 3] > 235 && TD[o * 3 + 2] > 215) ls.push(o); let fr = 0, fg = 0, fb = 0; for (const o of ls) { fr += TD[o * 3]; fg += TD[o * 3 + 1]; fb += TD[o * 3 + 2]; } fr /= ls.length; fg /= ls.length; fb /= ls.length;
  const mk = new Uint8Array(W * H);
  for (let o = 0; o < W * H; o++) { if (!cover[o] || POS[o * 3 + 1] < 0.6 || NRM[o * 3 + 1] < 0.3 || (Math.abs(POS[o * 3]) > 0.1 && POS[o * 3 + 1] > 0.8)) continue; const r = TD[o * 3], g = TD[o * 3 + 1], b = TD[o * 3 + 2]; if (r >= g && g >= b && r - b > 22 && r < 232) mk[o] = 1; }
  for (let it = 0; it < 2; it++) { const c = mk.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (cover[o] && !c[o] && POS[o * 3 + 1] > 0.6 && NRM[o * 3 + 1] > 0.3 && (mk[o - 1] || mk[o + 1] || mk[o - W] || mk[o + W]) && TD[o * 3 + 2] < 232) c[o] = 1; } mk.set(c); }
  for (let o = 0; o < W * H; o++) if (mk[o]) { TD[o * 3] = Math.round(fr); TD[o * 3 + 1] = Math.round(fg); TD[o * 3 + 2] = Math.round(fb); nTop++; }
  console.log('head-top hatch texels set to fur', nTop, 'fur', Math.round(fr), Math.round(fg), Math.round(fb), 'from', ls.length);
}
// fox cheek swirls (A3D_CHEEKFIX="cx,cy[,scale[,rot]]", a3d-cheekfix.mjs, PROFILE-3D.md section 7j): Tripo baked each painted swirl twice (sharp + offset ghost); erase both, paint one clean swirl per cheek from the painting
let nCheek = 0;
if (process.env.A3D_CHEEKFIX) { const { cheekFix } = await import('./a3d-cheekfix.mjs'); nCheek = await cheekFix({ W, H, cover, POS, NRM, TD }, process.env.A3D_CHEEKFIX, `${ROOT}/scripts/profileart/a3d-refs/${animal}-front.jpg`); }
// fox mouth (A3D_MOUTHFIX="auto" | "cy,scale", a3d-mouthfix.mjs, PROFILE-3D.md section 7l): erase the ghost arcs / centre blob around the omega mouth and paint ONE crisp symmetric omega from the painting; before the masks / stats are measured
let nMouth = 0;
if (process.env.A3D_MOUTHFIX) { const { mouthFix } = await import('./a3d-mouthfix.mjs'); nMouth = await mouthFix({ W, H, cover, POS, NRM, TD }, process.env.A3D_MOUTHFIX, `${ROOT}/scripts/profileart/a3d-refs/${animal}-front.jpg`); }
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
// island rule (A3D_ISLAND=1, per animal): the atlas islands are charts of one garment or one body part. An island that is mostly robe keeps no stray FIXED texels of fur hue (a blue wolf's robe
// sides and hood lining, which the colour kNN cannot tell from the fur): pale / white / very dark neutral texels (trim, boots, inner clothes) are left alone.
let nIsl = 0;
if (process.env.A3D_ISLAND === '1') {
  const FR = +(process.env.A3D_ISLFRAC ?? 0.45), comp = new Int32Array(W * H).fill(-1); const cnt = []; let nc = 0;
  for (let o0 = 0; o0 < W * H; o0++) { if (!cover[o0] || comp[o0] >= 0) continue; const st = [o0]; comp[o0] = nc; const c = new Uint32Array(10); while (st.length) { const o = st.pop(); c[L[o]]++; c[9]++; const x = o % W; for (const q of [o - 1, o + 1, o - W, o + W, o - W - 1, o - W + 1, o + W - 1, o + W + 1]) { if (q < 0 || q >= W * H || !cover[q] || comp[q] >= 0) continue; const qx = q % W; if (Math.abs(qx - x) > 1) continue; comp[q] = nc; st.push(q); } } cnt.push(c); nc++; }
  const isl = []; for (let o = 0; o < W * H; o++) if (cover[o] && L[o] === 0) { const c = cnt[comp[o]]; if (c[9] < 400 || c[1] / c[9] < FR) continue; const q = [okl[o * 3], okl[o * 3 + 1], okl[o * 3 + 2]], C = Math.hypot(q[1], q[2]); if (q[0] > +(process.env.A3D_ISLWHITE ?? 0.86) || (q[0] < 0.34 && C < 0.04)) continue; isl.push(o); }
  // A3D_ISLDENS=<f>: besides the island rule, any FIXED texel (not white-ish above A3D_ISLWHITE) in a neighbourhood that is >= f robe within 11 px is robe, whatever its island
  if (process.env.A3D_ISLDENS) { const ind = new Float32Array(W * H), cvf = Float32Array.from(cover); for (let o = 0; o < W * H; o++) if (cover[o] && L[o] === 1) ind[o] = 1; const bx = (src, r) => { const t = new Float32Array(W * H), o2 = new Float32Array(W * H); for (let y = 0; y < H; y++) { let acc = 0; for (let x = -r; x <= r; x++) acc += x >= 0 && x < W ? src[y * W + x] : 0; for (let x = 0; x < W; x++) { t[y * W + x] = acc; acc += (x + r + 1 < W ? src[y * W + x + r + 1] : 0) - (x - r >= 0 ? src[y * W + x - r] : 0); } } for (let x = 0; x < W; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += y >= 0 && y < H ? t[y * W + x] : 0; for (let y = 0; y < H; y++) { o2[y * W + x] = acc; acc += (y + r + 1 < H ? t[(y + r + 1) * W + x] : 0) - (y - r >= 0 ? t[(y - r) * W + x] : 0); } } return o2; };
    const dn = bx(ind, 11), cd = bx(cvf, 11), f = +process.env.A3D_ISLDENS, wl = +(process.env.A3D_ISLWHITE ?? 0.86), seen = new Set(isl); for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] !== 0 || seen.has(o) || POS[o * 3 + 1] > 0.62 || POS[o * 3 + 1] < 0.18) continue; if (dn[o] / Math.max(1, cd[o]) < f) continue; if (okl[o * 3] > wl || (okl[o * 3] < 0.34 && Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]) < 0.04)) continue; isl.push(o); } }
  for (const o of isl) { L[o] = 1; nIsl++; }
  console.log('island rule relabelled', nIsl, 'of', nc, 'islands');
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
    for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] > 1) continue; if (dens[o] / Math.max(1, cd[o]) < 0.5) continue; if (L[o] === 1 && okl[o * 3] > rL - +(process.env.A3D_STRIPEL ?? 0.28)) continue; /* robe-labelled texels count only when very dark (the outline protection would leave them dark) */ const a = okl[o * 3 + 1], b = okl[o * 3 + 2], h = (Math.atan2(b, a) * 180) / Math.PI; const dh = Math.abs(((h - rh + 540) % 360) - 180); if (okl[o * 3] < rL - +(process.env.A3D_STRIPED ?? 0.12) && (dh > 35 || okl[o * 3] < rL - 0.2)) stripe[o] = 1; }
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
  const bar = new Uint8Array(W * H); for (let o = 0; o < W * H; o++) { if (!cover[o]) continue; const a = okl[o * 3 + 1], b = okl[o * 3 + 2], C = Math.hypot(a, b), h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360, l0 = okl[o * 3]; if (l0 > +(process.env.A3D_MAROONL0 ?? 0.26) && l0 < +(process.env.A3D_MAROONL ?? 0.6) && C > +(process.env.A3D_MAROONC ?? 0.05) && h > 5 && h < +(process.env.A3D_MAROONH ?? 55)) bar[o] = 1; }
  // chart-border fringe (A3D_FRINGE=<px>): Tripo bleeds the painted outline into the outer few texels of every chart as a thin pink-brown fringe that shows as a smear along robe edges and head sides in
  // side views. Dark warm texels within <px> of a chart border (darker than the local median, so fur markings inside stay) are marked as well (no thickness test: the fringe is thin).
  const FR = +(process.env.A3D_FRINGE ?? 0); const fringe = new Uint8Array(W * H);
  if (FR > 0) { const dist = new Uint16Array(W * H).fill(9999); const qd = []; for (let o = 0; o < W * H; o++) if (cover[o]) { const x = o % W, y = (o / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === H - 1 || !cover[o - 1] || !cover[o + 1] || !cover[o - W] || !cover[o + W]) { dist[o] = 0; qd.push(o); } }
    for (let i = 0; i < qd.length; i++) { const o = qd[i]; if (dist[o] >= FR) continue; for (const q of [o - 1, o + 1, o - W, o + W]) if (q >= 0 && q < W * H && cover[q] && dist[q] === 9999) { dist[q] = dist[o] + 1; qd.push(q); } }
    const mx = +(process.env.A3D_FRINGEL ?? 0.72); for (let o = 0; o < W * H; o++) { if (!cover[o] || dist[o] >= FR) continue; const a = okl[o * 3 + 1], b = okl[o * 3 + 2], C = Math.hypot(a, b), h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360, l0 = okl[o * 3]; if (l0 > 0.22 && l0 < mx && C > 0.035 && (h < 62 || h > 335) && l0 < mL[o] + 0.01) fringe[o] = 1; } }
  const er = new Uint8Array(W * H); const OR = +(process.env.A3D_MAROONR ?? 2); for (let y = OR; y < H - OR; y++) for (let x = OR; x < W - OR; x++) { const o = y * W + x; if (!bar[o]) continue; let all = 1; for (let dy = -OR; dy <= OR && all; dy++) for (let dx = -OR; dx <= OR; dx++) if (!bar[o + dy * W + dx]) { all = 0; break; } er[o] = all; }
  const thick = new Uint8Array(W * H); for (let y = OR; y < H - OR; y++) for (let x = OR; x < W - OR; x++) { const o = y * W + x; if (!er[o]) continue; for (let dy = -OR; dy <= OR; dy++) for (let dx = -OR; dx <= OR; dx++) thick[o + dy * W + dx] = 1; } // dilate back = the opening
  // keep only bar texels connected to the opening, grow 2 px for the soft edge of the bar
  const m = new Uint8Array(W * H); for (let o = 0; o < W * H; o++) if (thick[o] && bar[o]) m[o] = 1; for (let it = 0; it < 3; it++) { const c = m.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (cover[o] && !c[o] && bar[o] && (m[o - 1] || m[o + 1] || m[o - W] || m[o + W])) c[o] = 1; } m.set(c); }
  for (let it = 0; it < 6; it++) { const c = m.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (cover[o] && !c[o] && (m[o - 1] || m[o + 1] || m[o - W] || m[o + W])) c[o] = 1; } m.set(c); }
  for (let o = 0; o < W * H; o++) if (fringe[o]) m[o] = 1;
  // back-of-head blush smears (A3D_BACKPINK=1): Tripo smears the cheek blush onto the lower back / sides of the head; pink, light texels on back-facing head texels (not the ear) are fur
  if (process.env.A3D_BACKPINK === '1') for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] === 4 || POS[o * 3 + 1] < 0.55 || NRM[o * 3 + 2] > -0.1) continue; const a = okl[o * 3 + 1], b = okl[o * 3 + 2], C = Math.hypot(a, b), h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360; if (C > 0.03 && okl[o * 3] > 0.6 && (h > 335 || h < 20)) m[o] = 1; }
  const col = new Float32Array(W * H * 3), lab2 = new Uint8Array(L); for (let o = 0; o < W * H; o++) { col[o * 3] = TD[o * 3]; col[o * 3 + 1] = TD[o * 3 + 1]; col[o * 3 + 2] = TD[o * 3 + 2]; }
  // texels next to the bar that are still rosy (the bar's own soft edge) must not seed the fill: they are filled too (A3D_MAROONHALO px)
  const HALO = +(process.env.A3D_MAROONHALO ?? 0); if (HALO > 0) { let cur = m.slice(); for (let it = 0; it < HALO; it++) { const nx = cur.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (!cover[o] || nx[o]) continue; if (cur[o - 1] || cur[o + 1] || cur[o - W] || cur[o + W]) { const a = okl[o * 3 + 1], b = okl[o * 3 + 2], C = Math.hypot(a, b), h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360; if (okl[o * 3] < 0.86 && C > 0.03 && (h < 55 || h > 335)) nx[o] = 1; } } cur = nx; } for (let o = 0; o < W * H; o++) if (cur[o]) m[o] = 1; }
  const known = new Uint8Array(W * H), todo = []; for (let o = 0; o < W * H; o++) { if (m[o]) { todo.push(o); nMaroon++; } else if (cover[o]) known[o] = 1; }
  const pending = new Set(todo); for (let pass = 0; pass < 60 && pending.size; pass++) { const got = []; for (const o of pending) { let r = 0, g = 0, b = 0, n = 0; const votes = new Uint16Array(9); for (const q of [o - 1, o + 1, o - W, o + W, o - W - 1, o - W + 1, o + W - 1, o + W + 1]) if (known[q]) { r += col[q * 3]; g += col[q * 3 + 1]; b += col[q * 3 + 2]; n++; votes[L[q]]++; } if (n) { col[o * 3] = r / n; col[o * 3 + 1] = g / n; col[o * 3 + 2] = b / n; let bl = 0; for (let k = 1; k < 9; k++) if (votes[k] > votes[bl]) bl = k; lab2[o] = bl; got.push(o); } } for (const o of got) { known[o] = 1; pending.delete(o); } if (!got.length) break; }
  // body smear in the robe's neighbourhood is robe (A3D_MAROONBODY=<y>): below that height a marked texel with robe texels within 8 px takes the robe label and is filled as robe
  if (process.env.A3D_MAROONBODY) { const by = +process.env.A3D_MAROONBODY; for (const o of todo) { if (POS[o * 3 + 1] > by || lab2[o] === 1) continue; const x = o % W, y = (o / W) | 0; let n = 0; for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (cover[q] && !m[q] && L[q] === 1) n++; } if (n >= 14) lab2[o] = 1; } }
  // window fill (A3D_MAROONWIN=<radius>): the smear is darker than the cloth / fur around it, so every marked texel takes the mean of the LIGHTER half of the clean same-label texels within the radius
  // (a diffusion fill would bleed the rosy edge of the bar inward); the 50 relaxation passes below then blend it with the surround.
  const WIN = +(process.env.A3D_MAROONWIN ?? 0); if (WIN > 0) for (const o of todo) { const x = o % W, y = (o / W) | 0, l = lab2[o], vals = []; for (let dy = -WIN; dy <= WIN; dy++) for (let dx = -WIN; dx <= WIN; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (!cover[q] || m[q] || L[q] !== l) continue; vals.push(q); }
    if (vals.length >= 8) { vals.sort((a, b) => okl[b * 3] - okl[a * 3]); const k = Math.max(4, vals.length >> 1); let r = 0, g = 0, b = 0; for (let i2 = 0; i2 < k; i2++) { r += TD[vals[i2] * 3]; g += TD[vals[i2] * 3 + 1]; b += TD[vals[i2] * 3 + 2]; } col[o * 3] = r / k; col[o * 3 + 1] = g / k; col[o * 3 + 2] = b / k; } }
  // fur reference (A3D_MAROONFUR=1): a smear chart is rosy through and through, so the lightest 30 % of the animal's own FIXED, low-chroma texels (its clean fur) give the target for marked fixed texels
  if (process.env.A3D_MAROONFUR === '1') { const ls = []; for (let o = 0; o < W * H; o += 3) if (cover[o] && L[o] === 0 && !m[o] && Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]) < 0.06 && okl[o * 3] > 0.8) ls.push(o); ls.sort((a, b) => okl[b * 3] - okl[a * 3]); const k = Math.max(1, Math.floor(ls.length * 0.3)); let r = 0, g = 0, b = 0; for (let i2 = 0; i2 < k; i2++) { r += TD[ls[i2] * 3]; g += TD[ls[i2] * 3 + 1]; b += TD[ls[i2] * 3 + 2]; } r /= k; g /= k; b /= k; console.log('fur ref', Math.round(r), Math.round(g), Math.round(b), 'from', ls.length); for (const o of todo) if (lab2[o] === 0) { col[o * 3] = r * 0.0 + r; col[o * 3 + 1] = g; col[o * 3 + 2] = b; } }
  for (let it = 0; it < 50; it++) for (const o of todo) { let r = 0, g = 0, b = 0, n = 0; for (const q of [o - 1, o + 1, o - W, o + W]) if (cover[q] && known[q]) { r += col[q * 3]; g += col[q * 3 + 1]; b += col[q * 3 + 2]; n++; } if (n) { col[o * 3] = r / n; col[o * 3 + 1] = g / n; col[o * 3 + 2] = b / n; } }
  for (const o of todo) { for (let c = 0; c < 3; c++) TD[o * 3 + c] = Math.max(0, Math.min(255, Math.round(col[o * 3 + c]))); const q = rgbToOklab(TD[o * 3], TD[o * 3 + 1], TD[o * 3 + 2]); okl[o * 3] = q[0]; okl[o * 3 + 1] = q[1]; okl[o * 3 + 2] = q[2]; L[o] = lab2[o]; }
  console.log('maroon bar clean-up texels', nMaroon);
}
// position priors (the model is 1.0 tall, head above ~0.6, boot cuffs below ~0.3): face marks / ears cannot be on the body (a white tail tip is not the wolf's moon), boot accents cannot be high up
let nPrior = 0; for (let o = 0; o < W * H; o++) { const k = L[o]; if (!cover[o] || !k) continue; const y = POS[o * 3 + 1]; if ((k >= 4 && k <= 7 && y < 0.58) || (k === 3 && y > +(process.env.A3D_BOOTY ?? 0.34)) || (k === 8 && y > 0.6) || (k === 4 && process.env.A3D_EARX && Math.abs(POS[o * 3]) < +process.env.A3D_EARX) || (k >= 1 && k <= 3 && y > +(process.env.A3D_HEADY ?? 0.72))) { L[o] = 0; nPrior++; } }
// tail prior (A3D_TAILZ=<z>, e.g. -0.1): an atlas island whose mean position lies behind the robe's back surface and below the waist is tail fur; robe / trim / boot labels found there are the kNN mistaking
// tail fur for cloth (island-wise: a hem piece next to the tail keeps its label)
let nTail = 0; if (process.env.A3D_TAILZ) { const tz = +process.env.A3D_TAILZ, comp = new Int32Array(W * H).fill(-1), sum = []; let nc = 0;
  for (let o0 = 0; o0 < W * H; o0++) { if (!cover[o0] || comp[o0] >= 0) continue; const st = [o0]; comp[o0] = nc; const c = [0, 0, 0, 0]; while (st.length) { const o = st.pop(); c[0] += POS[o * 3 + 2]; c[1] += POS[o * 3 + 1]; c[2] += POS[o * 3]; c[3]++; const x = o % W; for (const q of [o - 1, o + 1, o - W, o + W, o - W - 1, o - W + 1, o + W - 1, o + W + 1]) { if (q < 0 || q >= W * H || !cover[q] || comp[q] >= 0) continue; if (Math.abs((q % W) - x) > 1) continue; comp[q] = nc; st.push(q); } } sum.push(c); nc++; }
  if (process.env.A3D_DBGISL) { const hist = sum.map(() => new Uint32Array(9)); for (let o = 0; o < W * H; o++) if (cover[o]) hist[comp[o]][L[o]]++; sum.forEach((c, i) => { const n = c[3], mz = c[0] / n, my = c[1] / n, mx = c[2] / n; if (n > 300 && mz < -0.06 && my < 0.55) console.log('isl', i, 'n', n, 'mean xyz', mx.toFixed(3), my.toFixed(3), mz.toFixed(3), 'labels', Array.from(hist[i]).join(',')); }); }
  // A3D_TAILFIX=<f>: only islands that are already >= f FIXED (a ball tail is fur; the hem island next to it is robe)
  const fixedFrac = sum.map(() => [0, 0]); for (let o = 0; o < W * H; o++) if (cover[o]) { fixedFrac[comp[o]][1]++; if (L[o] === 0) fixedFrac[comp[o]][0]++; }
  for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] < 1 || L[o] > 7) continue; const c = sum[comp[o]], ff = fixedFrac[comp[o]]; if (c[0] / c[3] < tz && c[1] / c[3] < 0.52 && ff[0] / ff[1] >= +(process.env.A3D_TAILFIX ?? 0)) { L[o] = 0; nTail++; } }
  // A3D_TAILBLUE=<minChroma>: the coloured tail tip (fox: blue tip on a white tail). Texels of the tail islands (same island test) that are NOT fixed-white but coloured get the TAIL id (8), so member colours tint the tip and the regions never reach the robe.
  if (process.env.A3D_TAILBLUE) { const cmin = +process.env.A3D_TAILBLUE; let nb = 0; for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] > 7) continue; const c = sum[comp[o]]; if (!(c[0] / c[3] < tz && c[1] / c[3] < 0.52)) continue; if (Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]) > cmin) { L[o] = 8; nb++; } } console.log('tail blue texels', nb); } }
// tail ball (A3D_TAILAUTO=<z>): a ball tail on the robe's back (rabbit, sheep, hamster). Robe / trim / boot labels on PALE, low-chroma texels (the ball's wool / fur, not cloth) behind <z> inside |x| < 0.1 and 0.12 < y < 0.5 get the fixed label.
if (process.env.A3D_TAILAUTO) { let rL = 0, rC = 0, rn = 0; for (let o = 0; o < W * H; o += 3) if (cover[o] && L[o] === 1) { rL += okl[o * 3]; rC += Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]); rn++; } rL /= rn; rC /= rn; const tz = +process.env.A3D_TAILAUTO; let n = 0;
  for (let o = 0; o < W * H; o++) if (cover[o] && L[o] >= 1 && L[o] <= 7 && Math.abs(POS[o * 3]) < +(process.env.A3D_TAILX ?? 0.1) && POS[o * 3 + 2] < tz && POS[o * 3 + 1] < 0.5 && POS[o * 3 + 1] > 0.12 && okl[o * 3] > rL + 0.02 && Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]) < +(process.env.A3D_TAILC ?? 0.65) * rC) { L[o] = 0; n++; } else if (process.env.A3D_TAILANY && cover[o] && L[o] >= 1 && L[o] <= 7 && Math.abs(POS[o * 3]) < +(process.env.A3D_TAILX ?? 0.1) && POS[o * 3 + 2] < +process.env.A3D_TAILANY && POS[o * 3 + 1] < 0.5 && POS[o * 3 + 1] > +(process.env.A3D_TAILANYY ?? 0.25)) { L[o] = 0; n++; } console.log('tail ball demoted', n, 'robe L', rL.toFixed(2), 'C', rC.toFixed(3)); }
// ball tail as a sphere (A3D_BALL=<radius>): the rearmost texels near the middle (|x| < 0.12, 0.15 < y < 0.5) give the ball's centre (z of the rear tip + radius, y of the tip); robe / trim / boot labels on the rear part of the sphere
// (radius x 1.3, z below the centre + 0.3 radius) are ball fur and become fixed. Island-free, so the hem under the ball keeps its label.
if (process.env.A3D_BALL) { const R = +process.env.A3D_BALL; let zmin = 9; for (let o = 0; o < W * H; o++) if (cover[o] && Math.abs(POS[o * 3]) < 0.12 && POS[o * 3 + 1] > 0.15 && POS[o * 3 + 1] < 0.5) zmin = Math.min(zmin, POS[o * 3 + 2]);
  let sx = 0, sy = 0, n0 = 0, xlo = 9, xhi = -9; for (let o = 0; o < W * H; o++) if (cover[o] && Math.abs(POS[o * 3]) < 0.12 && POS[o * 3 + 1] > 0.15 && POS[o * 3 + 1] < 0.5 && POS[o * 3 + 2] < zmin + 0.02) { sx += POS[o * 3]; sy += POS[o * 3 + 1]; n0++; xlo = Math.min(xlo, POS[o * 3]); xhi = Math.max(xhi, POS[o * 3]); }
  const cx = sx / n0, cy = sy / n0, cz = zmin + R; let n = 0; for (let o = 0; o < W * H; o++) { if (!cover[o] || L[o] < 1 || L[o] > 7) continue; const dx = POS[o * 3] - cx, dy = POS[o * 3 + 1] - cy, dz = POS[o * 3 + 2] - cz; if (dx * dx + dy * dy + dz * dz < (+(process.env.A3D_BALLK ?? 1.1) * R) ** 2 && POS[o * 3 + 2] < cz + 0.2 * R) { L[o] = 0; n++; } }
  console.log('ball tail: zmin', zmin.toFixed(3), 'centre', cx.toFixed(3), cy.toFixed(3), cz.toFixed(3), 'tip x', xlo.toFixed(3), xhi.toFixed(3), 'demoted', n); }
// face marks (forehead, cheek, blush) live on the front of the head: texels facing backwards (normal z below -0.25) cannot be them (pink patches at the back of a hamster's head, blue spots on a deer's back)
let nBack = 0; if (process.env.A3D_FACEBACK !== '0') for (let o = 0; o < W * H; o++) { const k = L[o]; if (cover[o] && k >= 5 && k <= 7 && NRM[o * 3 + 2] < -0.25) { L[o] = 0; nBack++; } }
console.log('position prior demoted', nPrior, 'tail prior', nTail, 'face-back', nBack);
if (process.env.A3D_DBGSIDE) { const S = 600, im = Buffer.alloc(S * S * 3, 30); for (let o = 0; o < W * H; o++) { if (!cover[o] || NRM[o * 3] < 0.3 && NRM[o * 3] > -0.3) continue; const zx = Math.round(S / 2 + POS[o * 3 + 2] * S), yy = Math.round(S - 5 - POS[o * 3 + 1] * (S - 10)); if (zx < 0 || zx >= S) continue; const c = ID_COL[L[o]]; const i = (yy * S + zx) * 3; im[i] = c[0]; im[i + 1] = c[1]; im[i + 2] = c[2]; } await sharp(im, { raw: { width: S, height: S, channels: 3 } }).png().toFile(`${outDir}/${animal}.dbgside.png`); }
if (process.env.A3D_DBGHEAD) { const h = new Uint32Array(9), w = new Uint32Array(9); for (let o = 0; o < W * H; o++) if (cover[o] && POS[o * 3 + 1] > 0.7 && NRM[o * 3 + 2] < -0.5) { h[L[o]]++; if (okl[o * 3] > 0.85) w[L[o]]++; } console.log('head-back labels', Array.from(h).join(','), 'white', Array.from(w).join(',')); }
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
// three RGB-ONLY (opaque) PNGs, no alpha channel: iOS Safari decodes PNGs with alpha premultiplied, and weights stored next to an alpha of 0 would come out as zeros on upload.
// maskA = robe, trim, boot; maskB = ear, forehead, cheek; maskC = blush, tail, (unused)
const pack = async (ids, name) => { const buf = Buffer.alloc(MS * MS * 3); for (let y = 0; y < MS; y++) for (let x = 0; x < MS; x++) for (let c = 0; c < 3; c++) { if (!ids[c]) continue; let sum = 0; for (let dy = 0; dy < F; dy++) for (let dx = 0; dx < F; dx++) sum += planes[ids[c]][(y * F + dy) * W + x * F + dx]; buf[(y * MS + x) * 3 + c] = Math.round(sum / (F * F)); } await sharp(buf, { raw: { width: MS, height: MS, channels: 3 } }).png({ compressionLevel: 9 }).toFile(`${outDir}/${animal}.${name}.png`); };
await pack([1, 2, 3], 'maskA'); await pack([4, 5, 6], 'maskB'); await pack([7, 8, 0], 'maskC');
// geometry cut (A3D_CUTBOX=x0,x1,y0,y1,z0,z1): triangles whose centre lies in the box AND whose texels are mostly FIXED-labelled fur (not robe / trim) are removed: the second tiny hip tuft of the hamster
let nCut = 0; if (process.env.A3D_CUTBOX) { const bx = process.env.A3D_CUTBOX.split(',').map(Number); const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0]; const keep = [];
  for (let t = 0; t < IDX.length; t += 3) { let cx = 0, cy = 0, cz = 0, u = 0, v = 0; for (let k = 0; k < 3; k++) { const i = IDX[t + k]; cx += P[i * 3] / 3; cy += P[i * 3 + 1] / 3; cz += P[i * 3 + 2] / 3; u += UV[i * 2] / 3; v += UV[i * 2 + 1] / 3; }
    const inBox = cx > bx[0] && cx < bx[1] && cy > bx[2] && cy < bx[3] && cz > bx[4] && cz < bx[5]; const o = Math.min(H - 1, Math.max(0, Math.floor(v * H))) * W + Math.min(W - 1, Math.max(0, Math.floor(u * W)));
    if (inBox && L2[o] === 0) { nCut++; continue; } keep.push(IDX[t], IDX[t + 1], IDX[t + 2]); }
  prim.getIndices().setArray(new Uint16Array(keep)); console.log('geometry cut triangles', nCut); }
if (nMirror || nTop || nCheek || nMouth || nStripe || nMaroon || nCut) { const jpg = await sharp(TD, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 90, mozjpeg: true }).toBuffer(); tex.setImage(new Uint8Array(jpg)).setMimeType('image/jpeg'); await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(glbPath, doc); console.log('albedo cleaned in', glbPath, jpg.length, 'bytes'); }
// ---------- debug images
{ const dbg = Buffer.alloc(W * H * 3); for (let o = 0; o < W * H; o++) { const c = cover[o] ? ID_COL[L2[o]] : [40, 40, 40]; const a = cover[o] ? 0.55 : 0; dbg[o * 3] = c[0] * (L2[o] ? 0.8 : 0.3) + TD[o * 3] * (L2[o] ? 0.2 : 0.7); dbg[o * 3 + 1] = c[1] * (L2[o] ? 0.8 : 0.3) + TD[o * 3 + 1] * (L2[o] ? 0.2 : 0.7); dbg[o * 3 + 2] = c[2] * (L2[o] ? 0.8 : 0.3) + TD[o * 3 + 2] * (L2[o] ? 0.2 : 0.7); if (!cover[o]) { dbg[o * 3] = dbg[o * 3 + 1] = dbg[o * 3 + 2] = 30; } } await sharp(dbg, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 85 }).toFile(`${outDir}/${animal}.debug-labels.jpg`); }
writeFileSync(`${outDir}/${animal}.stats.json`, JSON.stringify({ animal, atlas: [W, H], calibration: cal, calibrationCost: +best.toFixed(2), maskSize: MS, train: nT, agree: `${agree}/${tot}`, stats }, null, 1));
console.log(JSON.stringify(stats));
