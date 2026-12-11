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

for (let i = 1; i <= 2; i++) await take(`A-plan-whisper-to-shout-${i}.mp3`, 'composition plan: Verse whisper 9 s → Chorus shout 11 s', plan(WHISPER, SHOUT));
for (let i = 1; i <= 2; i++)
  await take(`B-prompt-tags-whisper-to-shout-${i}.mp3`, 'one prompt with [whisper] / [shout] tags in the lyrics, 20 s', {
    prompt: `${GLOBAL.join(', ')}. 20 seconds. The first half is whispered, the second half is shouted. Lyrics:\n[Verse][whisper]\n${SOFT.join('\n')}\n[Chorus][shout]\n${LOUD.join('\n')}`,
    music_length_ms: 20000,
  });
await take('C-whisper-only.mp3', 'whisper only, 20 s', {
  composition_plan: { positive_global_styles: [...GLOBAL, ...WHISPER], negative_global_styles: [...NEG, 'shouting'], sections: [{ section_name: 'Verse', positive_local_styles: WHISPER, negative_local_styles: ['shouting'], duration_ms: 20000, lines: [...SOFT, ...LOUD] }] },
});
await take('D-shout-only.mp3', 'shout only, 20 s', {
  composition_plan: { positive_global_styles: [...GLOBAL, ...SHOUT], negative_global_styles: [...NEG, 'whisper'], sections: [{ section_name: 'Chorus', positive_local_styles: SHOUT, negative_local_styles: ['whisper'], duration_ms: 20000, lines: [...SOFT, ...LOUD] }] },
});
writeFileSync('out/results.json', JSON.stringify(results, null, 2));
console.log(`${results.filter((r) => r.ok).length}/${results.length} ok`);
