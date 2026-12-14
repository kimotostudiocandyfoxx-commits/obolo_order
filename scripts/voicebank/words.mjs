// Voice chat intelligibility lab (client 2026-12-14, 「はっきり」をもっと聞き取りやすく): whole-word units for the bank.
// The ~150 most common chat words/particles/endings, read in short carrier lines (words separated by spaces, so the
// character timestamps give each word's span) by a temporary Instant Voice Clone of a voice WE own (KIMORIN, Bati —
// the 30 s samples already in design/style-ac/voice/bank-src). The clone is deleted at once. Prints only counts.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) throw new Error('ELEVENLABS_API_KEY missing');
const SRC = process.env.SRC ?? '../../design/style-ac/voice/bank-src';
const OUT = 'out-words';
mkdirSync(OUT, { recursive: true });
const api = async (path, init = {}) => {
  const headers = { 'xi-api-key': KEY, ...(init.body instanceof FormData ? {} : { 'content-type': 'application/json' }) };
  const r = await fetch(`https://api.elevenlabs.io${path}`, { ...init, headers });
  if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r;
};
export const WORDS = (
  'です ます ね よ の は を が に で と も か な だ だよ だね よね かな ' +
  'ありがとう ありがと おはよう こんにちは こんばんは おやすみ ごめん ごめんね なに なんで どう どこ いつ だれ ' +
  'いいね いい すごい すごく ほんと ほんとに うん ううん えー まじ やばい たのしい うれしい かわいい かっこいい ' +
  'さっき いま きょう あした きのう いっしょに いこう いこうよ まって まってて ちょっと すぐ もどる また ねえ ' +
  'あと よかった わかった わかる おもしろい だいすき すき きょく うた らいぶ どせい つき ほし みて きいて ' +
  'して する した しよう ある いる ない なる みんな わたし ぼく おれ あなた きみ これ それ あれ ここ そこ ' +
  'でも だから けど じゃあ そう そうだね そうなの ほんとう がんばって がんばる おつかれ おめでとう だいじょうぶ ' +
  'たぶん ぜったい ひさしぶり よろしく ばいばい またね おいしい ねむい さみしい ありがとうね きて いって ' +
  'なんか もう まだ ちゃんと いっぱい たくさん ちょうど みたい みたいな ほしい したい いきたい おしえて ' +
  'てんき だった でした ました ません ません よかったね おはよ おやすみなさい'
).split(' ').filter((w, i, a) => w && a.indexOf(w) === i);
// lines of 7 words, a light comma between words keeps each word's own ending
const LINES = [];
for (let i = 0; i < WORDS.length; i += 7) LINES.push(WORDS.slice(i, i + 7).join('、') + '。');
const tts = async (vid, text) => {
  const body = { text, model_id: 'eleven_multilingual_v2', language_code: 'ja', voice_settings: { stability: 0.7, similarity_boost: 0.85, style: 0, speed: 0.9 } };
  let r;
  try { r = await api(`/v1/text-to-speech/${vid}/with-timestamps?output_format=mp3_44100_128`, { method: 'POST', body: JSON.stringify(body) }); }
  catch (e) { if (!String(e).includes('language_code')) throw e; delete body.language_code; r = await api(`/v1/text-to-speech/${vid}/with-timestamps?output_format=mp3_44100_128`, { method: 'POST', body: JSON.stringify(body) }); }
  return r.json();
};
const meta = { words: WORDS, lines: LINES, voices: [] };
for (const id of ['kimorin', 'bati']) {
  const fd = new FormData();
  fd.append('name', `obolo-voicebank-test-words-${id}`);
  fd.append('description', 'temporary test clone of an app character voice we own; deleted after the run');
  fd.append('files', new Blob([readFileSync(`${SRC}/${id}-sample.mp3`)], { type: 'audio/mpeg' }), `${id}.mp3`);
  const vid = (await (await api('/v1/voices/add', { method: 'POST', body: fd })).json()).voice_id;
  const vm = { id, takes: [] };
  try {
    for (const [i, text] of LINES.entries()) {
      const res = await tts(vid, text);
      const f = `${id}-words${String(i).padStart(2, '0')}.mp3`;
      writeFileSync(`${OUT}/${f}`, Buffer.from(res.audio_base64, 'base64'));
      vm.takes.push({ text, file: f, alignment: res.alignment });
    }
  } finally {
    await api(`/v1/voices/${vid}`, { method: 'DELETE' }).then(() => console.log(`${id}: clone deleted`), () => console.log(`${id}: delete failed`));
  }
  vm.chars = LINES.reduce((n, l) => n + l.length, 0);
  meta.voices.push(vm);
  console.log(`${id}: ${vm.takes.length} word takes, ${vm.chars} chars`);
}
writeFileSync(`${OUT}/words.json`, JSON.stringify(meta));
