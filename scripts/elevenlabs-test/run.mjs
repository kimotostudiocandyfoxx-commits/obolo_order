// ElevenLabs listening test (client 2026-12-08). Makes the same lines / songs / effects on ElevenLabs and on what the
// app uses now (Fish Audio, Gemini TTS on Runware, MiniMax Music 2.6 on Runware) into out/, with out/results.json
// (seconds, characters, credits, errors). Never prints a key. Each take is on its own: one failing does not stop the rest.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const EL = 'https://api.elevenlabs.io';
const KEY = process.env.ELEVENLABS_API_KEY;
const FISH = process.env.FISH_API_KEY;
const RW = process.env.RUNWARE_API_KEY;
const OUT = 'out';
mkdirSync(OUT, { recursive: true });
const results = [];
const voicesMade = {};

const save = (name, buf) => writeFileSync(`${OUT}/${name}`, buf);
async function take(file, what, fn) {
  const t0 = Date.now();
  try {
    const r = await fn();
    const ms = Date.now() - t0;
    if (r?.buf) save(file, r.buf);
    results.push({ file, what, ok: true, seconds: +(ms / 1000).toFixed(1), ...(r?.meta ?? {}) });
    console.log(`OK   ${file}  ${(ms / 1000).toFixed(1)}s  ${what}`);
    return r;
  } catch (e) {
    const ms = Date.now() - t0;
    results.push({ file, what, ok: false, seconds: +(ms / 1000).toFixed(1), error: String(e?.message ?? e).slice(0, 300) });
    console.log(`FAIL ${file}  ${(ms / 1000).toFixed(1)}s  ${what}: ${String(e?.message ?? e).slice(0, 200)}`);
    return null;
  }
}

async function el(path, { method = 'POST', json, form, query = '', raw = false } = {}) {
  const res = await fetch(`${EL}${path}${query}`, {
    method,
    headers: { 'xi-api-key': KEY, ...(json ? { 'content-type': 'application/json' } : {}) },
    body: json ? JSON.stringify(json) : form,
    signal: AbortSignal.timeout(300_000),
  });
  if (!res.ok) throw new Error(`${method} ${path} ${res.status}: ${(await res.text().catch(() => '')).slice(0, 240)}`);
  if (raw) return { buf: Buffer.from(await res.arrayBuffer()), headers: res.headers };
  return res.json();
}
const fileBlob = (buf, name, type = 'audio/mpeg') => new File([buf], name, { type });

// ---------- lines ----------
const KORORIN = [
  { id: 'k1', ja: 'やっほー！ぼく、サーぽん！きょうも いっしょに あそぼうね！', tag: '[excited] やっほー！ぼく、サーぽん！[laughs] きょうも いっしょに あそぼうね！' },
  { id: 'k2', ja: 'きたきたー！このビート、さいこうに アガるぅ！', tag: '[shouting] きたきたー！[excited] このビート、さいこうに アガるぅ！' },
  { id: 'k3', ja: 'えへへ…ほめられると、ちょっと てれちゃうな。', tag: '[laughs softly] えへへ… [whispers] ほめられると、ちょっと てれちゃうな。' },
  { id: 'k4', ja: 'えっ、うそ！？ぼくの きょくが ほしに とどいたの！？', tag: '[gasps] えっ、うそ！？ [excited] ぼくの きょくが ほしに とどいたの！？' },
];
const BATI = [
  { id: 'b1', ja: 'おかえり！きょうは どの ほしで あそぶ？', tag: '[cheerfully] おかえり！きょうは どの ほしで あそぶ？' },
  { id: 'b2', ja: 'いいね、その きぶん！じゃあ ちょっと チルな きょくに かえてみるね。', tag: '[warmly] いいね、その きぶん！[softly] じゃあ ちょっと チルな きょくに かえてみるね。' },
];
const HYPE = { id: 'h1', ja: 'さあ ラストラップ！トップは ウニまる、そのすぐ うしろに えびすけ！ゴールは もうすぐだー！', tag: '[shouting] さあ ラストラップ！[excited] トップは ウニまる、そのすぐ うしろに えびすけ！[shouting] ゴールは もうすぐだー！' };
const MULTI = { en: "Hey hey! I'm Sa-pon! Let's play together today!", es: '¡Hola, hola! ¡Soy Sa-pon! ¡Juguemos juntos hoy!' };
const ACAPELLA = ['コロリン ころりん まわるよ', 'ほしの うみを わたるよ', 'キミの こえが きこえる', 'いっしょに うたおう'];

const SONG_BRIEF_EN = 'Bright, fast J-pop anime opening theme (anison), female vocal, 160 BPM, sparkling synths and electric guitar, big uplifting chorus';
const SONG_BRIEF_JA = '明るく疾走感のあるアニソン（アニメのオープニング）、女性ボーカル、BPM160、キラキラしたシンセとエレキギター、サビで大きく盛り上がる';
const LYRICS = {
  verse: ['夜空にひかる レコードの星', 'まわれまわれ 僕らのリズム'],
  pre: ['とどけ とどけ この声よ'],
  chorus: ['コロリン ころがれ 宇宙のはてまで', 'キミと奏でる 未来のメロディ'],
};
const LYRICS_TEXT = [...LYRICS.verse, ...LYRICS.pre, ...LYRICS.chorus].join('\n');

// ---------- current app voices (Fish / Gemini TTS on Runware) ----------
const sv = JSON.parse(readFileSync('design/story-voices.json', 'utf8'));
const FISH_SAPON = sv?.chosen?.['サーぽん']?.model ?? sv?.chosen?.['サーぽん'];
const FISH_KIMORIN = sv?.chosen?.KIMORIN?.model ?? sv?.chosen?.KIMORIN;
const fishRef = (v) => (typeof v === 'string' ? v : v?.model);

async function fishTts(text, ref) {
  const res = await fetch('https://api.fish.audio/v1/tts', {
    method: 'POST',
    headers: { authorization: `Bearer ${FISH}`, 'content-type': 'application/json', model: 's2.1-pro' },
    body: JSON.stringify({ text, reference_id: fishRef(ref), format: 'mp3', mp3_bitrate: 128, latency: 'normal', normalize: true }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`fish ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return { buf: Buffer.from(await res.arrayBuffer()), meta: { model: 'fish s2.1-pro', bytes: Buffer.byteLength(text) } };
}

async function runwareTask(task, timeoutMs = 600_000) {
  const post = (body) => fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${RW}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000) }).then((r) => r.json());
  let j = await post([task]);
  if (j.errors?.length) throw new Error(`runware ${JSON.stringify(j.errors).slice(0, 240)}`);
  let d = j.data?.find((x) => x.taskUUID === task.taskUUID);
  const until = Date.now() + timeoutMs;
  while (!(d?.audioURL || d?.audioBase64Data) && Date.now() < until) {
    await new Promise((ok) => setTimeout(ok, 4000));
    j = await post([{ taskType: 'getResponse', taskUUID: task.taskUUID }]);
    if (j.errors?.length) throw new Error(`runware ${JSON.stringify(j.errors).slice(0, 240)}`);
    d = j.data?.find((x) => x.taskUUID === task.taskUUID) ?? d;
    if (d?.status === 'error') throw new Error(`runware ${JSON.stringify(d).slice(0, 240)}`);
  }
  if (!d?.audioURL && !d?.audioBase64Data) throw new Error('runware: no audio');
  const buf = d.audioBase64Data ? Buffer.from(d.audioBase64Data, 'base64') : Buffer.from(await (await fetch(d.audioURL)).arrayBuffer());
  return { buf, meta: { model: task.model, usd: d.cost } };
}
const geminiTts = (text) => runwareTask({ taskType: 'audioInference', taskUUID: randomUUID(), model: 'google:gemini@3.8-flash-tts', speech: { text }, outputType: 'URL', outputFormat: 'MP3', includeCost: true }, 120_000);

// ---------- ElevenLabs helpers ----------
const tts = (voiceId, text, model, extra = {}) =>
  el(`/v1/text-to-speech/${voiceId}`, { json: { text, model_id: model, ...extra }, query: '?output_format=mp3_44100_128', raw: true }).then((r) => ({
    buf: r.buf,
    meta: { model, chars: [...text].length, charCost: r.headers.get('character-cost') ?? r.headers.get('x-character-count') ?? undefined },
  }));

async function designVoice(name, description, sampleText) {
  let d;
  for (const model of ['eleven_ttv_v3', 'eleven_multilingual_ttv_v2']) {
    try {
      d = await el('/v1/text-to-voice/design', { json: { voice_description: description, model_id: model, text: sampleText } });
      d.model = model;
      break;
    } catch (e) {
      if (model === 'eleven_multilingual_ttv_v2') throw e;
    }
  }
  const p = d.previews?.[0];
  if (!p) throw new Error('no preview');
  d.previews.forEach((pv, i) => pv.audio_base_64 && save(`0-design-${name}-preview${i + 1}.mp3`, Buffer.from(pv.audio_base_64, 'base64')));
  let v;
  try {
    v = await el('/v1/text-to-voice', { json: { voice_name: `obolo-test-${name}`, voice_description: description, generated_voice_id: p.generated_voice_id } });
  } catch {
    v = await el('/v1/text-to-voice/create-voice-from-preview', { json: { voice_name: `obolo-test-${name}`, voice_description: description, generated_voice_id: p.generated_voice_id } });
  }
  voicesMade[name] = { voice_id: v.voice_id, design_model: d.model };
  return v.voice_id;
}

async function music(body) {
  const r = await el('/v1/music', { json: body, query: '?output_format=mp3_44100_128', raw: true });
  return { buf: r.buf, meta: { model: body.model_id ?? 'music_v1', ms: body.music_length_ms } };
}

// ---------- run ----------
const sub0 = await el('/v1/user/subscription', { method: 'GET' }).catch((e) => ({ error: String(e) }));
const models = await el('/v1/models', { method: 'GET' }).catch(() => []);
const modelIds = Array.isArray(models) ? models.map((m) => m.model_id) : [];
console.log('models:', modelIds.join(', '));
const V4 = modelIds.find((m) => /v4/.test(m) && !/turbo|flash|sts|ttv|music/.test(m));

// voices
const SAMPLE_KORORIN = 'やっほー！ぼくはコロリン、うちゅうの ほしを ころころ ころがって たびしてるんだ。きょうは どの ほしに いこうかな？いっしょに うたって、おどって、たのしい きょくを たくさん きこうね！ほしの ひかりも、うみの おとも、ぜんぶ ぼくたちの ステージだよ。さあ、しゅっぱつしよう！';
const SAMPLE_BATI = 'おかえり！きょうも いっしょに うちゅうを たびしよう。きいてみたい きょくや、いってみたい ほしが あったら、なんでも ぼくに はなしてね。ぼくが まほうで つれていくよ！つかれたら ゆっくり チルな きょくを ながそうね。きょうは どんな きぶんかな？たのしみだね！';
const kA = await take('0-design-kororinA.json', 'Voice Design: kororin A', async () => ({ meta: { voice: await designVoice('kororinA', 'A very cute, bubbly, high-pitched anime mascot voice for a small round fluffy creature character. Playful, sweet and energetic, speaks Japanese with a cheerful sing-song lilt, like a Japanese anime mascot. Clear studio quality.', SAMPLE_KORORIN) } }));
const kB = await take('0-design-kororinB.json', 'Voice Design: kororin B', async () => ({ meta: { voice: await designVoice('kororinB', 'An energetic, slightly mischievous, boyish anime sidekick voice for a cute small creature. Bright, punchy and expressive, fast Japanese delivery with lots of excitement, like a lively Japanese anime comic-relief mascot. Clear studio quality.', SAMPLE_KORORIN) } }));
const bt = await take('0-design-bati.json', 'Voice Design: Bati', async () => ({ meta: { voice: await designVoice('bati', 'A warm, friendly and playful fairy companion voice, youthful and gender-neutral, gentle but lively, speaks Japanese clearly with a kind smile in the voice, like a helpful magical partner in a Japanese anime. Clear studio quality.', SAMPLE_BATI) } }));
// Voice Design needs a paid plan: then fall back to ElevenLabs' ready-made voices, picked by their labels
let premade = [];
if (!voicesMade.kororinA || !voicesMade.bati) {
  const all = await el('/v1/voices', { method: 'GET' }).catch(() => null);
  premade = (all?.voices ?? []).filter((v) => v.category === 'premade' || v.category === 'default' || !v.category);
}
const lab = (v) => Object.values(v.labels ?? {}).join(' ').toLowerCase() + ' ' + (v.description ?? '').toLowerCase();
const pick = (want, not = []) => {
  const score = (v) => want.reduce((s, w) => s + (lab(v).includes(w) ? 1 : 0), 0);
  const pool = premade.filter((v) => !not.includes(v.voice_id));
  return pool.sort((a, b) => score(b) - score(a))[0];
};
const fbKororin = premade.length ? pick(['female', 'young', 'cheerful', 'playful', 'bright', 'cute', 'energetic']) : null;
const fbBati = premade.length ? pick(['friendly', 'warm', 'young', 'gentle', 'kind', 'female'], [fbKororin?.voice_id]) : null;
const fbHype = premade.length ? pick(['energetic', 'excited', 'young', 'upbeat', 'confident', 'male'], [fbKororin?.voice_id, fbBati?.voice_id]) : null;
for (const [k, v] of [['kororin (ready-made)', fbKororin], ['bati (ready-made)', fbBati], ['hype (ready-made)', fbHype]]) if (v) voicesMade[k] = { voice_id: v.voice_id, name: v.name, labels: v.labels };
const VA = voicesMade.kororinA?.voice_id ?? fbKororin?.voice_id;
const VB = voicesMade.kororinB?.voice_id ?? fbHype?.voice_id ?? VA;
const VBATI = voicesMade.bati?.voice_id ?? fbBati?.voice_id ?? VA;
// on the free plan (no Voice Design) only the voices are new: the songs, MiniMax and the effects were made in run 48038084258
const VOICES_ONLY = !voicesMade.kororinA;
console.log(`voices: kororin ${fbKororin?.name ?? 'designed'} · bati ${fbBati?.name ?? 'designed'} · hype ${fbHype?.name ?? 'designed'}`);

// 1. TTS
for (const l of KORORIN) {
  const v = l.id === 'k2' || l.id === 'k4' ? VB : VA;
  if (FISH && FISH_SAPON) await take(`1-${l.id}-a-fish.mp3`, `kororin ${l.id} Fish (サーぽん voice, app now)`, () => fishTts(l.ja, FISH_SAPON));
  if (v) {
    await take(`1-${l.id}-b-flash.mp3`, `kororin ${l.id} ElevenLabs Flash v2.5`, () => tts(v, l.ja, 'eleven_flash_v2_5', { language_code: 'ja' }));
    await take(`1-${l.id}-c-v3.mp3`, `kororin ${l.id} ElevenLabs v3 + tags`, () => tts(v, l.tag, 'eleven_v3'));
    if (V4) await take(`1-${l.id}-d-${V4}.mp3`, `kororin ${l.id} ElevenLabs ${V4} + tags`, () => tts(v, l.tag, V4));
  }
}
for (const l of BATI) {
  if (RW) await take(`1-${l.id}-a-gemini.mp3`, `Bati ${l.id} Gemini TTS on Runware (app now)`, () => geminiTts(l.ja));
  if (VBATI) {
    await take(`1-${l.id}-b-flash.mp3`, `Bati ${l.id} ElevenLabs Flash v2.5`, () => tts(VBATI, l.ja, 'eleven_flash_v2_5', { language_code: 'ja' }));
    await take(`1-${l.id}-c-v3.mp3`, `Bati ${l.id} ElevenLabs v3 + tags`, () => tts(VBATI, l.tag, 'eleven_v3'));
    if (V4) await take(`1-${l.id}-d-${V4}.mp3`, `Bati ${l.id} ElevenLabs ${V4} + tags`, () => tts(VBATI, l.tag, V4));
  }
}
if (FISH && FISH_KIMORIN) await take('1-h1-a-fish.mp3', 'race hype Fish (KIMORIN voice)', () => fishTts(HYPE.ja, FISH_KIMORIN));
if (VB) {
  await take('1-h1-b-flash.mp3', 'race hype ElevenLabs Flash v2.5', () => tts(VB, HYPE.ja, 'eleven_flash_v2_5', { language_code: 'ja' }));
  await take('1-h1-c-v3.mp3', 'race hype ElevenLabs v3 + tags', () => tts(VB, HYPE.tag, 'eleven_v3'));
  if (V4) await take(`1-h1-d-${V4}.mp3`, `race hype ElevenLabs ${V4} + tags`, () => tts(VB, HYPE.tag, V4));
}
if (VA) {
  await take('1-k1-e-english-v3.mp3', 'kororin A in English (same voice, v3)', () => tts(VA, `[excited] ${MULTI.en}`, 'eleven_v3'));
  await take('1-k1-f-spanish-v3.mp3', 'kororin A in Spanish (same voice, v3)', () => tts(VA, `[excited] ${MULTI.es}`, 'eleven_v3'));
  await take('1-k1-g-english-flash.mp3', 'kororin A in English (same voice, Flash)', () => tts(VA, MULTI.en, 'eleven_flash_v2_5', { language_code: 'en' }));
}

// 2. a cappella
if (VA) {
  const sung = ACAPELLA.map((l) => `♪ ${l} ♪`).join('\n');
  for (let i = 1; i <= 3; i++) await take(`2-acapella-a-v3-tags-take${i}.mp3`, `a cappella with v3 [sings] tags, take ${i}`, () => tts(VA, `[sings] ${sung}`, 'eleven_v3'));
  if (V4) await take(`2-acapella-b-${V4}-tags.mp3`, `a cappella with ${V4} [sings] tags`, () => tts(VA, `[sings] ${sung}`, V4));
}
if (!VOICES_ONLY) await take('2-acapella-c-eleven-music.mp3', 'a cappella with Eleven Music (vocals only)', () =>
  music({
    model_id: 'music_v1',
    composition_plan: {
      positive_global_styles: ['a cappella', 'solo cute female voice only', 'no instruments', 'no drums', 'japanese', 'playful anime mascot song', 'clear dry vocal'],
      negative_global_styles: ['instruments', 'drums', 'bass', 'synth', 'guitar', 'piano', 'reverb heavy'],
      sections: [{ section_name: 'Verse', positive_local_styles: ['a cappella', 'sweet'], negative_local_styles: ['instruments'], duration_ms: 24000, lines: ACAPELLA }],
    },
  }),
);

// 3. advanced song
const elSong = VOICES_ONLY ? null : await take('3-anison-a-eleven-music.mp3', 'anison ~60 s with vocals, Eleven Music', () =>
  music({
    model_id: 'music_v1',
    composition_plan: {
      positive_global_styles: ['j-pop', 'anime opening theme', 'anison', 'female vocal', 'japanese lyrics', '160 bpm', 'sparkling synths', 'electric guitar', 'uplifting'],
      negative_global_styles: ['lo-fi', 'slow', 'english lyrics'],
      sections: [
        { section_name: 'Intro', positive_local_styles: ['guitar riff', 'synth sparkle'], negative_local_styles: [], duration_ms: 6000, lines: [] },
        { section_name: 'Verse', positive_local_styles: ['driving'], negative_local_styles: [], duration_ms: 16000, lines: LYRICS.verse },
        { section_name: 'Pre-Chorus', positive_local_styles: ['build up'], negative_local_styles: [], duration_ms: 10000, lines: LYRICS.pre },
        { section_name: 'Chorus', positive_local_styles: ['big', 'anthemic'], negative_local_styles: [], duration_ms: 20000, lines: LYRICS.chorus },
        { section_name: 'Outro', positive_local_styles: ['guitar'], negative_local_styles: [], duration_ms: 8000, lines: [] },
      ],
    },
  }),
);
if (!VOICES_ONLY) await take('3-beat-a-eleven-music.mp3', 'instrumental beat ~45 s, Eleven Music', () => music({ model_id: 'music_v1', prompt: `${SONG_BRIEF_EN}. Instrumental only.`, music_length_ms: 45000, force_instrumental: true }));
if (RW && !VOICES_ONLY) {
  const mm = (lyrics) => ({ taskType: 'audioInference', taskUUID: randomUUID(), model: 'minimax:music@2.6', positivePrompt: SONG_BRIEF_EN, outputFormat: 'MP3', outputType: 'URL', includeCost: true, deliveryMethod: 'async', settings: { lyrics } });
  await take('3-anison-b-minimax.mp3', 'anison with vocals, MiniMax Music 2.6 on Runware (app 上級魔法 now)', () => runwareTask(mm(`[Intro]\n[Verse]\n${LYRICS.verse.join('\n')}\n[Pre Chorus]\n${LYRICS.pre.join('\n')}\n[Chorus]\n${LYRICS.chorus.join('\n')}\n[Outro]`)));
  await take('3-beat-b-minimax.mp3', 'instrumental, MiniMax Music 2.6 on Runware', () => runwareTask({ ...mm('[Intro]\n[Inst]\n[Inst]\n[Outro]'), positivePrompt: `${SONG_BRIEF_EN}. Instrumental only, no vocals.` }));
}

// 4. voice change: isolate the vocal of the Eleven Music song, then speech-to-speech into a kororin and a neutral voice
if (elSong?.buf) {
  const iso = await take('4-vocal-isolated.mp3', 'audio isolation of the Eleven Music song (vocals only)', async () => {
    const f = new FormData();
    f.append('audio', fileBlob(elSong.buf, 'song.mp3'));
    return el('/v1/audio-isolation', { form: f, raw: true });
  });
  let neutral;
  const all = await el('/v1/voices', { method: 'GET' }).catch(() => null);
  neutral = all?.voices?.find((v) => v.category === 'premade')?.voice_id;
  const sts = (voice, src) => {
    const f = new FormData();
    f.append('audio', fileBlob(src, 'vocal.mp3'));
    f.append('model_id', 'eleven_multilingual_sts_v2');
    f.append('remove_background_noise', 'false');
    return el(`/v1/speech-to-speech/${voice}`, { form: f, query: '?output_format=mp3_44100_128', raw: true });
  };
  if (iso?.buf && VA) await take('4-vocal-to-kororinA.mp3', 'vocal → kororin A voice (speech to speech)', () => sts(VA, iso.buf));
  if (iso?.buf && neutral) await take('4-vocal-to-neutral-user.mp3', 'vocal → a neutral premade voice (stand-in for a user voice)', () => sts(neutral, iso.buf));
  // stems for a remix, if the API offers them
  await take('4-stems.zip', 'music stem separation (for remixing the new voice over the instrumental)', async () => {
    const f = new FormData();
    f.append('file', fileBlob(elSong.buf, 'song.mp3'));
    return el('/v1/music/stem-separation', { form: f, raw: true });
  });
  // 6. forced alignment of the lyrics on the isolated vocal
  if (iso?.buf) {
    await take('6-alignment.json', 'forced alignment of the lyrics', async () => {
      const f = new FormData();
      f.append('file', fileBlob(iso.buf, 'vocal.mp3'));
      f.append('text', LYRICS_TEXT);
      const j = await el('/v1/forced-alignment', { form: f });
      // line timings from the word timings
      const words = j.words ?? [];
      const lines = [];
      let wi = 0;
      for (const line of LYRICS_TEXT.split('\n')) {
        const want = line.replace(/\s/g, '');
        let got = '';
        let start = null;
        let end = null;
        while (wi < words.length && got.length < want.length) {
          const w = words[wi++];
          const t = (w.text ?? '').replace(/\s/g, '');
          if (!t) continue;
          start ??= w.start;
          end = w.end;
          got += t;
        }
        lines.push({ line, start, end });
      }
      return { buf: Buffer.from(JSON.stringify({ lines, loss: j.loss }, null, 2)), meta: { lines } };
    });
  }
}

// 5. sound effects
const SFX = [
  ['5-sfx-record-scratch.mp3', 'DJ vinyl record scratch, short, crisp, two quick back-and-forth scratches', 1.5],
  ['5-sfx-magic-sparkle.mp3', 'magical sparkle chime, twinkling fairy dust shimmer rising, bright and cute', 2],
  ['5-sfx-kart-boost.mp3', 'cartoon go-kart speed boost whoosh with a short turbo rev, playful', 1.5],
  ['5-sfx-gacha-pop.mp3', 'plastic gacha capsule popping open with a cheerful pop and a tiny sparkle', 1],
  ['5-sfx-sonar-ping.mp3', 'submarine sonar ping underwater, soft echoing tail, gentle', 2.5],
  ['5-sfx-page-turn.mp3', 'turning a single page of an old hardcover book, soft paper rustle, close', 1.2],
];
if (!VOICES_ONLY) for (const [file, text, sec] of SFX) await take(file, `sound effect: ${text}`, () => el('/v1/sound-generation', { json: { text, duration_seconds: sec, prompt_influence: 0.5 }, raw: true }));

const sub1 = await el('/v1/user/subscription', { method: 'GET' }).catch((e) => ({ error: String(e) }));
const credits = sub0?.character_count != null && sub1?.character_count != null ? sub1.character_count - sub0.character_count : null;
const summary = { credits_used: credits, credits_left: sub1?.character_limit != null ? sub1.character_limit - sub1.character_count : null, tier: sub1?.tier, models: modelIds, v4: V4 ?? null, voices: voicesMade, results };
writeFileSync(`${OUT}/results.json`, JSON.stringify(summary, null, 2));
console.log(`credits used: ${credits} · tier ${sub1?.tier} · ok ${results.filter((r) => r.ok).length}/${results.length}`);
