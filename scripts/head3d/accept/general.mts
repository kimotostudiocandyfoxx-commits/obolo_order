// Generalisation check (stage 3B round 4, free): every finished frontal figure in <dir> (default out/frontal/frontal, 20+ synthetic people) through the SAME measurements and the SAME fit + quality check as the core job,
// using several surrogate head pictures (the head-only fronts of heads already made: short hair, long braids, ponytail, turban, hijab). Prints the failure rate per metric.
//   tsx scripts/head3d/accept/general.mts [figureDir]
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { measureFigure } from '../../../apps/core/src/head3d/figureMetrics.ts';
import { solveHeadFit, headCentreX } from '../../../apps/core/src/head3d/fit.ts';
import { qaHead } from '../../../apps/core/src/head3d/qa.ts';
const sharp = createRequire('/tmp/claude-0/m3d-tools/x.js')('sharp');
const O = 'design/style-ac/planetmini/e2e-fig/out/', DIR = process.argv[2] || O + 'frontal/frontal';
const rgba = async (f: string) => { const { data, info } = await sharp(readFileSync(f)).ensureAlpha().resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
const HEADS: Record<string, [string, number]> = { short: [O + 'e02/front.webp', 0.108], braids: [O + 'e07-long/front.webp', 0.489], ponytail: [O + 'e10-long/front.webp', 0.334], turban: [O + 'e03/core/front.webp', 0.1593], hijab: [O + 'e04/core/front.webp', 0.2515] };
const heads: Record<string, { m: NonNullable<ReturnType<typeof measureFigure>>; chin: number }> = {};
for (const [k, [f, chin]] of Object.entries(HEADS)) { const m = measureFigure(await rgba(f)); if (m) heads[k] = { m, chin }; }
const rows: any[] = []; const flagCount: Record<string, number> = {}; let n = 0, noGlasses = 0, noGem = 0, lensOdd = 0, tilt8 = 0, off3 = 0;
for (const f of readdirSync(DIR).filter((x) => x.endsWith('.webp')).sort()) {
  const img = await rgba(`${DIR}/${f}`), m = measureFigure(img); n++;
  if (!m || !m.glasses) { noGlasses++; rows.push({ id: f, glasses: false }); continue; }
  if (!m.gem) noGem++;
  if ((m.lensDistFrac ?? 0) < 0.1 || (m.lensDistFrac ?? 0) > 0.45) lensOdd++;
  const tilt = (Math.atan2(m.glasses.right.cy - m.glasses.left.cy, m.glasses.right.cx - m.glasses.left.cx) * 180) / Math.PI; if (Math.abs(tilt) > 8) tilt8++;
  if (Math.abs((m.glassesXFromGem ?? 0) * 100) > 3) off3++;
  let worst = 'ok'; const fl = new Set<string>();
  for (const [k, h] of Object.entries(heads)) {
    const r = solveHeadFit({ head: h.m, figure: m, chin: h.chin, headCentreX: headCentreX(img, m) });
    const q = qaHead(r?.fit ?? null, r?.raw ?? null); q.flags.forEach((x) => fl.add(x)); if (q.level === 'bad') worst = 'bad'; else if (q.level === 'refine' && worst === 'ok') worst = 'refine';
  }
  fl.forEach((x) => (flagCount[x] = (flagCount[x] ?? 0) + 1));
  rows.push({ id: f.replace('.webp', ''), tilt: +tilt.toFixed(1), lens: +(m.lensDistFrac ?? 0).toFixed(3), sideGem: +((m.glassesXFromGem ?? 0) * 100).toFixed(1), gem: !!m.gem, qa: worst, flags: [...fl].join(',') });
}
console.table(rows);
const pct = (a: number) => `${a}/${n} (${((a / n) * 100).toFixed(0)}%)`;
console.log(JSON.stringify({ figures: n, noGlasses: pct(noGlasses), noGem: pct(noGem), lensSizeOdd: pct(lensOdd), tiltOver8deg: pct(tilt8), sidewaysOver3pct: pct(off3), qaFlags: flagCount, qaBad: rows.filter((r) => r.qa === 'bad').length, qaRefine: rows.filter((r) => r.qa === 'refine').length }));
