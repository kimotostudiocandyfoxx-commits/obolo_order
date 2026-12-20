// The hero check (R132 real-iPad report, 2026-12-20: "the hero's face polygons are broken"): the plaza hero's head and the test
// heads on the Jupiter rider from 6 angles (the turns and banks), the Mercury rider and standing, one sheet; fails when a head lost its lower face
// (info head_<id>_mouthKept < 0.9: the share of the mouth band's skin left after the head's processing; the R132 hero p2 had 0).
//   node scripts/head3d/hero-check.mjs <out.jpg> [ids]    (default: the plaza hero p2, the lab heads, e03, e10)
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const [out, idsArg] = process.argv.slice(2);
const ids = (idsArg || 'p2,p1,p7,s03p,s06,s13,hijab,e03,e10').split(',');
// 8 views: the Jupiter rider from the front, 3/4, side, behind-side, behind and above (the turns and banks of the plaza), the
// Mercury rider 3/4, standing 3/4
const VIEWS = [['jupiter', 'front'], ['jupiter', 'q3'], ['jupiter', 'side'], ['jupiter', 'behind-side'], ['jupiter', 'behind'], ['jupiter', 'top'], ['mercury', 'q3'], ['none', 'q3']];
const shots = [];
for (const id of ids)
  for (const [planet, view] of VIEWS)
    shots.push({ label: `${id} ${planet === 'none' ? 'standing' : planet} ${view}`, s: planet === 'none' ? { member: id, planet, partner: false, clip: 'idle', view, t: 0, speed: 0, dist: 1.6, ty: 0.7 } : { member: id, planet, partner: true, clip: 'planet', view, t: 1.2, speed: 0, dist: null, ty: null } });
const cfg = { w: 170, h: 170, cols: VIEWS.length, extra: '/lab/planet-mini/heads/e2e/members.json', shots };
const tmp = process.env.CAP_TMP || '/tmp/head3d-cap';
writeFileSync(`${tmp}/hero-check.json`, JSON.stringify(cfg));
const res = execFileSync('node', [join(ROOT, 'scripts/head3d/cap.mjs'), `${tmp}/hero-check.json`, out], { encoding: 'utf8', maxBuffer: 64 << 20 });
const info = JSON.parse(res.split('\n').find((l) => l.startsWith('{')) ?? '{}');
let bad = 0;
console.log('| head | mouth kept | neck line found | verdict |\n|---|---|---|---|');
for (const id of ids) {
  const mk = info[`head_${id}_mouthKept`];
  const ok = mk == null || mk >= 0.9;
  if (!ok) bad++;
  console.log(`| ${id} | ${mk ?? '-'} | ${info[`head_${id}_neckFound`] ?? '-'} | ${ok ? 'ok' : 'FAIL: lower face cut'} |`);
}
console.log(bad ? `\n${bad} head(s) FAIL` : '\nall heads keep their lower face');
process.exit(bad ? 1 : 0);
