// Head size gate, exact (replaces the render-sheet loop): for each member, render the fitted head alone (orthographic,
// 800 px, the face ~300 px wide: YuNet is steady there), read the eyes, convert to world units and compute
// R = interocular / eye height above the feet (standing, rest pose). fit *= R_TARGET / R, written to heads/meta.json.
// node head_exact.mjs ids [passes]
import { execFileSync } from 'node:child_process'; import { readFileSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path';
const ROOT = resolve(new URL('../..', import.meta.url).pathname); const P = '/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/pm';
const ids = process.argv[2].split(','), passes = Number(process.argv[3] || 2), META = join(ROOT, 'apps/web/public/lab/planet-mini/heads/meta.json'), RT = 0.183;
for (let pass = 0; pass < passes; pass++) {
  const cfg = { w: 300, h: 400, cols: 1, shots: [{ label: '', s: { member: ids[0], planet: 'none', clip: 'idle', view: 'front', t: 0, speed: 0 } }], heads: ids };
  writeFileSync(`${P}/hx.json`, JSON.stringify(cfg));
  const out = execFileSync('node', [join(ROOT, 'scripts/planet-mini/cap.mjs'), `${P}/hx.json`, `${P}/hx.jpg`], { encoding: 'utf8' });
  const meta = JSON.parse(readFileSync(META, 'utf8')); const row = {};
  for (const id of ids) {
    const line = out.split('\n').find((l) => l.startsWith(`HEAD ${id} `)); if (!line) { row[id] = 'no shot'; continue; }
    const h = JSON.parse(line.slice(`HEAD ${id} `.length));
    const r = JSON.parse(execFileSync('python3', [join(ROOT, 'scripts/planet-mini/eyes.py'), '/tmp/yunet-2023mar.onnx', h.png], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').pop());
    if (!r.io) { row[id] = 'no face'; continue; }
    const io = r.io * h.upp, eyeY = h.y1 - r.eyeY * h.upp; // world units; feet at y = 0
    const R = io / eyeY; row[id] = +(100 * (R / RT - 1)).toFixed(1);
    if (pass < passes - 1) meta[id].fit = +((meta[id].fit ?? 1) * (RT / R)).toFixed(4);
  }
  writeFileSync(META, JSON.stringify(meta, null, 1));
  console.log(`pass ${pass + 1} off%`, JSON.stringify(row));
}
