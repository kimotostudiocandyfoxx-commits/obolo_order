// 半月編 H3/H4 probe (dispatch only): checks the paid ElevenLabs calls the 中級 voice and song use —
// IVC add → eleven_v3 read with a tag → delete (nothing left on the account), and Music: 20 s at 135 BPM from a
// composition plan. Prints sizes, durations and whether the temporary voice is gone. Never prints the key.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const key = process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('no key');
const B = 'https://api.elevenlabs.io';
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
const out = {};

// a sample: three story lines in one voice (the app's own takes, not a person)
const dir = 'apps/web/public/story/voices/lines';
const files = readdirSync(dir).filter((f) => f.endsWith('.mp3')).slice(0, 3);
const form = new FormData();
form.append('name', 'obolo-00000000-0000-4000-8000-000000000000-tmp-' + Date.now().toString(36));
for (const f of files) form.append('files', new Blob([readFileSync(`${dir}/${f}`)], { type: 'audio/mpeg' }), f);
let t = Date.now();
let r = await fetch(`${B}/v1/voices/add`, { method: 'POST', headers: { 'xi-api-key': key }, body: form });
out.add = { status: r.status, ms: Date.now() - t };
const j = r.ok ? await r.json() : { error: (await r.text()).slice(0, 300) };
out.add.body = j.voice_id ? 'voice_id ok' : j;
if (j.voice_id) {
  t = Date.now();
  r = await fetch(`${B}/v1/text-to-speech/${j.voice_id}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text: '[happy] やったね、ハーフムーンまで、あと少し！', model_id: 'eleven_v3', language_code: 'ja', voice_settings: { stability: 0.5, similarity_boost: 0.8 } }),
  });
  out.tts = { status: r.status, ms: Date.now() - t };
  if (r.ok) {
    writeFileSync('/tmp/tts.mp3', Buffer.from(await r.arrayBuffer()));
    out.tts.seconds = dur('/tmp/tts.mp3');
  } else out.tts.error = (await r.text()).slice(0, 300);
  r = await fetch(`${B}/v1/voices/${j.voice_id}`, { method: 'DELETE', headers: { 'xi-api-key': key } });
  out.delete = { status: r.status };
  r = await fetch(`${B}/v2/voices?search=${encodeURIComponent('-tmp-')}&page_size=100&voice_type=personal`, { headers: { 'xi-api-key': key } });
  const left = r.ok ? ((await r.json()).voices ?? []).filter((v) => v.voice_id === j.voice_id).length : 'list failed ' + r.status;
  out.leftOnAccount = left;
}

t = Date.now();
r = await fetch(`${B}/v1/music?output_format=mp3_44100_128`, {
  method: 'POST',
  headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
  body: JSON.stringify({
    model_id: 'music_v1',
    composition_plan: {
      positive_global_styles: ['city pop', 'fast', 'synth and bass', 'night drive', '135 BPM', 'Japanese vocals', 'catchy chorus'],
      negative_global_styles: ['spoken word', 'long intro'],
      sections: [
        { section_name: 'Verse', positive_local_styles: ['soft start'], negative_local_styles: [], duration_ms: 8000, lines: ['ふたりで ひらく ちず', 'まだ しらない そら'] },
        { section_name: 'Chorus', positive_local_styles: ['catchy', 'full band'], negative_local_styles: [], duration_ms: 12000, lines: ['よるの ゆうえんちへ', 'いっしょに いこう'] },
      ],
    },
  }),
});
out.music = { status: r.status, ms: Date.now() - t };
if (r.ok) {
  writeFileSync('/tmp/music.mp3', Buffer.from(await r.arrayBuffer()));
  out.music.seconds = dur('/tmp/music.mp3');
  // a rough tempo: onset autocorrelation with ffmpeg's ebur128 is not a BPM — leave the exact BPM to the ear
} else out.music.error = (await r.text()).slice(0, 400);
console.log(JSON.stringify(out, null, 2));
