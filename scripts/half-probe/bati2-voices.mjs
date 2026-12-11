// 半月編 {bati2} voice candidates, round 2 (client 2026-12-11: round 1's ElevenLabs voice-actor voices sounded "かなり人間っぽい").
// {bati2} is a magical creature born from an egg — the same family as {bati} (a cute anime mascot voice, 1.3×), a little
// more grown-up. 4 winter + 4 summer, one per direction (cute / cool / mysterious / energetic):
//   ElevenLabs Voice Design (text → voice) → the voice kept on the account (named obolo-bati2-cand-…) → the two lines
//   read with eleven_v3 → a light non-human finish with ffmpeg (rubberband pitch/formant, a faint shimmer).
// Dispatch only (.github/workflows/half-bati2-voices.yml); the outputs go up as an artifact. Never prints the key.
// The kept voices' ids are written to out/voices.json so the client's pick can be wired in; candidates not chosen are
// deleted later (scripts/half-probe/bati2-voices.mjs --delete-except <id>).
// client 2026-12-11: ALL EIGHT ARE KEPT — each {bati2} gets the one of its season that fits its look (packages/shared
// bati2Voice.ts; apps/web/scripts/story-voices.ts makes every {bati2} line in the eight). Never run --delete-except now.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

const key = process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('no key');
const B = 'https://api.elevenlabs.io';
const H = { 'xi-api-key': key, 'content-type': 'application/json' };
const OUT = 'out';
mkdirSync(`${OUT}/raw`, { recursive: true });

const PREFIX = 'obolo-bati2-cand-';

// --delete-except id1,id2: remove every candidate voice but these
const del = process.argv.indexOf('--delete-except');
if (del > 0) {
  const keep = new Set((process.argv[del + 1] ?? '').split(',').filter(Boolean));
  const r = await fetch(`${B}/v2/voices?search=${encodeURIComponent(PREFIX)}&page_size=100&voice_type=personal`, { headers: H });
  const vs = r.ok ? (await r.json()).voices ?? [] : [];
  for (const v of vs) if (v.name?.startsWith(PREFIX) && !keep.has(v.voice_id)) {
    const d = await fetch(`${B}/v1/voices/${v.voice_id}`, { method: 'DELETE', headers: H });
    console.log('deleted', v.name, d.status);
  }
  process.exit(0);
}

const NOT_HUMAN =
  'A small fantasy mascot creature, NOT a human: a magical partner creature born from an egg, like an anime mascot companion. Youthful and androgynous, a little more mature and dignified than a baby mascot. Speaks natural Japanese.';
const CANDS = [
  { id: 'winter-1-cute', season: 'winter', desc: `${NOT_HUMAN} Born from a winter egg. Cute: soft, clear, slightly high voice with a gentle airy sparkle, kind and sweet, calm pace.` },
  { id: 'winter-2-cool', season: 'winter', desc: `${NOT_HUMAN} Born from a winter egg. Cool: composed, crystal-clear and crisp like ice, quiet confidence, slightly lower for a mascot but still small and magical.` },
  { id: 'winter-3-mystic', season: 'winter', desc: `${NOT_HUMAN} Born from a winter egg. Mysterious: ethereal and dreamy like starlight on snow, slightly breathy edges, calm and slow, a hint of wonder.` },
  { id: 'winter-4-genki', season: 'winter', desc: `${NOT_HUMAN} Born from a winter egg. Energetic: lively, bright and crisp like frost in the sun, playful and bouncy, quick pace.` },
  { id: 'summer-1-cute', season: 'summer', desc: `${NOT_HUMAN} Born from a summer egg. Cute: warm, round and sunny voice, sweet and cheerful, a little sparkle, friendly.` },
  { id: 'summer-2-cool', season: 'summer', desc: `${NOT_HUMAN} Born from a summer egg. Cool: confident like a small hero, warm but clear and bold, relaxed and cool-headed.` },
  { id: 'summer-3-mystic', season: 'summer', desc: `${NOT_HUMAN} Born from a summer egg. Mysterious: dreamy like heat haze and fireflies, warm, slightly breathy, a mischievous smile in the voice.` },
  { id: 'summer-4-genki', season: 'summer', desc: `${NOT_HUMAN} Born from a summer egg. Energetic: bursting with energy and sparkle like midsummer sun, loud, cheerful, bouncy.` },
];
const LINE = {
  winter: '……やあ。待たせたね。僕の名前は、ルカ。……これから、よろしく。……いいね。',
  summer: 'やあ！　待たせたね！　僕の名前は、ルカ！　これから、よろしく！　最高！',
};
// {bati}: 「なんか、ワープ、できそうな気がする！」 (its story take) → {bati2} answers
const REPLY = { winter: '……ふふ。せんぱいなら、きっと、できるよ。', summer: 'いいね、せんぱい！　いっしょに、行こう！' };
// Voice Design wants 100+ characters of sample text (Japanese counts per character; keep well over)
const DESIGN_TEXT = {
  winter: `${LINE.winter}雪の夜は、星がよく見えるんだ。せんぱいと一緒に、月の神殿で、魔法をひとつずつ覚えていこう。僕も、がんばるよ。冷たい風の中でも、せんぱいのとなりなら、ちっとも寒くない。さあ、行こうか。`,
  summer: `${LINE.summer}太陽の下だと、なんだって楽しくなるね！　せんぱいと一緒に、月の神殿で、魔法をどんどん覚えていこう！　僕も、がんばる！　まぶしい光の中で、せんぱいと一緒なら、なんだってできる気がするよ！　さあ、行こう！`,
};

// a light non-human finish: up ~1.5–2.5 semitones with the formants moved too (a smaller creature), a faint shimmer
const FINISH = {
  winter: 'rubberband=pitch=1.12:formant=shifted,aecho=0.8:0.6:38|71:0.18|0.10,chorus=0.7:0.85:40:0.25:0.3:2,highshelf=f=7000:g=2,atempo=1.08',
  summer: 'rubberband=pitch=1.10:formant=shifted,chorus=0.75:0.85:30:0.3:0.35:1.6,aecho=0.85:0.5:24:0.08,lowshelf=f=220:g=1.5,atempo=1.08',
};

const cost = { designChars: 0, ttsChars: 0 };
const voices = {};
const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());

async function tts(voiceId, text, file) {
  for (const model of ['eleven_v3', 'eleven_multilingual_v2']) {
    const r = await fetch(`${B}/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { ...H, accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: model, language_code: 'ja', voice_settings: { stability: 0.5, similarity_boost: 0.8 } }),
    });
    if (r.ok) {
      cost.ttsChars += text.length;
      writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      return model;
    }
    console.log('tts', model, r.status, (await r.text()).slice(0, 200));
  }
  throw new Error('tts failed');
}

const batiTake = 'apps/web/public/story/voices/lines/h3ax9wpb4nfi.mp3';
for (const c of CANDS) {
  const r = await fetch(`${B}/v1/text-to-voice/design`, {
    method: 'POST',
    headers: H,
    body: JSON.stringify({ voice_description: c.desc, model_id: 'eleven_ttv_v3', text: DESIGN_TEXT[c.season], guidance_scale: 5, loudness: 0.5 }),
  });
  if (!r.ok) {
    console.log('design', c.id, r.status, (await r.text()).slice(0, 300));
    continue;
  }
  cost.designChars += DESIGN_TEXT[c.season].length;
  const j = await r.json();
  const p = (j.previews ?? [])[0];
  if (!p) continue;
  const mk = await fetch(`${B}/v1/text-to-voice`, {
    method: 'POST',
    headers: H,
    body: JSON.stringify({ voice_name: PREFIX + c.id, voice_description: c.desc, generated_voice_id: p.generated_voice_id }),
  });
  if (!mk.ok) {
    console.log('create', c.id, mk.status, (await mk.text()).slice(0, 300));
    continue;
  }
  const v = await mk.json();
  voices[c.id] = { voice_id: v.voice_id, description: c.desc };
  const raw = `${OUT}/raw/${c.id}.mp3`;
  voices[c.id].model = await tts(v.voice_id, LINE[c.season], raw);
  ff(['-i', raw, '-af', FINISH[c.season], '-ar', '44100', '-b:a', '160k', `${OUT}/${c.id}.mp3`]);
  const rawR = `${OUT}/raw/reply-${c.id}.mp3`;
  await tts(v.voice_id, REPLY[c.season], rawR);
  ff(['-i', rawR, '-af', FINISH[c.season], '-ar', '44100', `${OUT}/raw/reply-${c.id}-fx.mp3`]);
  if (existsSync(batiTake))
    ff(['-i', batiTake, '-f', 'lavfi', '-t', '0.45', '-i', 'anullsrc=r=44100:cl=stereo', '-i', `${OUT}/raw/reply-${c.id}-fx.mp3`,
      '-filter_complex', '[0:a]aresample=44100,aformat=channel_layouts=stereo[a];[2:a]aresample=44100,aformat=channel_layouts=stereo[c];[a][1:a][c]concat=n=3:v=0:a=1', '-b:a', '160k', `${OUT}/pair-${c.id}.mp3`]);
  voices[c.id].seconds = dur(`${OUT}/${c.id}.mp3`);
  console.log('ok', c.id, voices[c.id].model, voices[c.id].seconds);
}
writeFileSync(`${OUT}/voices.json`, JSON.stringify({ voices, cost, finish: FINISH, lines: LINE, reply: REPLY }, null, 2));
console.log(JSON.stringify(cost));
