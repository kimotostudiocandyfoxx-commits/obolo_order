// Free (0 yen) post-processing for the game sprite sheets neptQ1 / neptQ2 (16 pictures each on a flat cream background, 4 x 4): key the flat background to transparent over the WHOLE sheet (so a picture that crosses a cell edge stays whole), fill enclosed
// holes (the pearl ring's middle), give the fringe a half see-through alpha and the colour of the solid pixels behind it (no cream halo on a blue backdrop), group the pieces by the cell their middle is in, trim each sprite, scale it to fit a 128 px cell
// and write ONE RGBA atlas + a json of name -> [x, y, w, h], read by lib/neptune/games/art.ts.
//   node scripts/profileart/neptune-sprites.mjs <sheet.webp> <outStem> <a|b>        -> <outStem>.webp + <outStem>.json        env: M3D_TOOLS (sharp)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [inF, outStem, which = 'a'] = process.argv.slice(2);
const NAMES = {
  a: ['bub-pearl', 'bub-pink', 'bub-spring', 'pop', 'turtle0', 'turtle1', 'turtle2', 'turtle3', 'rock', 'pearl', 'star', 'flag', 'shell-pink', 'shell-lilac', 'shell-aqua', 'ring'],
  b: ['jelly0', 'jelly1', 'jelly2', 'jelly3', 'fish0', 'fish1', 'fish2', 'fish3', 'deco-coral', 'deco-kelp', 'deco-house', 'deco-chest', 'food', 'book', 'badge', 'lantern'],
  p: ['action', 'puzzle', 'race', 'rhythm', 'shooting', 'quiz', 'story', 'sim'],
}[which];
const [COLS, ROWS, CELL] = which === 'p' ? [4, 2, 256] : [4, 4, 128]; /* p = neptQ4, the eight genre props (4 x 2), bigger cells */
const { data, info } = await sharp(inF).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height;
const px = (x, y) => [data[(y * W + x) * 3], data[(y * W + x) * 3 + 1], data[(y * W + x) * 3 + 2]]; const pts = []; for (const [cx, cy] of [[4, 4], [W - 5, 4], [4, H - 5], [W - 5, H - 5]]) pts.push(px(cx, cy));
const bg = [0, 1, 2].map((k) => pts.map((p) => p[k]).sort((a, b) => a - b)[1]);
const dist = (x, y) => { const i = (y * W + x) * 3; return Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]); };
const out = new Uint8Array(W * H), N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
{ const st = []; for (let x = 0; x < W; x++) st.push([x, 0], [x, H - 1]); for (let y = 0; y < H; y++) st.push([0, y], [W - 1, y]); while (st.length) { const [x, y] = st.pop(); if (x < 0 || y < 0 || x >= W || y >= H || out[y * W + x] || dist(x, y) > 26) continue; out[y * W + x] = 1; for (const [dx, dy] of N4) st.push([x + dx, y + dy]); } }
{ const seen = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (out[y * W + x] || seen[y * W + x] || dist(x, y) > 14) continue; const comp = [], st = [[x, y]]; seen[y * W + x] = 1; while (st.length) { const [cx, cy] = st.pop(); comp.push(cy * W + cx); for (const [dx, dy] of N4) { const xx = cx + dx, yy = cy + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && !seen[yy * W + xx] && !out[yy * W + xx] && dist(xx, yy) <= 14) { seen[yy * W + xx] = 1; st.push([xx, yy]); } } } if (comp.length > 900) for (const k of comp) out[k] = 1; } }
const edge = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (out[y * W + x]) continue; for (const [dx, dy] of [...N4, [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && out[yy * W + xx]) { edge[y * W + x] = 1; break; } } }
const rgba = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = (y * W + x) * 3, o = (y * W + x) * 4; let a = out[y * W + x] ? 0 : 255, r = data[i], g = data[i + 1], b = data[i + 2];
  if (a && edge[y * W + x]) { a = 130; let n = 0, sr = 0, sg = 0, sb = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && !out[yy * W + xx] && !edge[yy * W + xx]) { const j = (yy * W + xx) * 3; sr += data[j]; sg += data[j + 1]; sb += data[j + 2]; n++; } } if (n) { r = Math.round(sr / n); g = Math.round(sg / n); b = Math.round(sb / n); } }
  rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = a;
}
// whole-sheet pieces, each given to the cell its middle is in
const lab = new Int32Array(W * H), comps = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (lab[y * W + x] || rgba[(y * W + x) * 4 + 3] === 0) continue; const id = comps.length + 1; const c = { n: 0, sx: 0, sy: 0, minx: x, maxx: x, miny: y, maxy: y }; const st = [[x, y]]; lab[y * W + x] = id; while (st.length) { const [cx, cy] = st.pop(); c.n++; c.sx += cx; c.sy += cy; c.minx = Math.min(c.minx, cx); c.maxx = Math.max(c.maxx, cx); c.miny = Math.min(c.miny, cy); c.maxy = Math.max(c.maxy, cy); for (const [dx, dy] of N4) { const xx = cx + dx, yy = cy + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && !lab[yy * W + xx] && rgba[(yy * W + xx) * 4 + 3] !== 0) { lab[yy * W + xx] = id; st.push([xx, yy]); } } } comps.push(c); }
const cw = W / COLS, ch = H / ROWS; const cells = Array.from({ length: COLS * ROWS }, () => []);
comps.forEach((c, k) => { if (c.n < 120) return; const cx = Math.min(COLS - 1, Math.floor(c.sx / c.n / cw)), cy = Math.min(ROWS - 1, Math.floor(c.sy / c.n / ch)); cells[cy * COLS + cx].push({ ...c, id: k + 1 }); });
const atlas = Buffer.alloc(COLS * CELL * ROWS * CELL * 4); const rects = {};
for (let idx = 0; idx < cells.length; idx++) {
  const list = cells[idx]; if (!list.length) continue; const big = Math.max(...list.map((c) => c.n)); const keep = new Set(list.filter((c) => c.n >= big * 0.03).map((c) => c.id));
  let minx = W, miny = H, maxx = 0, maxy = 0; for (const c of list) if (keep.has(c.id)) { minx = Math.min(minx, c.minx); maxx = Math.max(maxx, c.maxx); miny = Math.min(miny, c.miny); maxy = Math.max(maxy, c.maxy); }
  const bw = maxx - minx + 1, bh = maxy - miny + 1; const sub = Buffer.alloc(bw * bh * 4); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const si = ((miny + y) * W + minx + x), o = (y * bw + x) * 4; if (keep.has(lab[si])) { sub[o] = rgba[si * 4]; sub[o + 1] = rgba[si * 4 + 1]; sub[o + 2] = rgba[si * 4 + 2]; sub[o + 3] = rgba[si * 4 + 3]; } }
  const s = Math.min((CELL - 6) / bw, (CELL - 6) / bh); const rw = Math.max(1, Math.round(bw * s)), rh = Math.max(1, Math.round(bh * s)); const rs = await sharp(sub, { raw: { width: bw, height: bh, channels: 4 } }).resize(rw, rh, { kernel: 'lanczos3' }).raw().toBuffer();
  const c = idx % COLS, r = Math.floor(idx / COLS), ox = c * CELL + Math.floor((CELL - rw) / 2), oy = r * CELL + Math.floor((CELL - rh) / 2);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) { const si = (y * rw + x) * 4, di = ((oy + y) * COLS * CELL + ox + x) * 4; atlas[di] = rs[si]; atlas[di + 1] = rs[si + 1]; atlas[di + 2] = rs[si + 2]; atlas[di + 3] = rs[si + 3]; }
  rects[NAMES[idx]] = [ox, oy, rw, rh];
}
await sharp(atlas, { raw: { width: COLS * CELL, height: ROWS * CELL, channels: 4 } }).webp({ quality: 92, alphaQuality: 100 }).toFile(`${outStem}.webp`); writeFileSync(`${outStem}.json`, JSON.stringify(rects));
console.log('sprites', Object.keys(rects).length, 'of', NAMES.length);
