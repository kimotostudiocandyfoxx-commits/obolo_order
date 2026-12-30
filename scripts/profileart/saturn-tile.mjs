// Free (¥0) post-processing for the Saturn texture images (run locally or in a workflow step on the generated webp):
//   node scripts/profileart/saturn-tile.mjs tile  in.webp out.webp [size=1024]       make a SEAMLESS tile: crop the centre square, offset-blend (roll by half, cosine window mask), resize
//   node scripts/profileart/saturn-tile.mjs sky   out.webp [--overlap 160] [--wrap] p1.webp p2.webp p3.webp ...   join sky panels side by side with a linear crossfade; --wrap also crossfades the end into the start so the strip wraps with no seam (width shrinks by one overlap)
//   node scripts/profileart/saturn-tile.mjs check in.webp                          print the left/right and top/bottom edge difference (mean abs, 0-255) of a tile or strip; <= 6 is seamless
//   node scripts/profileart/saturn-tile.mjs selftest                               checks the three modes on synthetic images (exit 1 on failure)
// env: M3D_TOOLS (dir with node_modules/sharp)
import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const raw = async (f) => { const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { d: Buffer.from(data), w: info.width, h: info.height }; };
const toWebp = (d, w, h, q = 92) => sharp(d, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: q }).toBuffer();
export const edgeDiff = ({ d, w, h }) => {
  let a = 0, b = 0; for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) a += Math.abs(d[(y * w) * 3 + c] - d[(y * w + w - 1) * 3 + c]);
  for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) b += Math.abs(d[x * 3 + c] - d[((h - 1) * w + x) * 3 + c]);
  return { lr: +(a / (h * 3)).toFixed(2), tb: +(b / (w * 3)).toFixed(2) };
};
export const makeTile = (src) => { // src: {d,w,h} square
  const { d, w, h } = src, out = Buffer.alloc(d.length), hw = w >> 1, hh = h >> 1;
  const win = (i, n) => { const t = i / (n - 1); return 0.5 - 0.5 * Math.cos(2 * Math.PI * t); }; // 0 at the edges, 1 in the middle
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const m = win(x, w) * win(y, h), sx = (x + hw) % w, sy = (y + hh) % h;
    for (let c = 0; c < 3; c++) out[(y * w + x) * 3 + c] = Math.round(d[(y * w + x) * 3 + c] * m + d[(sy * w + sx) * 3 + c] * (1 - m));
  }
  return { d: out, w, h };
};
export const joinSky = (panels, ov, wrap) => {
  const h = panels[0].h; if (panels.some((p) => p.h !== h)) throw new Error('panel heights differ');
  const parts = panels.map((p) => p); let W = parts.reduce((s, p) => s + p.w, 0) - ov * (parts.length - 1);
  let d = Buffer.alloc(W * h * 3), x0 = 0;
  parts.forEach((p, i) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < p.w; x++) {
      const X = x0 + x, a = i > 0 && x < ov ? x / ov : 1; // fade in over the overlap
      for (let c = 0; c < 3; c++) { const v = p.d[(y * p.w + x) * 3 + c], o = (y * W + X) * 3 + c; d[o] = i > 0 && x < ov ? Math.round(d[o] * (1 - a) + v * a) : v; }
    }
    x0 += p.w - ov;
  });
  if (wrap) { // blend the last ov columns into the first ov columns so end meets start
    const W2 = W - ov, out = Buffer.alloc(W2 * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < W2; x++) for (let c = 0; c < 3; c++) {
      let v = d[(y * W + x) * 3 + c]; if (x < ov) { const t = x / ov, e = d[(y * W + W2 + x) * 3 + c]; v = Math.round(e * (1 - t) + v * t); } out[(y * W2 + x) * 3 + c] = v;
    }
    return { d: out, w: W2, h };
  }
  return { d, w: W, h };
};
const [mode, ...args] = process.argv.slice(2);
if (mode === 'tile') {
  const [inp, out, size = 1024] = args, im = await raw(inp), s = Math.min(im.w, im.h), x0 = (im.w - s) >> 1, y0 = (im.h - s) >> 1;
  const sq = await sharp(inp).removeAlpha().extract({ left: x0, top: y0, width: s, height: s }).resize(+size, +size).raw().toBuffer();
  const t = makeTile({ d: Buffer.from(sq), w: +size, h: +size }); await sharp(await toWebp(t.d, t.w, t.h)).toFile(out); console.log('tile', out, edgeDiff(t));
} else if (mode === 'sky') {
  const wrap = args.includes('--wrap'), oi = args.indexOf('--overlap'), ov = oi >= 0 ? +args[oi + 1] : 160;
  const files = args.filter((a, i) => !a.startsWith('--') && !(oi >= 0 && i === oi + 1)), out = files.shift();
  const s = joinSky(await Promise.all(files.map(raw)), ov, wrap); await sharp(await toWebp(s.d, s.w, s.h)).toFile(out); console.log('sky', out, `${s.w}x${s.h}`, edgeDiff(s));
} else if (mode === 'check') console.log(edgeDiff(await raw(args[0])));
else if (mode === 'selftest') {
  const n = 128, d = Buffer.alloc(n * n * 3); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 3; c++) d[(y * n + x) * 3 + c] = Math.round(40 + 170 * (x / n) * (c + 1) / 3 + 30 * (y / n)); // a ramp: its edges clash
  const before = edgeDiff({ d, w: n, h: n }), t = makeTile({ d, w: n, h: n }), after = edgeDiff(t);
  const p = (v) => ({ d: Buffer.alloc(40 * 20 * 3, v), w: 40, h: 20 }), s = joinSky([p(10), p(200), p(60)], 8, true);
  const ok = after.lr < before.lr / 4 && after.tb < before.tb / 4 && after.lr <= 6 && s.w === 3 * 40 - 3 * 8 && Math.abs(s.d[0] - s.d[(s.w - 1) * 3]) < 20;
  console.log({ before, after, skyW: s.w, ok }); process.exit(ok ? 0 : 1);
} else { console.log('usage: tile|sky|check|selftest'); process.exit(2); }
