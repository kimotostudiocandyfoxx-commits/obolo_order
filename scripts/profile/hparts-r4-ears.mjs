// review sheets: one ear x situations, columns = contours (slim | round | wide).  node hparts-r4-ears.mjs <outdir> <ear[,ear]> [sits comma] [pageSize]
import { makeComposer } from './hparts-compose.mjs'; import { sharp } from './hparts-lib.mjs'; import { situations } from './hparts-r4-lib.mjs';
const [outd, ears, sitsArg, ps = '8'] = process.argv.slice(2); const D0 = 'design/concepts/moon/human-parts'; const dirs = { slim: 'puffy-slim', round: 'puffy', wide: 'puffy-wide' };
const Cs = {}; for (const k in dirs) Cs[k] = await makeComposer(`${D0}/${dirs[k]}`, '.');
const sits = situations(Cs.round.catalog).filter((s) => !sitsArg || sitsArg.split(',').includes(s.key));
const crop = { left: 20, top: 0, width: 984, height: 700 }, TW = 300, TH = Math.round(TW * 700 / 984);
for (const ear of ears.split(',')) for (let pg = 0; pg * +ps < sits.length; pg++) {
  const comps = []; const rows = sits.slice(pg * +ps, pg * +ps + +ps);
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < 3; c++) { const k = ['slim', 'round', 'wide'][c]; const b = await Cs[k].compose({ skin: 5, robe: 'sky', ears: ear, contour: undefined, ...rows[r].spec }); comps.push({ input: await sharp(b).extract(crop).resize(TW, TH).png().toBuffer(), left: c * TW, top: r * (TH + 16) });
    if (c === 0) comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="16"><text x="4" y="12" font-size="12" font-family="DejaVu Sans" fill="#222">${ear} ${rows[r].key}   (slim | round | wide)</text></svg>`), left: 0, top: r * (TH + 16) + TH }); }
  await sharp({ create: { width: TW * 3, height: (TH + 16) * rows.length, channels: 3, background: '#fdfcf6' } }).composite(comps).jpeg({ quality: 82 }).toFile(`${outd}/ears-${ear}-${pg}.jpg`); console.log(`${outd}/ears-${ear}-${pg}.jpg`);
}
