// Free (0 yen) post-processing of the Venus puff sprite sheet (venusF3: 9 cloud clumps on cream paper, 3 by 3): cut the cream background to soft alpha and write the RGBA atlas used by the instanced billboard puffs.
//   node scripts/profileart/venus-puffs.mjs design/concepts/moon/profile-art/venus-venusF3.webp apps/web/public/venus/puffs.webp      env: M3D_TOOLS (dir with node_modules/sharp)
import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [inp, out] = process.argv.slice(2); const W = 1536, H = 1024; // the sheet is resized to one fixed size so the shader can use 3x3 cells
const { data } = await sharp(inp).resize(W, H).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const med = (c) => { const v = []; for (const [x0, y0] of [[0, 0], [W - 24, 0], [0, H - 24], [W - 24, H - 24]]) for (let y = y0; y < y0 + 24; y++) for (let x = x0; x < x0 + 24; x++) v.push(data[(y * W + x) * 3 + c]); v.sort((a, b) => a - b); return v[v.length >> 1]; };
const bg = [med(0), med(1), med(2)]; const rgba = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) {
  const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2]; const d = Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]));
  const t = Math.min(1, Math.max(0, (d - 14) / 34)); const a = t * t * (3 - 2 * t); rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = Math.round(a * 255);
}
await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 88, alphaQuality: 95 }).toFile(out); console.log('puffs atlas', W, H, 'bg', bg.join(','));
