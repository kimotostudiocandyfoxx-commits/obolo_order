// Voice bank, Fish Audio route (client 2026-12-14: "send the sample with the request"): Fish /v1/tts takes the
// reference audio inline with every request (msgpack `references`), so no voice is created or stored at Fish.
// Same voices we own (KIMORIN, Bati samples made by run.mjs), same carrier sentences and kana-table frames, the 5
// sample lines. Fish returns no timestamps: the bank is cut by our own segmenter (the same one a recorded bank uses).
// The reference transcript comes from ElevenLabs speech-to-text. Prints only status and sizes — never a key.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const FISH = process.env.FISH_API_KEY;
const EL = process.env.ELEVENLABS_API_KEY;
if (!FISH) throw new Error('FISH_API_KEY missing');
const OUT = 'out';
const MODEL = process.env.FISH_MODEL || 's2.1-pro';
const meta = JSON.parse(readFileSync(`${OUT}/bank-src.json`, 'utf8'));

function packMsg(v) {
  const out = [];
  const head = (small, codes, n, smallMax) => {
    if (n <= smallMax && small >= 0) out.push(Buffer.from([small | n]));
    else if (n < 0x100 && codes[0] >= 0) out.push(Buffer.from([codes[0], n]));
    else if (n < 0x10000) { const b = Buffer.alloc(3); b[0] = codes[1]; b.writeUInt16BE(n, 1); out.push(b); }
    else { const b = Buffer.alloc(5); b[0] = codes[2]; b.writeUInt32BE(n, 1); out.push(b); }
  };
  const enc = (x) => {
    if (x === null || x === undefined) out.push(Buffer.from([0xc0]));
    else if (typeof x === 'boolean') out.push(Buffer.from([x ? 0xc3 : 0xc2]));
    else if (typeof x === 'number') {
      if (Number.isInteger(x) && x >= 0 && x < 0x80) out.push(Buffer.from([x]));
      else if (Number.isInteger(x) && x >= 0 && x <= 0xffffffff) { const b = Buffer.alloc(5); b[0] = 0xce; b.writeUInt32BE(x, 1); out.push(b); }
      else { const b = Buffer.alloc(9); b[0] = 0xcb; b.writeDoubleBE(x, 1); out.push(b); }
    } else if (typeof x === 'string') { const s = Buffer.from(x, 'utf8'); head(0xa0, [0xd9, 0xda, 0xdb], s.length, 31); out.push(s); }
    else if (x instanceof Uint8Array) { head(-1, [0xc4, 0xc5, 0xc6], x.length, -1); out.push(Buffer.from(x)); }
    else if (Array.isArray(x)) { head(0x90, [-1, 0xdc, 0xdd], x.length, 15); x.forEach(enc); }
    else { const e = Object.entries(x).filter(([, val]) => val !== undefined); head(0x80, [-1, 0xde, 0xdf], e.length, 15); for (const [k, val] of e) { enc(k); enc(val); } }
  };
  enc(v);
  return Buffer.concat(out);
}

const transcribe = async (file) => {
  if (!EL) return '';
  const fd = new FormData();
  fd.append('model_id', 'scribe_v1');
  fd.append('language_code', 'jpn');
  fd.append('file', new Blob([readFileSync(file)], { type: 'audio/mpeg' }), 'sample.mp3');
  const r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': EL }, body: fd });
  if (!r.ok) { console.log('stt failed', r.status); return ''; }
  return (await r.json()).text ?? '';
};
const fishTts = async (text, ref) => {
  const r = await fetch('https://api.fish.audio/v1/tts', {
    method: 'POST',
    headers: { authorization: `Bearer ${FISH}`, 'content-type': 'application/msgpack', model: MODEL },
    body: new Uint8Array(packMsg({ text, format: 'mp3', mp3_bitrate: 128, latency: 'normal', normalize: true, temperature: 0.6, references: [{ audio: new Uint8Array(ref.audio), text: ref.text }] })),
    signal: AbortSignal.timeout(180_000),
  });
  if (!r.ok) throw new Error(`fish ${r.status} ${(await r.text()).slice(0, 200)}`);
  return Buffer.from(await r.arrayBuffer());
};

meta.fish = { model: MODEL, voices: [] };
let bytes = 0;
for (const id of ['kimorin', 'bati']) {
  const sample = `${OUT}/${id}-sample.mp3`;
  if (!existsSync(sample)) { console.log(`${id}: no sample`); continue; }
  const text = await transcribe(sample);
  console.log(`${id}: transcript ${text.length} chars`);
  const ref = { audio: readFileSync(sample), text };
  const fm = { id, refTextChars: text.length, frames: [], carriers: [], lines: [] };
  try {
    for (const [i, row] of meta.rows.entries()) {
      const t = [...row.matchAll(/.[ゃゅょぁぃぅぇぉ]?/gu)].map((m) => m[0]).join('、') + '。';
      const f = `fish-${id}-frame${String(i).padStart(2, '0')}.mp3`;
      writeFileSync(`${OUT}/${f}`, await fishTts(t, ref));
      bytes += Buffer.byteLength(t);
      fm.frames.push({ text: t, file: f });
    }
    for (const [i, t] of meta.carriers.entries()) {
      const f = `fish-${id}-carrier${String(i).padStart(2, '0')}.mp3`;
      writeFileSync(`${OUT}/${f}`, await fishTts(t, ref));
      bytes += Buffer.byteLength(t);
      fm.carriers.push({ text: t, file: f });
    }
    for (const l of meta.lines) {
      const f = `fish-${id}-${l.id}.mp3`;
      writeFileSync(`${OUT}/${f}`, await fishTts(l.text, ref));
      bytes += Buffer.byteLength(l.text);
      fm.lines.push({ id: l.id, file: f });
    }
  } catch (e) {
    fm.error = String(e).slice(0, 300);
    console.log(`${id}: ${fm.error}`);
  }
  meta.fish.voices.push(fm);
  console.log(`${id}: fish ${fm.frames.length} frames, ${fm.carriers.length} carriers, ${fm.lines.length} lines`);
}
meta.fish.utf8Bytes = bytes;
writeFileSync(`${OUT}/bank-src.json`, JSON.stringify(meta, null, 1));
console.log('fish utf-8 bytes:', bytes);
