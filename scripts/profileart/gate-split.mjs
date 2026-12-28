// Split a gate-style 3-view sheet (front | side | back, white background) into three 1024x1536 white-canvas pictures for Tripo: scripts/profileart/gate-refs/views/<id>-{front,side,back}.jpg
//   node scripts/profileart/gate-split.mjs <id> <sheet.webp>    env: M3D_TOOLS (sharp). All three views get the SAME scale (the front's height fills 1180 px, the widest view fits 980 px) and the same ground line.
import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [id, sheet] = process.argv.slice(2);
const T = 236;
const flat = await sharp(sheet).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = flat.info, d = flat.data;
const ink = (x, y) => Math.min(d[(y * W + x) * 3], d[(y * W + x) * 3 + 1], d[(y * W + x) * 3 + 2]) < T;
const col = new Uint8Array(W); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ink(x, y)) col[x] = 1;
const cutNear = (c) => { let best = c, bd = 1e9; for (let x = 1; x < W - 1; x++) { if (col[x]) continue; let a = x; while (a > 0 && !col[a - 1]) a--; let b = x; while (b < W - 1 && !col[b + 1]) b++; if (b - a < 6) continue; const mid = (a + b) / 2, dd = Math.abs(mid - c) - (b - a) * 0.5; if (dd < bd) { bd = dd; best = Math.round(mid); } } return best; };
const cuts = [0, cutNear(W / 3), cutNear((2 * W) / 3), W];
const boxes = cuts.slice(0, 3).map((x0, i) => { let a = 1e9, b = 1e9, c = -1, e = -1; for (let y = 0; y < H; y++) for (let x = x0; x < cuts[i + 1]; x++) if (ink(x, y)) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; } return { x0: a, y0: b, x1: c, y1: e }; });
const fh = boxes[0].y1 - boxes[0].y0 + 1; let k = 1180 / fh;
for (const b of boxes) k = Math.min(k, 980 / (b.x1 - b.x0 + 1));
const ground = Math.max(...boxes.map((b) => b.y1));
console.log(id, 'cuts', cuts, 'scale', k.toFixed(3));
for (const [i, name] of ['front', 'side', 'back'].entries()) {
  const b = boxes[i], w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1, nw = Math.round(w * k), nh = Math.round(h * k);
  const crop = await sharp(sheet).flatten({ background: '#fff' }).extract({ left: b.x0, top: b.y0, width: w, height: h }).resize(nw, nh).toBuffer();
  const top = Math.round(1536 - 150 - (ground - b.y1) * k - nh);
  await sharp({ create: { width: 1024, height: 1536, channels: 3, background: '#fff' } }).composite([{ input: crop, left: Math.round(512 - nw / 2), top: Math.max(0, top) }]).jpeg({ quality: 93 }).toFile(`scripts/profileart/gate-refs/views/${id}-${name}.jpg`);
}
