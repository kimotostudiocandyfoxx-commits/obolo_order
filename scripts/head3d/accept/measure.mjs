// node scripts/head3d/accept/measure.mjs <renderDir> <figureDir> id...   (bundles apps/core/src/head3d/figureMetrics.ts with esbuild)
import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const TOOLS = process.env.TOOLS || '/tmp/claude-0/h3-tools'; const sharp = createRequire('/tmp/claude-0/m3d-tools/x.js')('sharp');
const [rdir, fdir, ...ids] = process.argv.slice(2);
execFileSync(`${TOOLS}/node_modules/.bin/esbuild`, ['apps/core/src/head3d/figureMetrics.ts', '--bundle', '--format=esm', '--outfile=/tmp/claude-0/fm.mjs', '--log-level=warning']);
const { measureFigure, silhouetteIoU } = await import('/tmp/claude-0/fm.mjs');
const load = async (f) => { const { data, info } = await sharp(readFileSync(f)).ensureAlpha().resize(512, 768, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height }; };
const rows = [];
for (const id of ids) {
  const a = await load(`${fdir}/${id}.D.webp`), b = await load(`${rdir}/${id}.png`);
  const ma = measureFigure(a), mb = measureFigure(b);
  const iou = silhouetteIoU(a, b);
  // head centre error: both pictures aligned at the feet and at the figure height; error in % of figure height
  // absolute pixels (both pictures are drawn at the same scale: 2D figure height ~ 730 px = canonical 3D height); errors in % of the 2D figure height
  const dy = ((mb.glassesYUp * mb.h - ma.glassesYUp * ma.h) / ma.h) * 100, dx = (((mb.glassesXFromGem ?? mb.glassesXFromCentre) * mb.h - (ma.glassesXFromGem ?? ma.glassesXFromCentre) * ma.h) / ma.h) * 100; // sideways = glasses minus the clasp gem (the body's centre line), 3D vs 2D
  const size = (mb.glasses.dist / ma.glasses.dist - 1) * 100;
  const ang = (m) => (Math.atan2(m.glasses.right.cy - m.glasses.left.cy, m.glasses.right.cx - m.glasses.left.cx) * 180) / Math.PI;
  rows.push({ id, rollErrDeg: +(ang(mb) - ang(ma)).toFixed(1), iou: +iou.toFixed(3), glassesY2D: +ma.glassesYUp.toFixed(3), glassesY3D: +mb.glassesYUp.toFixed(3), dyPct: +dy.toFixed(2), dxPct: +dx.toFixed(2), lens2D: +ma.lensDistFrac.toFixed(3), lens3D: +mb.lensDistFrac.toFixed(3), headSizeErrPct: +size.toFixed(1), h2D: ma.h, h3D: mb.h });
}
console.table(rows); console.log(JSON.stringify(rows));
