// Free (¥0) post-processing for neptD2 (ten dressing objects on a flat cream background, 5 x 2 cells): key the flat background to transparent (soft edge), trim each cell, and write ONE RGBA atlas
// (5 x 2 cells of 384 px, each object centred with its bottom on the cell's bottom third line) = public/neptune/dress.webp, used by the instanced crossed-card dressing (components/neptune/world.ts).
//   node scripts/profileart/neptune-cutout.mjs <sheet.webp> <out.webp> [cols=5] [rows=2] [cell=384]        env: M3D_TOOLS (sharp)
import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [inF, outF, C = '5', R = '2', CELL = '384'] = process.argv.slice(2); const cols = +C, rows = +R, cell = +CELL;
const { data, info } = await sharp(inF).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height;
// background colour = the median of the four corner 20 px patches
const px = (x, y) => [data[(y * W + x) * 3], data[(y * W + x) * 3 + 1], data[(y * W + x) * 3 + 2]]; const pts = []; for (const [cx, cy] of [[4, 4], [W - 5, 4], [4, H - 5], [W - 5, H - 5]]) pts.push(px(cx, cy));
const bg = [0, 1, 2].map((k) => pts.map((p) => p[k]).sort((a, b) => a - b)[1]);
const cw = W / cols, ch = H / rows; const atlas = Buffer.alloc(cols * cell * rows * cell * 4);
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const x0 = Math.round(c * cw), y0 = Math.round(r * ch), w = Math.round(cw), h = Math.round(ch); const rgba = Buffer.alloc(w * h * 4); let minx = w, miny = h, maxx = 0, maxy = 0;
  // flood the background from the cell border (pixels close to the flat cream); light object colours inside the drawing stay (they are not connected to the border through cream)
  const dist = (x, y) => { const i = ((y0 + y) * W + x0 + x) * 3; return Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]); };
  const out = new Uint8Array(w * h); const stack = []; const TOL = 24;
  for (let x = 0; x < w; x++) { stack.push([x, 0], [x, h - 1]); } for (let y = 0; y < h; y++) { stack.push([0, y], [w - 1, y]); }
  while (stack.length) { const [x, y] = stack.pop(); if (x < 0 || y < 0 || x >= w || y >= h || out[y * w + x]) continue; if (dist(x, y) > TOL) continue; out[y * w + x] = 1; stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y0 + y) * W + x0 + x) * 3, o = (y * w + x) * 4; let a = out[y * w + x] ? 0 : 255;
    if (a) { let near = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && out[yy * w + xx]) near++; } if (near && dist(x, y) < 70) a = near > 2 ? 70 : 150; }
    rgba[o] = data[i]; rgba[o + 1] = data[i + 1]; rgba[o + 2] = data[i + 2]; rgba[o + 3] = a; if (a > 100) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
  }
  // keep only the big connected pieces of the object (drops slivers of the neighbouring cell that spill over the border)
  { const lab = new Int32Array(w * h); const sizes = []; let n = 0; for (let y0_ = 0; y0_ < h; y0_++) for (let x0_ = 0; x0_ < w; x0_++) { if (lab[y0_ * w + x0_] || rgba[(y0_ * w + x0_) * 4 + 3] <= 100) continue; n++; let cnt = 0; const st = [[x0_, y0_]]; while (st.length) { const [x, y] = st.pop(); if (x < 0 || y < 0 || x >= w || y >= h || lab[y * w + x] || rgba[(y * w + x) * 4 + 3] <= 100) continue; lab[y * w + x] = n; cnt++; st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1], [x + 1, y + 1], [x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1]); } sizes[n] = cnt; }
    const big = Math.max(0, ...sizes.filter(Boolean)); minx = w; miny = h; maxx = 0; maxy = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = lab[y * w + x], o = (y * w + x) * 4; if (l && sizes[l] >= big * 0.02) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); } else if (rgba[o + 3] > 0 && !(l === 0 && rgba[o + 3] <= 150 && false)) rgba[o + 3] = l ? 0 : rgba[o + 3]; } }
  if (maxx <= minx) continue; const bw = maxx - minx + 1, bh = maxy - miny + 1; const crop = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract({ left: minx, top: miny, width: bw, height: bh }).raw().toBuffer();
  const s = Math.min((cell * 0.94) / bw, (cell * 0.94) / bh); const rw = Math.max(1, Math.round(bw * s)), rh = Math.max(1, Math.round(bh * s)); const rs = await sharp(crop, { raw: { width: bw, height: bh, channels: 4 } }).resize(rw, rh).raw().toBuffer();
  const ox = Math.round((cell - rw) / 2), oy = cell - rh - Math.round(cell * 0.03); // bottom-aligned
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) { const si = (y * rw + x) * 4, di = ((r * cell + oy + y) * cols * cell + c * cell + ox + x) * 4; atlas[di] = rs[si]; atlas[di + 1] = rs[si + 1]; atlas[di + 2] = rs[si + 2]; atlas[di + 3] = rs[si + 3]; }
}
await sharp(atlas, { raw: { width: cols * cell, height: rows * cell, channels: 4 } }).webp({ quality: 88, alphaQuality: 95 }).toFile(outF); console.log('atlas', outF, 'bg', bg.join(','));
