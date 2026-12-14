// Voice chat intelligibility lab: an automatic score — every clip in design/style-ac/voice/intel/clips is heard by
// ElevenLabs speech-to-text (Scribe, Japanese) and the text is kept next to it (CER is computed in the session).
// Prints only counts, never a key.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) throw new Error('ELEVENLABS_API_KEY missing');
const DIR = process.env.DIR ?? '../../design/style-ac/voice/intel';
const out = existsSync(`${DIR}/stt.json`) ? JSON.parse(readFileSync(`${DIR}/stt.json`, 'utf8')) : {};
let n = 0, secs = 0;
for (const f of readdirSync(`${DIR}/clips`).filter((f) => f.endsWith('.mp3')).sort()) {
  if (out[f]) continue;
  const fd = new FormData();
  fd.append('model_id', 'scribe_v1');
  fd.append('language_code', 'jpn');
  fd.append('tag_audio_events', 'false');
  fd.append('file', new Blob([readFileSync(`${DIR}/clips/${f}`)], { type: 'audio/mpeg' }), f);
  const r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': KEY }, body: fd });
  if (!r.ok) { console.log(`${f}: ${r.status}`); continue; }
  const j = await r.json();
  out[f] = { text: j.text ?? '' };
  n++;
  secs += j.words?.length ? j.words[j.words.length - 1].end ?? 0 : 0;
}
writeFileSync(`${DIR}/stt.json`, JSON.stringify(out, null, 1));
console.log(`heard ${n} clips, about ${Math.round(secs)} s`);
