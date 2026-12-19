// Regression check of the head seat (packages/shared head3dSeat) on every e2e head: computes the seat on each R head the
// way the job does (seat.mjs) and fails (exit 1) when any head leaves SEAT_LIMITS. --write stores the seats in the lab's
// members.json (what the job stores in look.head3d.fit.seat).
//   node scripts/head3d/seat-check.mjs [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { seatOf } from './seat.mjs';
const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const MJ = join(ROOT, 'apps/web/public/lab/planet-mini/heads/e2e/members.json');
const j = JSON.parse(readFileSync(MJ, 'utf8'));
let bad = 0;
console.log('| head | faceAhead | neckShown | tilt | neckOff | jaw | QA |\n|---|---|---|---|---|---|---|');
for (const id of Object.keys(j.meta).filter((k) => !k.includes('-'))) {
  const m = j.meta[id];
  const r = await seatOf(join(ROOT, `apps/web/public/lab/planet-mini/heads/e2e/${id}/r.glb`), m.neckY);
  if (!r.qa.ok) bad++;
  console.log(`| ${id} | ${r.m.faceAhead} | ${r.m.neckShown} | ${r.m.tilt} | ${r.m.neckOff} | ${r.m.jawFound ? 'found' : 'neck line'} | ${r.qa.ok ? 'ok' : r.qa.fails.join('; ')} |`);
  if (process.argv.includes('--write')) for (const k of [id, `${id}-m`, `${id}-s`]) if (j.meta[k]) j.meta[k].seat = r.seat;
}
if (process.argv.includes('--write')) writeFileSync(MJ, JSON.stringify(j, null, 1));
console.log(`\n${bad ? `${bad} head(s) FAIL` : 'all heads within SEAT_LIMITS'}`);
process.exit(bad ? 1 : 0);
