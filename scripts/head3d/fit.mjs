// Head size gate for the e2e heads (same rule as scripts/planet-mini/head_exact.mjs, paths as arguments): render each
// fitted head alone, read the eyes (YuNet), R = interocular / eye height above the feet, fit *= R_TARGET / R; 2 passes.
//   node scripts/head3d/fit.mjs <members.json under apps/web/public> <yunet.onnx> id,id,... [passes]
// members.json's meta[id].fit is updated in place; prints the off% per head of the last pass.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const [mj, yunet, idsArg, passesArg] = process.argv.slice(2);
const MJ = join(ROOT, 'apps/web/public', mj);
const ids = idsArg.split(','), passes = Number(passesArg || 2), RT = 0.183;
const TMP = process.env.CAP_TMP || '/tmp/head3d-cap';
(await import('node:fs')).mkdirSync(TMP, { recursive: true });
let last = {};
for (let pass = 0; pass < passes; pass++) {
  const cfg = { w: 300, h: 400, cols: 1, extra: `/${mj}`, shots: [{ label: '', s: { member: ids[0], planet: 'none', clip: 'idle', view: 'front', t: 0, speed: 0 } }], heads: ids };
  writeFileSync(`${TMP}/fit.json`, JSON.stringify(cfg));
  const out = execFileSync('node', [join(ROOT, 'scripts/head3d/cap.mjs'), `${TMP}/fit.json`, `${TMP}/fit.jpg`], { encoding: 'utf8', maxBuffer: 1 << 24 });
  const m = JSON.parse(readFileSync(MJ, 'utf8'));
  const row = {};
  for (const id of ids) {
    const line = out.split('\n').find((l) => l.startsWith(`HEAD ${id} `));
    if (!line) { row[id] = 'no shot'; continue; }
    const h = JSON.parse(line.slice(`HEAD ${id} `.length));
    const r = JSON.parse(execFileSync('python3', [join(ROOT, 'scripts/planet-mini/eyes.py'), yunet, h.png], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').pop());
    if (!r.io) { row[id] = 'no face'; continue; }
    const io = r.io * h.upp, eyeY = h.y1 - r.eyeY * h.upp;
    const R = io / eyeY;
    row[id] = +(100 * (R / RT - 1)).toFixed(1);
    if (pass < passes - 1 && m.meta[id]) m.meta[id].fit = +((m.meta[id].fit ?? 1) * Math.sqrt(RT / R)).toFixed(4); // damped (a head can oscillate when its seat moves with k)
  }
  writeFileSync(MJ, JSON.stringify(m, null, 1));
  last = row;
  console.log(`pass ${pass + 1} off%`, JSON.stringify(row));
}
