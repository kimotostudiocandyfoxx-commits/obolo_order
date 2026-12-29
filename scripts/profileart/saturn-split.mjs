// Cut a Saturn turnaround sheet (cream background) into single-view jpgs on a white 1024x1024 canvas, ONE common scale for all views, bottoms aligned (so heights stay comparable), for Tripo.
//   node scripts/profileart/saturn-split.mjs <sheet.webp> <outPrefix> <layout> <name1,name2,...>        env: M3D_TOOLS (sharp)
//   env CUTS=x1,x2 forces the vertical cut columns (when a view's tail touches the next view and no ink-free column exists)
//   layout: row3 (3 views in a row)  |  row2  |  grid2 (2x2, reading order: top-left, top-right, bottom-left, bottom-right)
//   e.g.  node scripts/profileart/saturn-split.mjs design/concepts/moon/profile-art/saturn-saturnH1.webp scripts/profileart/saturn-refs/views/trike row3 front,side,back
// Output: <outPrefix>-<name>.jpg for every name given (a layout may have more cells than names; the extra cells are ignored).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [sheet, prefix, layout, namesArg] = process.argv.slice(2);
const names = namesArg.split(',');
const { data, info } = await sharp(sheet).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
// background colour = median of the four corner 20px patches
const med = (c) => { const v = []; for (const [x0, y0] of [[0, 0], [W - 20, 0], [0, H - 20], [W - 20, H - 20]]) for (let y = y0; y < y0 + 20; y++) for (let x = x0; x < x0 + 20; x++) v.push(data[(y * W + x) * 3 + c]); v.sort((a, b) => a - b); return v[v.length >> 1]; };
const bg = [med(0), med(1), med(2)];
const dist = (i) => Math.max(Math.abs(data[i] - bg[0]), Math.abs(data[i + 1] - bg[1]), Math.abs(data[i + 2] - bg[2]));
const ink = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) ink[y * W + x] = dist((y * W + x) * 3) > 30 ? 1 : 0;
// emptiest cut (a run of ink-free columns / rows inside [lo,hi)) nearest to the target
const cut = (axis, target, lo, hi, a0, a1) => {
  const n = axis === 'x' ? W : H, occ = new Uint8Array(n);
  for (let u = lo; u < hi; u++) for (let v = a0; v < a1; v++) if (ink[axis === 'x' ? v * W + u : u * W + v]) { occ[u] = 1; break; }
  let best = target, bd = 1e9;
  for (let u = lo + 1; u < hi - 1; u++) { if (occ[u]) continue; let a = u; while (a > lo && !occ[a - 1]) a--; let b = u; while (b < hi - 1 && !occ[b + 1]) b++; if (b - a < 6) continue; const d = Math.abs((a + b) / 2 - target) - (b - a) * 0.5; if (d < bd) { bd = d; best = Math.round((a + b) / 2); } }
  return best;
};
let cells = [];
const DBG = (...a) => console.log('cut', ...a);
if (layout === 'row3' || layout === 'row2') {
  const k = layout === 'row3' ? 3 : 2, cs = [0], forced = (process.env.CUTS || '').split(',').filter(Boolean).map(Number); for (let i = 1; i < k; i++) cs.push(forced[i - 1] ?? cut('x', (W * i) / k, Math.round((W * i) / k - W * 0.12), Math.round((W * i) / k + W * 0.12), 0, H)); cs.push(W);
  for (let i = 0; i < k; i++) cells.push([cs[i], 0, cs[i + 1], H]);
} else if (layout === 'grid2') {
  const cy = cut('y', H / 2, Math.round(H * 0.38), Math.round(H * 0.62), 0, W); DBG('cy', cy);
  for (const [y0, y1] of [[0, cy], [cy, H]]) { const cx = cut('x', W / 2, Math.round(W * 0.38), Math.round(W * 0.62), y0, y1); cells.push([0, y0, cx, y1], [cx, y0, W, y1]); }
} else throw new Error('layout?');
// soft whitening: distance from the background -> alpha
const views = [];
for (let i = 0; i < names.length; i++) {
  const [x0, y0, x1, y1] = cells[i];
  // keep only the main object(s): connected blocks of ink (8 px blocks, 1 block gap allowed), drop blobs < 15% of the biggest (a neighbour view's tip leaking into the cell)
  const B = 8, bw = Math.ceil((x1 - x0) / B), bh = Math.ceil((y1 - y0) / B), blk = new Uint8Array(bw * bh);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (ink[y * W + x]) blk[((y - y0) / B | 0) * bw + ((x - x0) / B | 0)] = 1;
  const lab = new Int32Array(bw * bh), sizes = [0]; let nl = 0;
  for (let q = 0; q < blk.length; q++) { if (!blk[q] || lab[q]) continue; nl++; sizes[nl] = 0; const st = [q]; lab[q] = nl; while (st.length) { const c = st.pop(); sizes[nl]++; const cy = (c / bw) | 0, cx = c % bw; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const ny = cy + dy, nx = cx + dx; if (ny < 0 || nx < 0 || ny >= bh || nx >= bw) continue; const n2 = ny * bw + nx; if (blk[n2] && !lab[n2]) { lab[n2] = nl; st.push(n2); } } } }
  const big = Math.max(...sizes), keep = new Set(sizes.map((z, l) => (l && z >= big * 0.15 ? l : -1)));
  const kept = (x, y) => keep.has(lab[((y - y0) / B | 0) * bw + ((x - x0) / B | 0)]);
  let bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (ink[y * W + x] && kept(x, y)) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  const w = bx1 - bx0 + 1, h = by1 - by0 + 1, out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const si = ((by0 + y) * W + bx0 + x) * 3, d = dist(si), a = kept(bx0 + x, by0 + y) || ink[(by0 + y) * W + bx0 + x] === 0 ? Math.min(1, Math.max(0, (d - 12) / 28)) : 0; for (let c = 0; c < 3; c++) out[(y * w + x) * 3 + c] = Math.round(data[si + c] * a + 255 * (1 - a)); }
  views.push({ name: names[i], w, h, out });
}
const K = Math.min(...views.map((v) => Math.min(880 / v.w, 880 / v.h)));
mkdirSync(dirname(prefix), { recursive: true });
for (const v of views) {
  const w = Math.round(v.w * K), h = Math.round(v.h * K);
  const img = await sharp(v.out, { raw: { width: v.w, height: v.h, channels: 3 } }).resize(w, h).png().toBuffer();
  await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#ffffff' } }).composite([{ input: img, left: Math.round(512 - w / 2), top: 960 - h }]).jpeg({ quality: 93 }).toFile(`${prefix}-${v.name}.jpg`);
  console.log(v.name, `${v.w}x${v.h}`, '->', `${w}x${h}`);
}
console.log('scale', K.toFixed(3), 'bg', bg.join(','));
