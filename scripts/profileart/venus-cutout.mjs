// Free (0 yen) cutout of a sprite sheet on a plain paper background: the background is the region CONNECTED to the image border whose colour is within a tolerance of the border colour (flood fill), so white / cream parts INSIDE the props stay opaque;
// a soft 2 px edge ramp. Writes an RGBA webp.   node scripts/profileart/venus-cutout.mjs in.webp out.webp [tol=26] [width=1536] [height=1024]    env: M3D_TOOLS (dir with node_modules/sharp)
import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [inp, out, tolArg = '26', wArg = '1536', hArg = '1024'] = process.argv.slice(2); const W = +wArg, H = +hArg, TOL = +tolArg;
const { data } = await sharp(inp).resize(W, H).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const med = (c) => { const v = []; for (const [x0, y0] of [[0, 0], [W - 24, 0], [0, H - 24], [W - 24, H - 24]]) for (let y = y0; y < y0 + 24; y++) for (let x = x0; x < x0 + 24; x++) v.push(data[(y * W + x) * 3 + c]); v.sort((a, b) => a - b); return v[v.length >> 1]; };
const bg = [med(0), med(1), med(2)]; const dist = (i) => Math.max(Math.abs(data[i * 3] - bg[0]), Math.abs(data[i * 3 + 1] - bg[1]), Math.abs(data[i * 3 + 2] - bg[2]));
const isBg = new Uint8Array(W * H); const stack = [];
for (let x = 0; x < W; x++) { stack.push(x, (H - 1) * W + x); } for (let y = 0; y < H; y++) { stack.push(y * W, y * W + W - 1); }
while (stack.length) { const i = stack.pop(); if (isBg[i] || dist(i) > TOL) continue; isBg[i] = 1; const x = i % W, y = (i - x) / W; if (x > 0) stack.push(i - 1); if (x < W - 1) stack.push(i + 1); if (y > 0) stack.push(i - W); if (y < H - 1) stack.push(i + W); }
// soft edge: a pixel next to background (within 2 px) fades by its distance from the paper colour
const rgba = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x; let a = isBg[i] ? 0 : 255;
  if (!isBg[i]) { let near = false; for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && isBg[yy * W + xx]) { near = true; break; } } if (near) a = Math.min(255, Math.round((dist(i) / (TOL * 2.2)) * 255)); }
  rgba[i * 4] = data[i * 3]; rgba[i * 4 + 1] = data[i * 3 + 1]; rgba[i * 4 + 2] = data[i * 3 + 2]; rgba[i * 4 + 3] = a;
}
await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 90, alphaQuality: 95 }).toFile(out); console.log('cutout', W, H, 'bg', bg.join(','), 'tol', TOL);
