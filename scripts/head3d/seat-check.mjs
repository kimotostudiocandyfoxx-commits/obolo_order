// Regression check of the head seat (packages/shared head3dSeat) on every e2e head: computes the seat on each R head the
// way the job does (seat.mjs) and fails (exit 1) when any head leaves SEAT_LIMITS. --write stores the seats in the lab's
// members.json (what the job stores in look.head3d.fit.seat).
//   node scripts/head3d/seat-check.mjs [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { measureOf, seatCheck } from './seat.mjs';
const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const MJ = join(ROOT, 'apps/web/public/lab/planet-mini/heads/e2e/members.json');
const j = JSON.parse(readFileSync(MJ, 'utf8'));
let bad = 0;
console.log('| head | eye line | nose over chest | chin above collar | chin lift | collar clearance | rim push | jaw clamped | QA |\n|---|---|---|---|---|---|---|---|---|');
for (const id of Object.keys(j.meta).filter((k) => !k.includes('-'))) {
  const m = j.meta[id];
  const eyes = { eyeY: m.eyeY, eyeFrac: m.eyeFrac };
  const measure = await measureOf(join(ROOT, `apps/web/public/lab/planet-mini/heads/e2e/${id}/r.glb`), m.neckY, eyes);
  const r = await seatCheck(measure, eyes);
  if (!r.ok) bad++;
  console.log(`| ${id} | ${r.eyeH} | ${r.faceOverChest} | ${r.chinGap} | ${r.chinRaise} | ${r.rimClear} | ${r.rimPush} | ${r.jawClamped ? 'yes' : 'no'} | ${r.ok ? 'ok' : r.fails.join('; ')} |`);
  if (process.argv.includes('--write')) for (const k of [id, `${id}-m`, `${id}-s`]) if (j.meta[k]) j.meta[k].measure = measure;
}
if (process.argv.includes('--write')) writeFileSync(MJ, JSON.stringify(j, null, 1));
console.log(`\n${bad ? `${bad} head(s) FAIL` : 'all heads within SEAT_LIMITS'}`);
process.exit(bad ? 1 : 0);
