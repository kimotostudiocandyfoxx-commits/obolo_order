// One-off region-map touch-up for the cat (owner 2026-12): the lower two painted cheek stripes (region 6, rows >= 400) are KEPT and recoloured with the forehead tint, so
// the painted lilac of the same stripes that the region map missed (label 0, source colour, found by growing from the labelled core through its pale halo pixels, max 16 px) is added to region 6, otherwise grey-lilac smudges stay beside the recoloured stripe.
//   M3D_TOOLS=<sharp dir> node scripts/profile/cat-stripe-grow.mjs      (idempotent: only label-0 lilac pixels connected to the lower stripes' region 6 are relabelled)
import { mapPath, loadAnimal, sharp } from './io.mjs';
const b = await loadAnimal('cat'); const { w, h, rgba, labels } = b; const Y0 = 400;
const { data, info } = await sharp(mapPath('cat')).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
let c6; for (let p = 0; p < w * h; p++) if (labels[p] === 6) { c6 = [data[p * 3], data[p * 3 + 1], data[p * 3 + 2]]; break; }
let n = 0; const out = Buffer.from(data); const lens = [[423, 410], [607.5, 401.5]], LR = 45.8 * 1.2; const MAXD = 16;
// 'halo' = pale lilac / grey of the painted stripe (cool compared with the cream fur: b - g >= -2 and r - b <= 18; the fur is r - b ~20, b - g ~-8)
const lilac = (p) => { const q = p * 4; return rgba[q + 2] - rgba[q + 1] >= -2 && rgba[q] - rgba[q + 2] <= 18; };
// breadth-first growth (max MAXD px, 4-neighbourhood) from the kept stripes' region-6 pixels (rows >= Y0) through unlabelled lilac pixels: the whole painted stripe, not only its core
const dist = new Int16Array(w * h).fill(-1); let q = [];
for (let p = Y0 * w; p < w * h; p++) if (labels[p] === 6) { dist[p] = 0; q.push(p); }
while (q.length) { const nq = []; for (const p of q) { const x = p % w, y = (p / w) | 0; if (dist[p] >= MAXD) continue;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 250 || xx > 780 || yy < Y0 || yy > 520) continue; const r = yy * w + xx; if (dist[r] >= 0 || labels[r] !== 0 || !lilac(r)) continue;
    if (lens.some(([cx, cy]) => Math.hypot(xx - cx, yy - cy) < LR)) continue; dist[r] = dist[p] + 1; nq.push(r); out[r * 3] = c6[0]; out[r * 3 + 1] = c6[1]; out[r * 3 + 2] = c6[2]; n++; } } q = nq; }
console.log('relabelled', n);
if (n) await sharp(out, { raw: { width: w, height: h, channels: 3 } }).png({ palette: true, colours: 16, dither: 0 }).toFile(mapPath('cat') + '.tmp').then(() => import('node:fs').then((f) => f.renameSync(mapPath('cat') + '.tmp', mapPath('cat'))));
