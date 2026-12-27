// HUMAN 3D (PROFILE-HUMAN-3D.md): region masks in UV space for the processed human base GLB (adapted from a3d-masks.mjs, without the animal-specific clean-ups).
//   node scripts/profileart/h3d-masks.mjs <model.glb> <outdir>      env: M3D_TOOLS
// classes (internal): 0 fixed, 1 robe (2D ids 1 + 12 hood shading), 2 trim (2D 11 lining), 3 boot cuff (2D 3), 4 skin (2D 9, 13), 5 skin line (2D 10), 6 blush (2D 7), 7 mouth ink (2D 8)
// maskA = robe, trim, boot; maskB = skin, line, blush; maskC = mouth (opaque RGB PNGs, 512). Outputs human.maskA/B/C.png, human.stats.json, human.debug-labels.jpg
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';
import { rgbToOklab } from '../profile/recolour-core.mjs';
import { buildAtlas } from './a3d-atlas.mjs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const sharp = req('sharp');
const [glbPath, outDir] = process.argv.slice(2); const animal = 'human';
mkdirSync(outDir, { recursive: true });
const ID_COL = [[255, 255, 255], [60, 120, 230], [240, 220, 120], [230, 130, 40], [60, 200, 60], [140, 70, 200], [240, 140, 200], [40, 200, 200]];
const MAP2D = [0, 1, 0, 3, 0, 0, 0, 6, 7, 4, 5, 2, 1, 4]; // 2D region id (value / 16) -> class
const { W, H, cover, POS, NRM, TD, doc, tex, P, UV, IDX } = await buildAtlas(glbPath);
const nCover = cover.reduce((s, v) => s + v, 0);
const DIR = 'design/concepts/moon/human-parts';
const artR = await sharp(`${DIR}/base.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const art = { rgba: artR.data, w: artR.info.width, h: artR.info.height }; const AW = art.w, AH = art.h;
const lraw = await sharp(`${DIR}/base.region.png`).removeAlpha().raw().toBuffer(); const lab = { labels: new Uint8Array(AW * AH) };
for (let i = 0; i < AW * AH; i++) lab.labels[i] = MAP2D[Math.round(lraw[i * 3] / 16)] ?? 0;
let ax0 = 1e9, ax1 = -1, ay0 = 1e9, ay1 = -1;
for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) if (art.rgba[(y * AW + x) * 4 + 3] > 128) { ax0 = Math.min(ax0, x); ax1 = Math.max(ax1, x); ay0 = Math.min(ay0, y); ay1 = Math.max(ay1, y); }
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
// ---------- position priors: blush / mouth only on the front of the head; boot cuffs only low; robe / trim never in the head
let nPrior = 0; for (let o = 0; o < W * H; o++) { const k = L[o]; if (!cover[o] || !k) continue; const y = POS[o * 3 + 1]; if (((k === 6 || k === 7) && (y < 0.6 || NRM[o * 3 + 2] < 0.0)) || (k === 3 && y > 0.2) || ((k === 1 || k === 2) && y > 0.78)) { L[o] = 0; nPrior++; } }
console.log('position prior demoted', nPrior);
// majority smoothing (3x3, one pass)
const L2 = new Uint8Array(L); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (!cover[o]) continue; const c = new Uint8Array(9); let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = o + dy * W + dx; if (cover[q]) { c[L[q]]++; n++; } } let b = L[o]; for (let k = 0; k < 9; k++) if (c[k] > c[b]) b = k; if (c[b] >= 6) L2[o] = b; }
// gutters: nearest covered label (12 px dilation)
let cur = cover.slice(); const Lf = new Uint8Array(L2);
for (let pass = 0; pass < 12; pass++) { const nx = cur.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * W + x; if (cur[o]) continue; for (const q of [o - 1, o + 1, o - W, o + W]) { if (q >= 0 && q < W * H && cur[q]) { Lf[o] = Lf[q]; nx[o] = 1; break; } } } cur = nx; }
const NAMES = ['fixed', 'robe', 'trim', 'boot', 'skin', 'line', 'blush', 'mouth'];
const acc = {}; for (let o = 0; o < W * H; o++) { const k = L2[o]; if (!cover[o] || !k) continue; const s = (acc[k] ??= { n: 0, L: 0, C: 0, x: 0, y: 0 }); s.n++; s.L += okl[o * 3]; s.C += Math.hypot(okl[o * 3 + 1], okl[o * 3 + 2]); s.x += okl[o * 3 + 1]; s.y += okl[o * 3 + 2]; }
const stats = {}; for (const k of Object.keys(acc)) { const s = acc[k]; stats[NAMES[k]] = { L: +(s.L / s.n).toFixed(4), C: +(s.C / s.n).toFixed(4), h: +((((Math.atan2(s.y, s.x) * 180) / Math.PI) + 360) % 360).toFixed(2), texels: s.n }; }
const planes = {}; for (let k = 1; k <= 7; k++) { const ind = Buffer.alloc(W * H); let any = 0; for (let o = 0; o < W * H; o++) if (Lf[o] === k) { ind[o] = 255; any++; } planes[k] = any ? await sharp(ind, { raw: { width: W, height: H, channels: 1 } }).blur(1.3).toColourspace('b-w').raw().toBuffer() : ind; }
const MS = Number(process.env.A3D_MASK ?? 512), F = W / MS;
const pack = async (ids, name) => { const buf = Buffer.alloc(MS * MS * 3); for (let y = 0; y < MS; y++) for (let x = 0; x < MS; x++) for (let c = 0; c < 3; c++) { if (!ids[c]) continue; let sum = 0; for (let dy = 0; dy < F; dy++) for (let dx = 0; dx < F; dx++) sum += planes[ids[c]][(y * F + dy) * W + x * F + dx]; buf[(y * MS + x) * 3 + c] = Math.round(sum / (F * F)); } await sharp(buf, { raw: { width: MS, height: MS, channels: 3 } }).png({ compressionLevel: 9 }).toFile(`${outDir}/${animal}.${name}.png`); };
await pack([1, 2, 3], 'maskA'); await pack([4, 5, 6], 'maskB'); await pack([7, 0, 0], 'maskC');
{ const dbg = Buffer.alloc(W * H * 3); for (let o = 0; o < W * H; o++) { const c = cover[o] ? ID_COL[L2[o]] : [40, 40, 40]; const k = L2[o] ? 0.8 : 0.3; for (let q = 0; q < 3; q++) dbg[o * 3 + q] = cover[o] ? c[q] * k + TD[o * 3 + q] * (1 - k) : 30; } await sharp(dbg, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 85 }).toFile(`${outDir}/${animal}.debug-labels.jpg`); }
writeFileSync(`${outDir}/${animal}.stats.json`, JSON.stringify({ animal, atlas: [W, H], calibration: cal, calibrationCost: +best.toFixed(2), maskSize: MS, train: nT, agree: `${agree}/${tot}`, stats }, null, 1));
console.log(JSON.stringify(stats));
