// ElevenLabs 20 s song test (story side, client 2026-12-11, M-R494): the first 中級 song is 20 s; does a whisper → shout
// (or just one of them) come through? Writes out/*.mp3 and out/results.json. Never prints a key.
import { mkdirSync, writeFileSync } from 'node:fs';

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) throw new Error('ELEVENLABS_API_KEY is not set');
mkdirSync('out', { recursive: true });
const results = [];

async function music(body) {
  const res = await fetch('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128', {
    method: 'POST',
    headers: { 'xi-api-key': KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ model_id: 'music_v1', ...body }),
    signal: AbortSignal.timeout(300_000),
  });
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text().catch(() => '')).slice(0, 240)}`);
  return Buffer.from(await res.arrayBuffer());
}
async function take(file, what, body) {
  const t0 = Date.now();
  try {
    const buf = await music(body);
    writeFileSync(`out/${file}`, buf);
    results.push({ file, what, ok: true, seconds: +((Date.now() - t0) / 1000).toFixed(1), bytes: buf.length });
    console.log(`OK   ${file}  ${what}`);
  } catch (e) {
    results.push({ file, what, ok: false, error: String(e?.message ?? e).slice(0, 300) });
    console.log(`FAIL ${file}  ${what}: ${String(e?.message ?? e).slice(0, 200)}`);
  }
}

// a {bati} lyric about "a place we want to go" (written for this test)
const SOFT = ['ねえ きこえる？ くものむこう', 'ふたりだけの ひみつのまち'];
const LOUD = ['いこうぜ！ そらのはてまで！', 'さけべ！ ぼくらの なつ！'];
const GLOBAL = ['j-pop', 'pop rock', 'anime song', 'female vocal', 'japanese lyrics', '135 bpm', 'catchy'];
const NEG = ['english lyrics', 'slow ballad'];

const plan = (soft, loud) => ({
  composition_plan: {
    positive_global_styles: GLOBAL,
    negative_global_styles: NEG,
    sections: [
      { section_name: 'Verse', positive_local_styles: soft, negative_local_styles: ['shouting', 'loud vocals', 'heavy drums'], duration_ms: 9000, lines: SOFT },
      { section_name: 'Chorus', positive_local_styles: loud, negative_local_styles: ['whisper', 'soft vocals'], duration_ms: 11000, lines: LOUD },
    ],
  },
});

const WHISPER = ['whispered vocals', 'breathy', 'intimate', 'quiet', 'sparse beat'];
const SHOUT = ['shouted vocals', 'yelling', 'powerful', 'loud', 'full band', 'big drums'];

// round 2 (client 2026-12-11): C was the clearest whisper but had no backing — a song needs the band under the whisper
const BAND = ['full band', 'drums', 'bass', 'synths', 'electric guitar', 'instrumental backing throughout'];
const WSING = ['whispered singing', 'breathy whisper vocals', 'soft intimate vocal', 'close-mic vocal'];
const NO_BARE = ['a cappella', 'no instruments', 'vocals only', 'spoken word', 'silence'];
for (let i = 1; i <= 2; i++)
  await take(`E-plan-whisper-with-band-${i}.mp3`, 'composition plan: whispered singing over a full band, 20 s', {
    composition_plan: {
      positive_global_styles: [...GLOBAL, ...BAND],
      negative_global_styles: [...NEG, ...NO_BARE, 'shouting', 'belting'],
      sections: [{ section_name: 'Verse', positive_local_styles: [...WSING, ...BAND], negative_local_styles: [...NO_BARE, 'shouting'], duration_ms: 20000, lines: [...SOFT, ...LOUD] }],
    },
  });
for (let i = 1; i <= 2; i++)
  await take(`F-prompt-whisper-with-band-${i}.mp3`, 'one prompt: upbeat j-pop with drums and bass, the singer whispers the whole song, 20 s', {
    prompt: `Upbeat Japanese pop song, 135 bpm, full band with punchy drums, bass, synths and guitar playing the whole time. The female singer sings every line in a soft, breathy whisper, close to the mic, over the band. Japanese lyrics:\n${[...SOFT, ...LOUD].join('\n')}`,
    music_length_ms: 20000,
  });
for (let i = 1; i <= 2; i++)
  await take(`G-dreampop-whisper-${i}.mp3`, 'a style that suits a whisper: dream pop / bedroom pop with beat, 20 s', {
    composition_plan: {
      positive_global_styles: ['dream pop', 'bedroom pop', 'japanese lyrics', 'female vocal', '135 bpm', 'steady beat', 'drums', 'bass', 'shimmering synths'],
      negative_global_styles: [...NEG, ...NO_BARE, 'shouting'],
      sections: [{ section_name: 'Verse', positive_local_styles: [...WSING, 'beat keeps going'], negative_local_styles: NO_BARE, duration_ms: 20000, lines: [...SOFT, ...LOUD] }],
    },
  });
writeFileSync('out/results.json', JSON.stringify(results, null, 2));
console.log(`${results.filter((r) => r.ok).length}/${results.length} ok`);
