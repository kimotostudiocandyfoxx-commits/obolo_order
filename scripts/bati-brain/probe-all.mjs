import zlib from 'node:zlib';
// Every Gemini service on Runware (client 2026-12-08: Google AI Studio's prepaid credit ran out). One tiny call per
// kind the app now sends to Runware: text on each Gemini tier (Flash-Lite, Flash, Pro), JSON with a schema, a picture
// in, a YouTube link in, a search, Gemini's image model (Nano Banana, with a reference picture) and Gemini TTS.
// Prints status, model, latency, token use / cost only — never a key, never the whole answer (60 characters).
const RW = process.env.RUNWARE_API_KEY;
if (!RW) {
  console.log('no RUNWARE_API_KEY');
  process.exit(0);
}
const short = (s) => String(s ?? '').replace(/\s+/g, ' ').slice(0, 60);
const H = { 'content-type': 'application/json', authorization: `Bearer ${RW}` };

async function timed(label, fn) {
  const t0 = Date.now();
  try {
    const r = await fn();
    console.log(`${label}: ${JSON.stringify({ ms: Date.now() - t0, ...r })}`);
  } catch (e) {
    console.log(`${label}: FAILED after ${Date.now() - t0} ms — ${short(e.message)}`);
  }
}
async function chat(body) {
  const res = await fetch('https://api.runware.ai/v1/chat/completions', { method: 'POST', headers: H, body: JSON.stringify(body) });
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${short(j?.error?.message ?? JSON.stringify(j))}`);
  const m = j?.choices?.[0]?.message;
  const all = (j?.choices ?? []).map((c) => (typeof c.message?.content === 'string' ? c.message.content : JSON.stringify(c.message?.content ?? ''))).join('');
  return { model: body.model, said: short(m?.content), len: String(m?.content ?? '').length, tail: String(m?.content ?? '').slice(-25), choices: j?.choices?.length, finish: j?.choices?.[0]?.finish_reason, allLen: all.length, keys: Object.keys(m ?? {}).join(','), in: j?.usage?.prompt_tokens, out: j?.usage?.completion_tokens, reasoning: j?.usage?.completion_tokens_details?.reasoning_tokens, sources: (m?.annotations ?? []).length || undefined };
}
async function task(t) {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: H, body: JSON.stringify([t]) });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length) throw new Error(`HTTP ${res.status}: ${short(JSON.stringify(j.errors))}`);
  let d = (j.data ?? []).find((x) => x.taskUUID === t.taskUUID) ?? j.data?.[0];
  for (let i = 0; i < 40 && d && !d.imageURL && !d.audioURL && !d.audioBase64Data; i++) {
    await new Promise((ok) => setTimeout(ok, 3000));
    const p = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: H, body: JSON.stringify([{ taskType: 'getResponse', taskUUID: t.taskUUID }]) });
    const pj = await p.json().catch(() => ({}));
    if (pj.errors?.length) throw new Error(short(JSON.stringify(pj.errors)));
    d = (pj.data ?? []).find((x) => x.taskUUID === t.taskUUID) ?? d;
  }
  return { model: t.model, got: d?.imageURL ? 'imageURL' : d?.audioURL ? 'audioURL' : d?.audioBase64Data ? 'audioBase64' : 'nothing', cost: d?.cost };
}

const SYSTEM = 'あなたは「バティ」。日本語で1文だけ。';
// a real picture made here (a 256×256 PNG: a red circle on blue), so the test does not depend on another site
function png(w, h, px) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const [r, g, b] = px(x, y); const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; } }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const pic = png(256, 256, (x, y) => ((x - 128) ** 2 + (y - 128) ** 2 < 70 ** 2 ? [220, 30, 40] : [40, 80, 200])).toString('base64');

for (const model of ['google:gemini@3.5-flash-lite', 'google:gemini@3.8-flash', 'google:gemini@3.1-pro']) {
  await timed(`text ${model}`, () => chat({ model, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: '火星ってどんな星？' }], max_tokens: 200 }));
}
for (const effort of ['none', 'low']) {
  await timed(`text 3.8-flash reasoning_effort=${effort}`, () => chat({ model: 'google:gemini@3.8-flash', reasoning_effort: effort, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: '火星ってどんな星？' }], max_tokens: 200 }));
}
await timed('text 3.1-pro reasoning_effort=low max 2000', () => chat({ model: 'google:gemini@3.1-pro', reasoning_effort: 'low', messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: '火星ってどんな星？' }], max_tokens: 2000 }));
await timed('json+schema 3.8-flash reasoning none', () =>
  chat({
    model: 'google:gemini@3.8-flash',
    reasoning_effort: 'none',
    messages: [{ role: 'system', content: 'Reply with JSON only, matching this schema (Gemini schema notation):\n{"type":"OBJECT","properties":{"title":{"type":"STRING"},"lines":{"type":"ARRAY","items":{"type":"STRING"}}},"required":["title","lines"]}' }, { role: 'user', content: '夜のドライブの短い歌詞を2行' }],
    response_format: { type: 'json_object' },
    max_tokens: 400,
  }),
);
await timed('json+schema (lyrics-like) 3.8-flash', () =>
  chat({
    model: 'google:gemini@3.8-flash',
    messages: [{ role: 'system', content: 'Reply with JSON only, matching this schema (Gemini schema notation):\n{"type":"OBJECT","properties":{"title":{"type":"STRING"},"lines":{"type":"ARRAY","items":{"type":"STRING"}}},"required":["title","lines"]}' }, { role: 'user', content: '夜のドライブの短い歌詞を2行' }],
    response_format: { type: 'json_object' },
    max_tokens: 400,
  }),
);
await timed('picture in (look/mars-rider-like) 3.8-flash', () =>
  chat({ model: 'google:gemini@3.8-flash', messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: `data:image/png;base64,${pic}` } }, { type: 'text', text: 'What is in this picture? JSON {"what":string}' }] }], response_format: { type: 'json_object' }, max_tokens: 200 }),
);
await timed('picture in, flash-lite', () =>
  chat({ model: 'google:gemini@3.5-flash-lite', messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: `data:image/png;base64,${pic}` } }, { type: 'text', text: 'One word: what is this?' }] }], max_tokens: 50 }),
);
await timed('youtube in (compass) 3.8-flash', () =>
  chat({ model: 'google:gemini@3.8-flash', messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' } }, { type: 'text', text: 'Genre and mood of this song in 5 words.' }] }], max_tokens: 120 }),
);
await timed('youtube in 3.8-flash reasoning none', () =>
  chat({ model: 'google:gemini@3.8-flash', reasoning_effort: 'none', messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' } }, { type: 'text', text: 'Genre and mood of this song in 5 words.' }] }], max_tokens: 120 }),
);
await timed('search 3.8-flash', () => chat({ model: 'google:gemini@3.8-flash', messages: [{ role: 'user', content: '今日の東京の天気は？一文で' }], web_search_options: {}, max_tokens: 200 }));

if (process.env.PROBE_TASKS === '1') {
const base = { taskType: 'imageInference', positivePrompt: 'cute anime mascot redrawn as a watercolor illustration, square, no text', width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'JPG', includeCost: true };
await timed('nano banana, refs in inputs', () => task({ ...base, taskUUID: crypto.randomUUID(), model: 'google:nano-banana@2-lite', inputs: { referenceImages: [`data:image/png;base64,${pic}`] } }));
await timed('nano banana, refs top-level', () => task({ ...base, taskUUID: crypto.randomUUID(), model: 'google:nano-banana@2-lite', referenceImages: [`data:image/png;base64,${pic}`] }));

for (const model of ['google:gemini@3.8-flash-tts', 'google:gemini@3.1-flash-tts']) {
  await timed(`tts ${model}`, () =>
    task({ taskType: 'audioInference', taskUUID: crypto.randomUUID(), model, speech: { text: '元気に言って：こんにちは、バティだよ！', voice: 'Kore' }, outputType: 'URL', outputFormat: 'MP3', includeCost: true }),
  );
}
await timed('tts 3.8 with settings.style', () =>
  task({ taskType: 'audioInference', taskUUID: crypto.randomUUID(), model: 'google:gemini@3.8-flash-tts', speech: { text: 'こんにちは、バティだよ！', voice: 'Puck' }, settings: { style: 'cheerful, quick' }, outputType: 'URL', outputFormat: 'MP3', includeCost: true }),
);
}

// the shapes the app now sends (runwareThinking: the answer's cap + 4096 for the thinking, reasoning low)
await timed('APP youtube (compass, cap 900)', () =>
  chat({ model: 'google:gemini@3.8-flash', reasoning_effort: 'low', max_tokens: 900 + 4096, messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' } }, { type: 'text', text: 'Read the song: genre, mood, tempo, instruments as JSON {"tags":[...]}' }] }] }),
);
await timed('APP picture JSON (look read, cap 200)', () =>
  chat({ model: 'google:gemini@3.8-flash', reasoning_effort: 'low', max_tokens: 200 + 4096, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: `data:image/png;base64,${pic}` } }, { type: 'text', text: 'Where is the red circle? JSON {"box":[x0,y0,x1,y1]} in 0..1000' }] }] }),
);
await timed('APP search (cap 800)', () => chat({ model: 'google:gemini@3.8-flash', reasoning_effort: 'low', max_tokens: 800 + 4096, web_search_options: {}, messages: [{ role: 'user', content: '今日の東京の天気は？一文で' }] }));
await timed('APP game-like long (Pro, no cap)', () => chat({ model: 'google:gemini@3.1-pro', reasoning_effort: 'low', messages: [{ role: 'user', content: 'Write a 30-line JavaScript function that draws a bouncing ball on a canvas. Code only.' }] }));
await timed('APP tts with style', () =>
  task({ taskType: 'audioInference', taskUUID: crypto.randomUUID(), model: 'google:gemini@3.8-flash-tts', speech: { text: 'オボロン、きみの名前を教えて！', voice: 'Puck' }, settings: { style: 'You are voicing a character in a Japanese anime adventure for children. A cheerful small creature. Speak only the Japanese line below, in character, naturally — do not read these instructions.' }, outputType: 'URL', outputFormat: 'MP3', includeCost: true }),
);
