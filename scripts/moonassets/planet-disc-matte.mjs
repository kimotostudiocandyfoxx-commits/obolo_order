// Planet disc matte: clean alpha from a flat chroma-key picture (or a picture that already has alpha), despill, crop with margin, export.
//   node scripts/moonassets/planet-disc-matte.mjs <in> <outBase> [--key=#00FF00|auto] [--mode=auto|key|alpha] [--margin=0.08] [--min-blob=6]
//   writes <outBase>.png (1024, alpha), <outBase>-512.webp, <outBase>-256.webp (alpha) and prints a JSON report (clipping, alpha stats).
// env M3D_TOOLS = dir that has node_modules/sharp.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] ?? d;
const [IN, OUT] = pos;
const STRIP = opt('strip', 'none');
const MODE = opt('mode', 'auto'), MARGIN = Number(opt('margin', 0.08)), MINBLOB = Number(opt('min-blob', 6)), SIZE = Number(opt('size', 1024));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function matte(input, o = {}) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  const px = new Float32Array(N * 4);
  for (let i = 0; i < N * 4; i++) px[i] = data[i] / 255;
  let transparentFrac = 0; for (let i = 0; i < N; i++) if (px[i * 4 + 3] < 0.02) transparentFrac++;
  transparentFrac /= N;
  const mode = o.mode && o.mode !== 'auto' ? o.mode : transparentFrac > 0.05 ? 'alpha' : 'key';
  const report = { in: IN, width: W, height: H, mode, inputTransparentFrac: +transparentFrac.toFixed(3) };
  const A = new Float32Array(N), F = new Float32Array(N * 3);
  let despill = null;
  if (mode === 'key') {
    // key colour: given, or the median of the border pixels
    let K;
    if (o.key && o.key !== 'auto') { const n = parseInt(o.key.replace('#', ''), 16); K = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
    else { const b = [[], [], []]; for (let x = 0; x < W; x++) for (const y of [0, H - 1]) for (let c = 0; c < 3; c++) b[c].push(px[(y * W + x) * 4 + c]); for (let y = 0; y < H; y++) for (const x of [0, W - 1]) for (let c = 0; c < 3; c++) b[c].push(px[(y * W + x) * 4 + c]); K = b.map((a) => a.sort((p, q) => p - q)[a.length >> 1]); }
    report.key = '#' + K.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
    const hi = [0, 1, 2].filter((c) => K[c] > 0.5), lo = [0, 1, 2].filter((c) => K[c] <= 0.5);
    const den = Math.min(...hi.map((c) => K[c])) - (lo.length ? Math.max(...lo.map((c) => K[c])) : 0);
    // colour-difference key: s = how much the pixel is "key coloured" (the key's high channels over its low channels), 1 = pure key
    despill = (B, i) => { if (!lo.length) return; const sp = Math.max(0, Math.min(...hi.map((c) => B[i * 3 + c])) - Math.max(...lo.map((c) => B[i * 3 + c]))); if (sp > 0) for (const c of hi) B[i * 3 + c] -= sp; };
    const LO = 0.04, HI = 0.80;
    for (let i = 0; i < N; i++) {
      const r = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
      const s = (Math.min(...hi.map((c) => r[c])) - (lo.length ? Math.max(...lo.map((c) => r[c])) : 0)) / den;
      const m = smooth(LO, HI, s);            // key share of the pixel
      const a = 1 - m;
      A[i] = a;
      for (let c = 0; c < 3; c++) F[i * 3 + c] = a > 0.004 ? Math.min(1, Math.max(0, (r[c] - m * K[c]) / a)) : r[c];
      // despill: whatever the key's high channels have over its low channels is key contamination (green key: g over max(r,b); magenta: min(r,b) over g), take it out of the high channels
      if (lo.length && a > 0.004) { const sp = Math.max(0, Math.min(...hi.map((c) => F[i * 3 + c])) - Math.max(...lo.map((c) => F[i * 3 + c]))); if (sp > 0) for (const c of hi) F[i * 3 + c] -= sp; }
    }
  } else {
    for (let i = 0; i < N; i++) { A[i] = px[i * 4 + 3]; for (let c = 0; c < 3; c++) F[i * 3 + c] = px[i * 4 + c]; }
  }
  // --strip=round: the planet is one round body; drop everything outside its circle (orbit dashes, tiny moon). The circle is fitted on the body core
  // (a square erosion removes thin dashes and a dot-sized moon even where they touch the outline), so the body outline stays whole.
  if (o.strip === 'round') {
    const r = o.stripR ?? Math.round(W * 0.045), I = new Int32Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += A[y * W + x] > 0.5 ? 1 : 0; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
    let mnx = W, mxx = -1, mny = H, mxy = -1, cnt = 0, sx = 0, sy = 0;
    for (let y = r; y < H - r; y++) for (let x = r; x < W - r; x++) { const n = I[(y + r + 1) * (W + 1) + x + r + 1] - I[(y - r) * (W + 1) + x + r + 1] - I[(y + r + 1) * (W + 1) + x - r] + I[(y - r) * (W + 1) + x - r]; if (n === (2 * r + 1) * (2 * r + 1)) { if (x < mnx) mnx = x; if (x > mxx) mxx = x; if (y < mny) mny = y; if (y > mxy) mxy = y; cnt++; sx += x; sy += y; } }
    if (cnt) { const cx = (mnx + mxx) / 2, cy = (mny + mxy) / 2, R = ((mxx - mnx) + (mxy - mny)) / 4 + r + 2; report.stripCircle = { cx: Math.round(cx), cy: Math.round(cy), R: Math.round(R) }; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - cx) ** 2 + (y - cy) ** 2 > R * R) A[y * W + x] = 0; }
  }
  // remove specks: keep connected blobs (alpha > .5) of at least MINBLOB pixels
  const lab = new Int32Array(N), stack = []; let nb = 0; const sizes = [0];
  for (let s = 0; s < N; s++) {
    if (A[s] <= 0.5 || lab[s]) continue;
    nb++; let n = 0; lab[s] = nb; stack.push(s);
    while (stack.length) { const p = stack.pop(); n++; const x = p % W, y = (p / W) | 0; for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1, (x > 0 && y > 0) ? p - W - 1 : -1, (x < W - 1 && y > 0) ? p - W + 1 : -1, (x > 0 && y < H - 1) ? p + W - 1 : -1, (x < W - 1 && y < H - 1) ? p + W + 1 : -1]) if (q >= 0 && !lab[q] && A[q] > 0.5) { lab[q] = nb; stack.push(q); } }
    sizes.push(n);
  }
  let removed = 0;
  for (let i = 0; i < N; i++) if (A[i] > 0 && (lab[i] === 0 ? true : sizes[lab[i]] < MINBLOB)) { /* faint pixels attached to a kept blob stay; isolated faint/small ones go */ }
  // alpha pixels not within 2 px of a kept blob are dropped
  const keep = new Uint8Array(N); for (let i = 0; i < N; i++) if (lab[i] && sizes[lab[i]] >= MINBLOB) keep[i] = 1; else if (lab[i]) removed++;
  const near = new Uint8Array(N);
  for (let pass = 0; pass < 2; pass++) { const src = pass ? near : keep; const dst = new Uint8Array(src); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const p = y * W + x; if (src[p] || src[p - 1] || src[p + 1] || src[p - W] || src[p + W]) dst[p] = 1; } near.set(dst); }
  for (let i = 0; i < N; i++) if (!near[i]) A[i] = 0;
  report.removedSpeckPixels = removed; report.blobs = sizes.slice(1).filter((n) => n >= MINBLOB).length;
  // defringe (alpha mode and key mode): partly covered pixels take the colour of the nearest fully covered neighbours, so no key / old-background colour remains at the rim
  const FIX = new Float32Array(F);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const p = y * W + x; if (A[p] >= 0.97 || A[p] <= 0.003) continue;
    let sr = 0, sg = 0, sb = 0, sw = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= H || xx >= W) continue; const q = yy * W + xx; if (A[q] >= 0.9) { const w = 1 / (1 + dx * dx + dy * dy); sr += F[q * 3] * w; sg += F[q * 3 + 1] * w; sb += F[q * 3 + 2] * w; sw += w; } }
    if (sw > 0) { const t = 0.85; FIX[p * 3] = F[p * 3] * (1 - t) + sr / sw * t; FIX[p * 3 + 1] = F[p * 3 + 1] * (1 - t) + sg / sw * t; FIX[p * 3 + 2] = F[p * 3 + 2] * (1 - t) + sb / sw * t; }
  }
  if (despill) for (let i = 0; i < N; i++) if (A[i] > 0.004) despill(FIX, i);   // second pass: the neighbour average can re-introduce a little spill
  // soft edge: a 0.6 px gaussian on alpha only, so no staircase (applied to the edge band)
  const A2 = new Float32Array(A), k = [0.25, 0.5, 0.25];
  const tmp = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 1; x < W - 1; x++) { const p = y * W + x; tmp[p] = A[p - 1] * k[0] + A[p] * k[1] + A[p + 1] * k[2]; }
  for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) { const p = y * W + x; const v = tmp[p - W] * k[0] + tmp[p] * k[1] + tmp[p + W] * k[2]; A2[p] = A[p] > 0.995 && v > 0.95 ? A[p] : (A[p] < 0.003 ? 0 : Math.min(1, Math.max(0, A[p] * 0.4 + v * 0.6))); }
  // bbox, clipping report
  let x0 = W, y0 = H, x1 = -1, y1 = -1; const edge = { left: 0, right: 0, top: 0, bottom: 0 };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = A2[y * W + x]; if (a > 0.04) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (a > 0.5) { if (x === 0) edge.left++; if (x === W - 1) edge.right++; if (y === 0) edge.top++; if (y === H - 1) edge.bottom++; } }
  report.bbox = [x0, y0, x1, y1]; report.clippedOpaqueEdgePixels = edge; const line = (fn, n) => { let c = 0; for (let i = 0; i < n; i++) if (fn(i) > 0.9) c++; return c; };
  const best = (fn, n) => Math.max(...[0].map((d) => line((i) => fn(i, d), n)));
  const cut = { left: best((i, d) => A2[i * W + Math.min(W - 1, x0 + d)], H), right: best((i, d) => A2[i * W + Math.max(0, x1 - d)], H), top: best((i, d) => A2[Math.min(H - 1, y0 + d) * W + i], W), bottom: best((i, d) => A2[Math.max(0, y1 - d) * W + i], W) };
  // a straight cut edge (a long fully opaque run along the bbox side) means the art was cropped by the original picture
  report.straightCutRun = cut; report.clipped = Object.values(edge).some((v) => v > 0) || Object.values(cut).some((v) => v >= 34);
  const out = Buffer.alloc(N * 4);
  for (let i = 0; i < N; i++) { const a = A2[i]; out[i * 4] = Math.round(FIX[i * 3] * 255); out[i * 4 + 1] = Math.round(FIX[i * 3 + 1] * 255); out[i * 4 + 2] = Math.round(FIX[i * 3 + 2] * 255); out[i * 4 + 3] = Math.round(a * 255); }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, side = Math.round(Math.max(bw, bh) / (1 - 2 * MARGIN));
  const cropped = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).extract({ left: x0, top: y0, width: bw, height: bh }).png().toBuffer();
  const sq = await sharp({ create: { width: side, height: side, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: cropped, left: Math.round((side - bw) / 2), top: Math.round((side - bh) / 2) }]).png().toBuffer();
  report.objectFillOfCanvas = +(Math.max(bw, bh) / side).toFixed(3);
  return { sq, report };
}
if (IN && OUT) {
  const { sq, report } = await matte(IN, { mode: MODE, key: opt('key', 'auto'), strip: STRIP });
  const png = await sharp(sq).resize(SIZE, SIZE, { kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toBuffer();
  writeFileSync(`${OUT}.png`, png);
  for (const s of [512, 256]) writeFileSync(`${OUT}-${s}.webp`, await sharp(sq).resize(s, s, { kernel: 'lanczos3' }).webp({ quality: 92, alphaQuality: 100, effort: 5 }).toBuffer());
  console.log(JSON.stringify(report));
}
