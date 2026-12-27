// Matte the base: flat cream background -> alpha (flood fill from the border so white boots / cream trim stay opaque), soft 1 px edge, edge colours decontaminated.
//   node scripts/profile/hparts-matte.mjs <base png> <out rgba png>
import { sharp, W, H } from './hparts-lib.mjs';
export const BG = [253, 252, 246];
export async function matte(inPng) {
  const raw = await sharp(inPng).removeAlpha().raw().toBuffer(); const n = W * H;
  const d = new Float32Array(n);
  // background colour drifts a little across the picture (edited crop vs source): compare with the median of the 5x5 border-connected neighbours = just use a tolerance on distance to BG and a gradient test
  for (let i = 0; i < n; i++) d[i] = Math.hypot(raw[i * 3] - BG[0], raw[i * 3 + 1] - BG[1], raw[i * 3 + 2] - BG[2]);
  const bg = new Uint8Array(n); const q = []; const push = (i) => { if (!bg[i] && d[i] < 14) { bg[i] = 1; q.push(i); } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); } for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (q.length) { const i = q.pop(); const x = i % W, y = (i / W) | 0; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (y > 0) push(i - W); if (y < H - 1) push(i + W); }
  // alpha: 0 in bg, ramp on the first 2 px rim by distance
  const a = new Float32Array(n).fill(1); for (let i = 0; i < n; i++) if (bg[i]) a[i] = 0;
  const out = Buffer.alloc(n * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let al = a[i];
    if (al > 0) { let nb = false; for (let dy = -1; dy <= 1 && !nb; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && xx < W && yy >= 0 && yy < H && bg[yy * W + xx]) { nb = true; break; } } if (nb) al = Math.min(1, d[i] / 60); }
    let r = raw[i * 3], g = raw[i * 3 + 1], b = raw[i * 3 + 2];
    if (al > 0 && al < 1) { r = Math.max(0, Math.min(255, (r - (1 - al) * BG[0]) / al)); g = Math.max(0, Math.min(255, (g - (1 - al) * BG[1]) / al)); b = Math.max(0, Math.min(255, (b - (1 - al) * BG[2]) / al)); }
    out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = Math.round(al * 255);
  }
  return out;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [i, o] = process.argv.slice(2); const out = await matte(i);
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toFile(o); console.log('ok', o);
}
