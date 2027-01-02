// Free (0 yen) post-processing for the game sprite sheets neptQ1 / neptQ2 (16 pictures each on a flat cream background, 4 x 4): key the flat background to transparent (border flood fill, soft edge),
// trim each picture, scale it to fit a 128 px cell and write ONE RGBA atlas + a json of name -> [x, y, w, h] (the used rectangle of each sprite), read by lib/neptune/games/art.ts.
//   node scripts/profileart/neptune-sprites.mjs <sheet.webp> <outStem> <a|b>        -> <outStem>.webp + <outStem>.json        env: M3D_TOOLS (sharp)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [inF, outStem, which = 'a'] = process.argv.slice(2);
const NAMES = {
  a: ['bub-pearl', 'bub-pink', 'bub-spring', 'pop', 'turtle0', 'turtle1', 'turtle2', 'turtle3', 'rock', 'pearl', 'star', 'flag', 'shell-pink', 'shell-lilac', 'shell-aqua', 'ring'],
  b: ['jelly0', 'jelly1', 'jelly2', 'jelly3', 'fish0', 'fish1', 'fish2', 'fish3', 'deco-coral', 'deco-kelp', 'deco-house', 'deco-chest', 'food', 'book', 'badge', 'lantern'],
}[which];
const COLS = 4, ROWS = 4, CELL = 128;
const { data, info } = await sharp(inF).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height;
const px = (x, y) => [data[(y * W + x) * 3], data[(y * W + x) * 3 + 1], data[(y * W + x) * 3 + 2]]; const pts = []; for (const [cx, cy] of [[4, 4], [W - 5, 4], [4, H - 5], [W - 5, H - 5]]) pts.push(px(cx, cy));
const bg = [0, 1, 2].map((k) => pts.map((p) => p[k]).sort((a, b) => a - b)[1]);
const cw = W / COLS, ch = H / ROWS; const atlas = Buffer.alloc(COLS * CELL * ROWS * CELL * 4); const rects = {};
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const x0 = Math.round(c * cw), y0 = Math.round(r * ch), w = Math.round(cw), h = Math.round(ch), name = NAMES[r * COLS + c]; const rgba = Buffer.alloc(w * h * 4);
  const dist = (x, y) => { const i = ((y0 + y) * W + x0 + x) * 3; return Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]); };
  const out = new Uint8Array(w * h), stack = []; const TOL = 26; for (let x = 0; x < w; x++) stack.push([x, 0], [x, h - 1]); for (let y = 0; y < h; y++) stack.push([0, y], [w - 1, y]);
  while (stack.length) { const [x, y] = stack.pop(); if (x < 0 || y < 0 || x >= w || y >= h || out[y * w + x] || dist(x, y) > TOL) continue; out[y * w + x] = 1; stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
  let minx = w, miny = h, maxx = 0, maxy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y0 + y) * W + x0 + x) * 3, o = (y * w + x) * 4; let a = out[y * w + x] ? 0 : 255;
    if (a) { let near = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && out[yy * w + xx]) near++; } if (near) a = 150; }
    rgba[o] = data[i]; rgba[o + 1] = data[i + 1]; rgba[o + 2] = data[i + 2]; rgba[o + 3] = a; if (a > 100) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
  }
  // keep only the big connected pieces (drops specks and slivers of the neighbour cell)
  const lab = new Int32Array(w * h), sizes = [0]; let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (lab[y * w + x] || rgba[(y * w + x) * 4 + 3] <= 100) continue; n++; let cnt = 0; const st = [[x, y]]; lab[y * w + x] = n; while (st.length) { const [px_, py_] = st.pop(); cnt++; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = px_ + dx, yy = py_ + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && !lab[yy * w + xx] && rgba[(yy * w + xx) * 4 + 3] > 100) { lab[yy * w + xx] = n; st.push([xx, yy]); } } } sizes[n] = cnt; }
  const big = Math.max(0, ...sizes); minx = w; miny = h; maxx = 0; maxy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = lab[y * w + x], o = (y * w + x) * 4; if (l && sizes[l] >= big * 0.03) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); } else rgba[o + 3] = 0; }
  if (maxx <= minx) continue; const bw = maxx - minx + 1, bh = maxy - miny + 1; const crop = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract({ left: minx, top: miny, width: bw, height: bh }).toBuffer();
  const s = Math.min((CELL - 6) / bw, (CELL - 6) / bh); const rw = Math.max(1, Math.round(bw * s)), rh = Math.max(1, Math.round(bh * s)); const rs = await sharp(crop, { raw: { width: bw, height: bh, channels: 4 } }).resize(rw, rh, { kernel: 'lanczos3' }).raw().toBuffer();
  const ox = c * CELL + Math.floor((CELL - rw) / 2), oy = r * CELL + Math.floor((CELL - rh) / 2);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) { const si = (y * rw + x) * 4, di = ((oy + y) * COLS * CELL + ox + x) * 4; atlas[di] = rs[si]; atlas[di + 1] = rs[si + 1]; atlas[di + 2] = rs[si + 2]; atlas[di + 3] = rs[si + 3]; }
  rects[name] = [ox, oy, rw, rh];
}
await sharp(atlas, { raw: { width: COLS * CELL, height: ROWS * CELL, channels: 4 } }).webp({ quality: 92, alphaQuality: 100 }).toFile(`${outStem}.webp`); writeFileSync(`${outStem}.json`, JSON.stringify(rects));
console.log('sprites', Object.keys(rects).length, 'of', NAMES.length);
