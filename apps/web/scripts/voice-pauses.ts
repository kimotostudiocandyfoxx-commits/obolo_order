/**
 * Client 2026-11-30: the story voice files made before the pause rule (packages/shared/src/voicePause.ts) get it too —
 * every file manifest.json points at (public/story/voices/lines/*.mp3, served from this repository), its long silences
 * cut, in place, for free (ffmpeg on this machine; no voice is made again). The speed is not touched: tempo.json stays
 * true. Left out: KEEP_PAUSES (KIMORIN's hum, the client's own recording). Each file done is written into
 * voices/pauses.json, so a second run does nothing; story-voices.ts marks the new takes it cuts itself.
 *
 *   npx --yes tsx@4.19.2 apps/web/scripts/voice-pauses.ts          # cut, and say what changed
 *   npx --yes tsx@4.19.2 apps/web/scripts/voice-pauses.ts --dry    # only say what would change
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { KEEP_PAUSES, PAUSES_FILE, tightenFile } from './voice-pauses-lib';

const PUB = resolve(__dirname, '../public');
const STORY = join(PUB, 'story');
const DRY = process.argv.includes('--dry');
const json = <T>(p: string, d: T): T => (existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : d);

const manifest = json<Record<string, string>>(join(STORY, 'voices/manifest.json'), {});
const donePath = join(STORY, PAUSES_FILE);
const done = json<Record<string, number>>(donePath, {});
const files = [...new Set(Object.values(manifest))].filter((f) => !done[f] && !KEEP_PAUSES.has(f) && existsSync(join(PUB, f))).sort();

let changed = 0;
let failed = 0;
let saved = 0;
for (const [i, f] of files.entries()) {
  if (DRY) continue;
  const r = tightenFile(join(PUB, f));
  if (!r) {
    failed++;
    console.log(`failed: ${f}`);
    continue;
  }
  done[f] = 1;
  if (r.after < r.before - 0.005) {
    changed++;
    saved += r.before - r.after;
  }
  if ((i + 1) % 100 === 0) {
    console.log(`${i + 1} / ${files.length}`);
    writeFileSync(donePath, JSON.stringify(done));
  }
}
if (!DRY) {
  // only files still in the manifest are remembered (as tempo.json)
  const live = new Set(Object.values(manifest));
  writeFileSync(donePath, JSON.stringify(Object.fromEntries(Object.entries(done).filter(([f]) => live.has(f)))));
}
console.log(
  DRY
    ? `${files.length} line files would be cut (left out: ${KEEP_PAUSES.size} kept as they are, ${Object.keys(done).length} done before)`
    : `${files.length} line files looked at: ${changed} shorter by ${saved.toFixed(1)} s in all, ${failed} failed; left out ${KEEP_PAUSES.size} kept as they are`,
);
if (failed) process.exitCode = 1;
