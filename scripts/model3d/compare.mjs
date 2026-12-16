// Side-by-side sheet of the five methods for one asset (design/style-ac/model3d/compare-<asset>.jpg):
// columns A trellis | A rapid | B hunyuan | B tripo | C (tripo + painted views baked), rows: close 40deg | close 140deg (the back) | game distance.
//   node scripts/model3d/compare.mjs <asset> <planet> out.jpg
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { mkdtempSync } from 'node:fs';
const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const sharp = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'))('sharp');
const [asset, planet, out] = process.argv.slice(2);
const L = `${ROOT}/design/style-ac/model3d/out/lite`;
const files = [`${L}/${asset}-A-trellis.glb`, `${L}/${asset}-A-rapid.glb`, `${L}/${asset}-B-hy.glb`, `${L}/${asset}-B-tripo.glb`, `${ROOT}/apps/web/public/models3d/${planet}/${asset}-C.glb`];
const labels = ['A  1 pic, Trellis 2', 'A  1 pic, Hunyuan 3.1', 'B  4 views, Hunyuan 3.1 Pro', 'B  4 views, Tripo 3.1', 'C  B + painted views baked'];
const tmp = mkdtempSync('/tmp/claude-0/m3d-cmp-');
const rows = [['close', 40], ['close', 140], ['game', 40]];
const strips = [];
// each cell cut to its subject at the phone's own pixel size (no scaling): close rows 260x400, game row 260x180
const cut = [[150, 480], [150, 480], [330, 180]];
for (const [i, [dist, yaw]] of rows.entries()) {
  const f = `${tmp}/r${i}.jpg`;
  execFileSync('node', [`${ROOT}/scripts/model3d/shots.mjs`, f, ...files.map((p) => `raw:${dist}:${yaw}=${p}`)], { stdio: ['ignore', 'pipe', 'inherit'] });
  const cells = [];
  for (let k = 0; k < files.length; k++) cells.push({ input: await sharp(f).extract({ left: k * 390 + 65, top: cut[i][0], width: 260, height: cut[i][1] }).toBuffer(), left: k * 260, top: 0 });
  strips.push(await sharp({ create: { width: 1300, height: cut[i][1], channels: 3, background: '#fff' } }).composite(cells).jpeg({ quality: 88 }).toBuffer());
}
const pad = 26;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="${pad}">${labels.map((t, i) => `<text x="${i * 260 + 8}" y="18" font-size="13.5" font-family="sans-serif" fill="#3b2230">${t}</text>`).join('')}</svg>`;
let y = pad;
const comp = [{ input: Buffer.from(svg), left: 0, top: 0 }];
strips.forEach((b, i) => { comp.push({ input: b, left: 0, top: y }); y += cut[i][1]; });
await sharp({ create: { width: 1300, height: y, channels: 3, background: '#fff' } }).composite(comp).jpeg({ quality: 84 }).toFile(out);
console.log('wrote', out);
