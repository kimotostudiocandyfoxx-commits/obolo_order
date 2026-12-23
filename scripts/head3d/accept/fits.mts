// tsx scripts/head3d/accept/fits.mts <figureDir-or-'old'> [noroll]  -> prints the fit JSON {id: fit} for the 5 test heads (front views from the feasibility runs), 2D figure = <dir>/<id>.webp or the stage-2B figure
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { analyseHead } from '../../../apps/core/src/head3d/fit.ts';
const sharp = createRequire('/tmp/claude-0/m3d-tools/x.js')('sharp');
const [dir, mode] = process.argv.slice(2);
const O = 'design/style-ac/planetmini/e2e-fig/out';
const fronts: Record<string, string> = { e02: `${O}/e02/front.webp`, e05: `${O}/e05/front.webp`, e10: `${O}/e10/core/front.webp`, e03: `${O}/e03/core/front.webp`, e07: `${O}/e07/core/front.webp` };
const chin: Record<string, number> = { e02: 0.108, e05: 0.115, e10: 0.1132, e03: 0.0732, e07: 0.2244 };
const rgba = async (f: string, max = 1024) => { const { data, info } = await sharp(readFileSync(f)).ensureAlpha().resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height }; };
for (const [k, v] of Object.entries(JSON.parse(process.env.FRONTS || '{}'))) fronts[k] = v as string;
for (const [k, v] of Object.entries(JSON.parse(process.env.CHINS || '{}'))) chin[k] = v as number;
const ids = (process.env.IDS || Object.keys(fronts).join(',')).split(',');
const out: Record<string, unknown> = {};
for (const id of ids) {
  const fig = dir === 'old' ? `apps/web/public/lab/face-figure/${id}.D.webp` : `${dir}/${id.replace(/L$/, "")}.webp`;
  const a = analyseHead(await rgba(fronts[id]), await rgba(fig), chin[id], { noPose: mode === 'noroll' });
  out[id] = a.fit;
}
console.log(JSON.stringify(out));
