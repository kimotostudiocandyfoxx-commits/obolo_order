// Stock chat voices (client 2026-12-14, the change of direction: 「うちで用意した可愛い声」). ~8 cute, slightly high voices
// designed once with ElevenLabs Voice Design (made for us — no real person), then each one's bank source read with
// character timestamps: the carrier sentences (every mora in context), the ~150 chat words, and the morae the carriers
// miss in a neutral frame. The designed voices are kept on our account (ids in stock.json) so a bank can be read again.
// A credit guard stops before the budget is passed. Prints only counts and credits — never a key.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) throw new Error('ELEVENLABS_API_KEY missing');
const MAX_CREDITS = Number(process.env.MAX_CREDITS ?? 12000);
const OUT = 'out-stock';
mkdirSync(OUT, { recursive: true });
const api = async (path, init = {}) => {
  const headers = { 'xi-api-key': KEY, ...(init.body instanceof FormData ? {} : { 'content-type': 'application/json' }) };
  const r = await fetch(`https://api.elevenlabs.io${path}`, { ...init, headers });
  if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r;
};
const credits = async () => { try { const s = await (await api('/v1/user/subscription')).json(); return s.character_count; } catch { return null; } };
const src = JSON.parse(readFileSync('../../design/style-ac/voice/bank-src/bank-src.json', 'utf8'));
const CARRIERS = src.carriers;
const SMALL = 'ゃゅょぁぃぅぇぉ';
const morae = (s) => { const o = []; for (const c of s) { if (SMALL.includes(c) && o.length) o[o.length - 1] += c; else o.push(c); } return o; };
const missing = src.missingInCarriers ?? [];
const FRAMES = [];
for (let i = 0; i < missing.length; i += 8) FRAMES.push(missing.slice(i, i + 8).join('、') + '。');
const WORDS = (await import('./words-list.mjs')).WORDS;
const WLINES = [];
for (let i = 0; i < WORDS.length; i += 7) WLINES.push(WORDS.slice(i, i + 7).join('、') + '。');
export const VOICES = [
  { id: 'hoshi', ja: 'ほし', desc: 'A bright, cheerful young Japanese woman with a high, sparkly, friendly voice, clear diction, playful and warm, studio quality.' },
  // the first wording of mochi / sora / pino was refused by Voice Design's safety check ("young", "boyish", "cartoon"): adult wording
  { id: 'mochi', ja: 'もち', desc: 'A soft, gentle adult Japanese female voice, slightly high, airy and warm, calm and kind, clear diction, studio quality.' },
  { id: 'sora', ja: 'そら', desc: 'An energetic adult Japanese male voice, a light and bright tenor, playful and cheerful, clear diction, studio quality.' },
  { id: 'yuki', ja: 'ゆき', desc: 'A calm, cool young Japanese woman with a clear, slightly high, elegant voice, gentle and composed, studio quality.' },
  { id: 'riku', ja: 'りく', desc: 'A friendly young Japanese man with a light, gentle, slightly high tenor voice, warm and easygoing, clear diction, studio quality.' },
  { id: 'nemu', ja: 'ねむ', desc: 'A dreamy, soft young Japanese woman with a sweet, slightly high, breathy but clear voice, relaxed and cute, studio quality.' },
  { id: 'pino', ja: 'ぴの', desc: 'A lively adult Japanese voice with a bouncy, bright, slightly high tone, gender-neutral and expressive, clear diction, studio quality.' },
  // client 2026-12-14 (round 2: 「不気味の谷」 → cute stylised voices): four brighter, mascot-like voices, adult wording
  { id: 'kira', ja: 'きら', desc: 'A bright, light, playful adult female voice with a high, sparkly, animated-mascot style tone, bouncy and cheerful, very clear Japanese diction, studio quality.' },
  { id: 'popo', ja: 'ぽぽ', desc: 'A sweet, bubbly adult voice with a high, round, toy-like mascot timbre, playful and expressive, clear Japanese diction, studio quality.' },
  { id: 'chiko', ja: 'ちこ', desc: 'An energetic adult voice with a light, high, bright video-game mascot character tone, cheerful and quick, clear Japanese diction, studio quality.' },
  { id: 'momo', ja: 'もも', desc: 'A soft, cute adult voice with a high, airy, gentle animated-character tone, warm and smiley, clear Japanese diction, studio quality.' },
  { id: 'kai', ja: 'かい', desc: 'A cool, confident young Japanese man with a clear, medium-high voice, relaxed and friendly, crisp diction, studio quality.' },
];
const PREVIEW_TEXT = 'こんにちは！きょうも いっしょに あそぼうね。さっきの きょく、すごく よかったよ。どせいの らいぶ、みんなで いこうよ。ちょっと まってて、すぐ もどるね。また あとで はなそう。ありがとう、またね！';
const tts = async (vid, text) => {
  const body = { text, model_id: 'eleven_multilingual_v2', language_code: 'ja', voice_settings: { stability: 0.7, similarity_boost: 0.85, style: 0, speed: 0.9 } };
  let r;
  try { r = await api(`/v1/text-to-speech/${vid}/with-timestamps?output_format=mp3_44100_64`, { method: 'POST', body: JSON.stringify(body) }); }
  catch (e) { if (!String(e).includes('language_code')) throw e; delete body.language_code; r = await api(`/v1/text-to-speech/${vid}/with-timestamps?output_format=mp3_44100_64`, { method: 'POST', body: JSON.stringify(body) }); }
  return r.json();
};
const design = async (v) => {
  // Voice Design: previews from the description, then the first preview kept as a voice on our account
  let prev;
  try {
    prev = await (await api('/v1/text-to-voice/create-previews', { method: 'POST', body: JSON.stringify({ voice_description: v.desc, text: PREVIEW_TEXT }) })).json();
  } catch (e) {
    prev = await (await api('/v1/text-to-voice/design', { method: 'POST', body: JSON.stringify({ voice_description: v.desc, text: PREVIEW_TEXT, model_id: 'eleven_multilingual_ttv_v2' }) })).json();
  }
  const p = prev.previews?.[0];
  if (!p?.generated_voice_id) throw new Error('no preview');
  writeFileSync(`${OUT}/${v.id}-preview.mp3`, Buffer.from(p.audio_base_64 ?? p.audio_base64 ?? '', 'base64'));
  let made;
  try {
    made = await (await api('/v1/text-to-voice/create-voice-from-preview', { method: 'POST', body: JSON.stringify({ voice_name: `obolo-stock-${v.id}`, voice_description: v.desc, generated_voice_id: p.generated_voice_id }) })).json();
  } catch {
    made = await (await api('/v1/text-to-voice', { method: 'POST', body: JSON.stringify({ voice_name: `obolo-stock-${v.id}`, voice_description: v.desc, generated_voice_id: p.generated_voice_id }) })).json();
  }
  return made.voice_id;
};
const start = await credits();
// a second run adds only the voices not made yet (the earlier ones stay as they are)
const PREV = process.env.PREV_STOCK;
const meta = PREV ? JSON.parse(readFileSync(PREV, 'utf8')) : { carriers: CARRIERS, frames: FRAMES, words: WORDS, wordLines: WLINES, voices: [] };
const have = new Set(meta.voices.filter((v) => !v.error).map((v) => v.id));
meta.voices = meta.voices.filter((v) => !v.error);
for (const v of VOICES) {
  if (have.has(v.id)) continue;
  const used = start != null ? ((await credits()) ?? start) - start : 0;
  if (used > MAX_CREDITS) { console.log(`credit guard: ${used} used, stopping before ${v.id}`); break; }
  let vid;
  try { vid = await design(v); } catch (e) { console.log(`${v.id}: design failed ${String(e).slice(0, 200)}`); meta.voices.push({ id: v.id, error: String(e).slice(0, 300) }); continue; }
  const vm = { id: v.id, ja: v.ja, desc: v.desc, voiceId: vid, carriers: [], frames: [], words: [] };
  for (const [kind, list] of [['carriers', CARRIERS], ['frames', FRAMES], ['words', WLINES]]) {
    for (const [i, text] of list.entries()) {
      const res = await tts(vid, text);
      const f = `${v.id}-${kind}${String(i).padStart(2, '0')}.mp3`;
      writeFileSync(`${OUT}/${f}`, Buffer.from(res.audio_base64, 'base64'));
      vm[kind].push({ text, file: f, alignment: res.alignment });
    }
  }
  meta.voices.push(vm);
  console.log(`${v.id}: ${vm.carriers.length}+${vm.frames.length}+${vm.words.length} takes`);
}
const end = await credits();
if (start != null && end != null) meta.credits = (meta.credits ?? 0) + (end - start);
console.log('credits used:', meta.credits ?? '?');
// stock.json only when at least one voice was made (the workflow runs this once: a failed run must be able to run again)
const ok = meta.voices.filter((v) => !v.error).length;
writeFileSync(`${OUT}/${ok ? 'stock.json' : 'stock-failed.json'}`, JSON.stringify(meta));
console.log(`voices made: ${ok}`);
