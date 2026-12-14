// Voice bank source (client 2026-12-14: chat read aloud in the member's own voice at ¥0 a message).
// Route (c): an ElevenLabs Instant Voice Clone from a 15–30 s sample of a voice WE own (KIMORIN's and Bati's
// generated story lines in the repo — never a real member), then the bank is read in natural context — short carrier
// sentences covering every mora — and each mora once more in a neutral frame (the kana table read row by row with 、),
// both through /with-timestamps so every mora can be cut exactly. The clone is deleted at the end (slots are limited).
// Also: the 5 sample chat lines read by the clone (for comparison) and the lines' kana readings (kuromoji, Apache-2.0).
// Prints only status, counts and credits — never a key.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) throw new Error('ELEVENLABS_API_KEY missing');
const OUT = 'out';
mkdirSync(OUT, { recursive: true });
const ROOT = process.env.REPO_ROOT ?? '../..';
const api = async (path, init = {}) => {
  const headers = { 'xi-api-key': KEY, ...(init.body instanceof FormData ? {} : { 'content-type': 'application/json' }), ...(init.headers ?? {}) };
  const r = await fetch(`https://api.elevenlabs.io${path}`, { ...init, headers });
  if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r;
};
const credits = async () => {
  try { const s = await (await api('/v1/user/subscription')).json(); return { used: s.character_count, limit: s.character_limit, tier: s.tier }; } catch { return null; }
};

const SMALL = 'ゃゅょぁぃぅぇぉ';
const morae = (s) => { const out = []; for (const c of s) { if (SMALL.includes(c) && out.length) out[out.length - 1] += c; else out.push(c); } return out; };
const ROWS = [
  'あいうえお', 'かきくけこ', 'さしすせそ', 'たちつてと', 'なにぬねの', 'はひふへほ', 'まみむめも', 'やゆよ', 'らりるれろ', 'わをん',
  'がぎぐげご', 'ざじずぜぞ', 'だでど', 'ばびぶべぼ', 'ぱぴぷぺぽ',
  'きゃきゅきょ', 'しゃしゅしょ', 'ちゃちゅちょ', 'にゃにゅにょ', 'ひゃひゅひょ', 'みゃみゅみょ', 'りゃりゅりょ',
  'ぎゃぎゅぎょ', 'じゃじゅじょ', 'びゃびゅびょ', 'ぴゃぴゅぴょ', 'ふぁふぃふぇふぉ', 'てぃでぃ', 'うぃうぇうぉ',
];
const frameText = (r) => morae(r).join('、') + '。';
// natural carriers (hiragana only, so the timestamps map 1:1 to kana)
const CARRIERS = [
  'あさひが のぼる まえに、みんなで うみへ いこう。',
  'きょうの ごはんは ぎゅうどんと ちゃわんむし だよ。',
  'しゃしんを とって、じゃんけんで きめよう。',
  'ぴかぴかの ぽすたーを ぺたっと はろう。',
  'ふぁんの みんなと ふぃなーれで あおうね。',
  'りゅうせいが ひゃっこも ながれた よる。',
  'にゃんこが にゅっと でてきて みゃあと ないた。',
  'ぎょうざと びょういんと ぴょんぴょん はねる うさぎ。',
  'ちゅうしゃじょうで じゅうにじに まってるね。',
  'ずっと ぞうさんの ぜんぶが すきなの。',
  'てぃーかっぷで でぃなーを たのしもう。',
  'ぬいぐるみと ねこが のはらで ねむる。',
  'へやの ほんを ふたつ ひろって ほしい。',
  'めだかと もみじと むしの こえ。',
  'わたしを ゆるして、れいせいに ろうかを はしる。',
  'ぶどうと べにいもと ばななと ぼうし。',
  'ぐるぐる まわる げーむで ごきげん。',
  'きゅうけいして きょうりゅうを みに いこう。',
  'しゅくだいは しょうがないね、せんせい。',
  'ひゅうっと かぜが ふいて、びゅんと とぶ。',
  'うぃんどうの そばで うぇーぶが うぉーって ゆれる。',
  'ざんねん、じかんが ないから そっちで まってて。',
  'ぎゃくに ぎゅっと だきしめて、りゃくして いいよ。',
  'ぷりんと ぺんと ぽっぷこーん、ぴったり ぱーてぃー。',
];
export const LINES = [
  { id: 'l1', text: 'おはよう！今日もいい天気だね。' },
  { id: 'l2', text: 'ねえ、さっきの曲すごくよかったよ！' },
  { id: 'l3', text: 'え、ほんとに？ありがとう。' },
  { id: 'l4', text: '土星のライブ、一緒に行こうよ。' },
  { id: 'l5', text: 'ちょっと待ってて、すぐ戻るね。' },
];

// coverage of the carriers (frames cover every mora anyway)
const all = new Set(ROWS.flatMap(morae));
const inCarrier = new Set(CARRIERS.flatMap((c) => morae(c.replace(/[\s、。ー]/g, ''))));
const missing = [...all].filter((m) => !inCarrier.has(m));
console.log(`morae ${all.size}, in carriers ${all.size - missing.length}; frame only: ${missing.join(' ')}`);

// samples of voices we own: KIMORIN's cast lines and Bati's quick lines (generated for the app)
const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
const makeSample = (name, files) => {
  const list = `${OUT}/${name}-list.txt`;
  const parts = [];
  ff(['-f', 'lavfi', '-t', '0.35', '-i', 'anullsrc=r=44100:cl=mono', `${OUT}/gap.wav`]);
  for (const [i, f] of files.entries()) {
    const w = `${OUT}/${name}-${i}.wav`;
    ff(['-i', f, '-ac', '1', '-ar', '44100', w]);
    parts.push(w, `${OUT}/gap.wav`);
  }
  writeFileSync(list, parts.map((p) => `file '${p.replace(/^out\//, '')}'`).join('\n'));
  const out = `${OUT}/${name}-sample.mp3`;
  ff(['-f', 'concat', '-safe', '0', '-i', list, '-t', '30', '-b:a', '128k', out]);
  const secs = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]).toString());
  return { file: out, secs };
};
const kDir = `${ROOT}/apps/web/public/planets/cast/kimorin`;
const bDir = `${ROOT}/apps/web/public/bati/quick/moon`;
const SOURCES = [
  { id: 'kimorin', label: 'KIMORIN (story voice we own)', files: ['page1.mp3', 'page2.mp3', 'page3.mp3', 'goodsv.mp3', 'gamev.mp3', 'bookv.mp3', 'dadv.mp3'].map((f) => `${kDir}/${f}`) },
  { id: 'bati', label: 'Bati (quick lines we own)', files: readdirSync(bDir).filter((f) => f.endsWith('.mp3')).sort().map((f) => `${bDir}/${f}`) },
];

const MODEL = 'eleven_multilingual_v2';
const before = await credits();
console.log('plan:', before?.tier ?? '?');
const meta = { model: MODEL, route: 'ivc', rows: ROWS, carriers: CARRIERS, lines: LINES, missingInCarriers: missing, voices: [] };
const tts = async (vid, text) => {
  const body = { text, model_id: MODEL, language_code: 'ja', voice_settings: { stability: 0.7, similarity_boost: 0.85, style: 0, speed: 0.9 } };
  let r;
  try { r = await api(`/v1/text-to-speech/${vid}/with-timestamps?output_format=mp3_44100_128`, { method: 'POST', body: JSON.stringify(body) }); }
  catch (e) { if (!String(e).includes('language_code')) throw e; delete body.language_code; r = await api(`/v1/text-to-speech/${vid}/with-timestamps?output_format=mp3_44100_128`, { method: 'POST', body: JSON.stringify(body) }); }
  return r.json();
};
for (const s of SOURCES) {
  const sample = makeSample(s.id, s.files);
  console.log(`${s.id}: sample ${sample.secs.toFixed(1)} s from ${s.files.length} clips`);
  const fd = new FormData();
  fd.append('name', `obolo-voicebank-test-${s.id}`);
  fd.append('description', 'temporary test clone of an app character voice we own; deleted after the run');
  fd.append('files', new Blob([readFileSync(sample.file)], { type: 'audio/mpeg' }), `${s.id}.mp3`);
  let vid;
  try {
    vid = (await (await api('/v1/voices/add', { method: 'POST', body: fd })).json()).voice_id;
  } catch (e) {
    console.log(`${s.id}: clone failed: ${String(e).slice(0, 200)}`);
    meta.voices.push({ id: s.id, error: String(e).slice(0, 300) });
    continue;
  }
  const vm = { id: s.id, label: s.label, sampleSecs: sample.secs, frames: [], carriers: [], lines: [] };
  try {
    for (const [i, r] of ROWS.entries()) {
      const text = frameText(r);
      const res = await tts(vid, text);
      const f = `${s.id}-frame${String(i).padStart(2, '0')}.mp3`;
      writeFileSync(`${OUT}/${f}`, Buffer.from(res.audio_base64, 'base64'));
      vm.frames.push({ text, file: f, alignment: res.alignment, normalized: res.normalized_alignment });
    }
    for (const [i, text] of CARRIERS.entries()) {
      const res = await tts(vid, text);
      const f = `${s.id}-carrier${String(i).padStart(2, '0')}.mp3`;
      writeFileSync(`${OUT}/${f}`, Buffer.from(res.audio_base64, 'base64'));
      vm.carriers.push({ text, file: f, alignment: res.alignment, normalized: res.normalized_alignment });
    }
    for (const l of LINES) {
      const res = await tts(vid, l.text);
      const f = `${s.id}-${l.id}-eleven.mp3`;
      writeFileSync(`${OUT}/${f}`, Buffer.from(res.audio_base64, 'base64'));
      vm.lines.push({ id: l.id, file: f });
    }
  } finally {
    await api(`/v1/voices/${vid}`, { method: 'DELETE' }).then(() => console.log(`${s.id}: clone deleted`), (e) => console.log(`${s.id}: delete failed ${String(e).slice(0, 120)}`));
  }
  vm.chars = [...vm.frames, ...vm.carriers].reduce((n, x) => n + x.text.length, 0);
  vm.lineChars = LINES.reduce((n, l) => n + l.text.length, 0);
  meta.voices.push(vm);
  console.log(`${s.id}: ${vm.frames.length} frames, ${vm.carriers.length} carriers, ${vm.lines.length} lines; bank chars ${vm.chars}`);
}
const after = await credits();
if (before && after) meta.credits = { used: after.used - before.used, tier: after.tier };
console.log('credits used:', meta.credits?.used ?? '?');

try {
  const require = createRequire(import.meta.url);
  const kuromoji = require('kuromoji');
  const dic = require.resolve('kuromoji').replace(/(src|build)[\/\\]kuromoji\.js$/, 'dict/');
  const tk = await new Promise((ok, no) => kuromoji.builder({ dicPath: dic }).build((e, t) => (e ? no(e) : ok(t))));
  meta.readings = Object.fromEntries(LINES.map((l) => [l.id, tk.tokenize(l.text).map((t) => (t.reading && t.reading !== '*' ? t.reading : t.surface_form)).join('')]));
  console.log('readings:', JSON.stringify(meta.readings));
} catch (e) {
  console.log('kuromoji failed:', String(e).slice(0, 200));
}
writeFileSync(`${OUT}/bank-src.json`, JSON.stringify(meta, null, 1));
