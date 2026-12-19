// The neck line of a member's head, stored with the head (design/spec/user-head-pipeline.md §3, e2e 2026-12-19).
// The skin-slice finder (qa_head.mjs: the narrowest skin slice below the cheeks) is checked against the eye line measured on the
// clean front view (head_meta.py): on a chibi head the neck sits 1.4-2.1 interoculars below the eyes. When the finder lands
// further down (a hijab drape, locs or a ponytail reaching below the chin: 3 of 14 heads floated) the neck is put at 1.75
// interoculars below the eyes instead. Heights are fractions of the head's height (0 = lowest point), as the lab scene uses.
//   node scripts/head3d/neck.mjs r.glb eyeY eyeFrac   -> {"neckY":0.31,"found":0.16,"d":2.64,"rule":"eye"}
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
export const NECK_D_MAX = 2.2;
export const NECK_D = 1.75;
export function neckRule(found, eyeY, eyeFrac) {
  const d = (eyeY - found) / eyeFrac;
  return d > NECK_D_MAX ? { neckY: +(eyeY - NECK_D * eyeFrac).toFixed(3), found, d: +d.toFixed(2), rule: 'eye' } : { neckY: found, found, d: +d.toFixed(2), rule: 'skin' };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [glb, eyeY, eyeFrac] = process.argv.slice(2);
  const ROOT = resolve(new URL('../..', import.meta.url).pathname);
  const qa = JSON.parse(execFileSync('node', [join(ROOT, 'scripts/planet-mini/qa_head.mjs'), glb], { encoding: 'utf8' }).trim().split('\n').pop());
  console.log(JSON.stringify(neckRule(qa.neckY, Number(eyeY), Number(eyeFrac))));
}
