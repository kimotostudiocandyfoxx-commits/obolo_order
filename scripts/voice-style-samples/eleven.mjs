// Client 2026-12-09: how should a ダチ voice message sound? (A: the recording made small and quick, B: mini-voice
// babble from the words, C: B + one reaction in the "user's" voice, D: C with an animal's timbre.)
// This makes only the ElevenLabs parts: the flat, casual reads A starts from, and the reaction phrases of C / D.
// Premade voices stand in for a member's voice (the real thing would be their own Instant Voice Clone, paid plan).
// Never a real person's recording. Prints status, voice names, models and characters only — never a key or audio.
import { mkdirSync, writeFileSync } from 'node:fs';

const KEY = process.env.ELEVENLABS_API_KEY;
const OUT = process.env.OUT ?? 'out/el';
if (!KEY) throw new Error('ELEVENLABS_API_KEY missing');
mkdirSync(OUT, { recursive: true });
const EL = 'https://api.elevenlabs.io';
let chars = 0;
const log = [];

async function el(path, { method = 'POST', json, query = '', raw = false } = {}) {
  const res = await fetch(`${EL}${path}${query}`, {
    method,
    headers: { 'xi-api-key': KEY, ...(json ? { 'content-type': 'application/json' } : {}) },
    body: json ? JSON.stringify(json) : undefined,
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`${method} ${path} ${res.status}: ${(await res.text().catch(() => '')).slice(0, 240)}`);
  return raw ? Buffer.from(await res.arrayBuffer()) : res.json();
}

const tts = async (file, voice, text, model, extra = {}) => {
  const buf = await el(`/v1/text-to-speech/${voice}`, { json: { text, model_id: model, ...extra }, query: '?output_format=mp3_44100_128', raw: true });
  writeFileSync(`${OUT}/${file}`, buf);
  chars += text.length;
  log.push({ file, model, chars: text.length });
  console.log(`OK   ${file}  ${model}  ${text.length} chars`);
};

// the same three lines as the babble (scripts/voice-style-samples/babble.py)
const LINES = [
  { id: 'l1', ja: 'なるほどね、じゃあ明日いこう！' },
  { id: 'l2', ja: 'え、ほんとに？すごいじゃん' },
  { id: 'l3', ja: '今日はちょっとつかれた…おやすみ' },
];
// one reaction per line, chosen by its mood (v3's audio tags carry the feeling)
const REACT = [
  { id: 'l1', ja: 'なるほどね〜', tag: '[thoughtful] なるほどね〜' },
  { id: 'l2', ja: 'えー、ほんとに！？', tag: '[surprised] えー、ほんとに！？' },
  { id: 'l3', ja: 'おつかれ〜', tag: '[tired] おつかれ〜' },
];

// two premade voices: a lower one and a higher one (the "users")
const { voices } = await el('/v1/voices', { method: 'GET' });
const premade = voices.filter((v) => v.category === 'premade');
const pick = (gender) => premade.find((v) => v.labels?.gender === gender && /young/i.test(v.labels?.age ?? '')) ?? premade.find((v) => v.labels?.gender === gender) ?? premade[0];
const low = pick('male');
const high = pick('female');
console.log(`voices: low=${low.name} high=${high.name} (premade, ${premade.length} available)`);

for (const [who, v] of [['low', low], ['high', high]]) {
  // A's source: a flat, casual read — as someone mumbling into a phone (steady, no style, a little slow)
  for (const l of LINES) {
    await tts(`flat_${who}_${l.id}.mp3`, v.voice_id, l.ja, 'eleven_flash_v2_5', { language_code: 'ja', voice_settings: { stability: 1, similarity_boost: 0.7, style: 0, speed: 0.92, use_speaker_boost: false } });
  }
  // C / D: the reaction phrase, felt (v3 with a tag; Flash with more style when v3 can not be had)
  for (const r of REACT) {
    try {
      await tts(`react_${who}_${r.id}.mp3`, v.voice_id, r.tag, 'eleven_v3');
    } catch (e) {
      console.log(`v3 not available (${String(e.message).slice(0, 120)}), Flash instead`);
      await tts(`react_${who}_${r.id}.mp3`, v.voice_id, r.ja, 'eleven_flash_v2_5', { language_code: 'ja', voice_settings: { stability: 0.3, similarity_boost: 0.75, style: 0.6 } });
    }
  }
}
writeFileSync(`${OUT}/eleven.json`, JSON.stringify({ voices: { low: low.name, high: high.name }, chars, takes: log }, null, 2));
console.log(`characters used: ${chars}`);
