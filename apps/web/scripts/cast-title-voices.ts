/**
 * Client 2026-12-05: copies the cast's further song titles, voiced by the Story voices run
 * (design/story-voices-round56-cast-song-titles.json → public/story/voices/manifest.json), to
 * public/planets/cast/<key>/stitle-<n>.mp3, where castSong() finds them (castSongsMore.json "titleVoice").
 * Run: npx --yes tsx@4.19.2 apps/web/scripts/cast-title-voices.ts (then cast-songs-export.py).
 */
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { voiceKey } from '../lib/story/voice';

const root = join(__dirname, '..', '..', '..');
const pub = join(root, 'apps/web/public');
const speakers = JSON.parse(readFileSync(join(root, 'design/cast/cast-songs/speakers.json'), 'utf8')) as Record<string, string>;
const songs = JSON.parse(readFileSync(join(root, 'design/cast-songs-more.json'), 'utf8')).songs as Record<string, { title: string }[]>;
const manifest = JSON.parse(readFileSync(join(pub, 'story/voices/manifest.json'), 'utf8')) as Record<string, string>;
let copied = 0;
let missing = 0;
for (const [key, list] of Object.entries(songs)) {
  const who = speakers[key];
  if (!who) continue;
  list.forEach((s, i) => {
    const rel = manifest[voiceKey(who, undefined, s.title)];
    const src = rel ? join(pub, rel) : '';
    if (!src || !existsSync(src)) return void missing++;
    copyFileSync(src, join(pub, 'planets/cast', key, `stitle-${i + 2}.mp3`));
    copied++;
  });
}
console.log(`${copied} title voices copied, ${missing} not voiced yet`);
