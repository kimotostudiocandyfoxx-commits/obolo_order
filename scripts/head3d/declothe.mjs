// Fix (b) for long braids / locs (e2e 2026-12-19: GPT paints a flat black top under them, also after an edit request, 0 of 6
// draws clean): free and local — on the cut-out chibi front, the pure-black pixels (max channel < 12: the painted top is flat 0,0,0) BELOW the chin that connect to
// the bottom edge are made transparent. Braids keep their highlights (never this flat), so they stay.
//   node scripts/head3d/declothe.mjs in.webp out.webp [chinFrac=0.62]   (chinFrac: below this share of the figure height)
import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
export async function declothe(buf, chinFrac = 0.62) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, px = Buffer.from(data);
  let y0 = H, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 128) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const yc = Math.round(y0 + (y1 - y0) * chinFrac);
  const dark = (i) => { const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2]; return px[i * 4 + 3] > 128 && Math.max(r, g, b) < 12; };
  const seen = new Uint8Array(W * H), st = [];
  for (let x = 0; x < W; x++) for (let y = y1; y > y1 - 4 && y >= 0; y--) { const i = y * W + x; if (dark(i)) (seen[i] = 1), st.push(i); }
  let n = 0;
  while (st.length) {
    const i = st.pop(); n++;
    px[i * 4 + 3] = 0;
    const x = i % W, y = (i / W) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > yc ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && !seen[j] && dark(j)) (seen[j] = 1), st.push(j);
  }
  // a soft 1 px edge: semi-dark pixels touching the removed area fade
  const out = await sharp(px, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 90, alphaQuality: 95 }).toBuffer();
  return { buf: out, removed: n / (W * H) };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [inp, outp, c] = process.argv.slice(2);
  const { readFileSync, writeFileSync } = await import('node:fs');
  const r = await declothe(readFileSync(inp), c ? Number(c) : undefined);
  writeFileSync(outp, r.buf);
  console.log(JSON.stringify({ removed: +r.removed.toFixed(4) }));
}
