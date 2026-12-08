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
  return { model: body.model, said: short(m?.content), in: j?.usage?.prompt_tokens, out: j?.usage?.completion_tokens, sources: (m?.annotations ?? []).length || undefined };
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
const pic = Buffer.from(await (await fetch('https://upload.wikimedia.org/wikipedia/commons/thumb/4/47/PNG_transparency_demonstration_1.png/280px-PNG_transparency_demonstration_1.png')).arrayBuffer()).toString('base64');

for (const model of ['google:gemini@3.5-flash-lite', 'google:gemini@3.8-flash', 'google:gemini@3.1-pro']) {
  await timed(`text ${model}`, () => chat({ model, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: '火星ってどんな星？' }], max_tokens: 200 }));
}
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
await timed('search 3.8-flash', () => chat({ model: 'google:gemini@3.8-flash', messages: [{ role: 'user', content: '今日の東京の天気は？一文で' }], web_search_options: {}, max_tokens: 200 }));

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
