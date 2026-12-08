// Bati's brain on Runware (client 2026-12-08): does Runware serve Claude Haiku 5.5 (plain reply, a tool call, streaming,
// the web search tool) and Gemini with Google Search grounding? Prints status, model, latency, token use and whether
// sources came back — never a key, never the whole answer (its first 60 characters only). Run by bati-brain-probe.yml.
// Keys: RUNWARE_API_KEY (Runware), GEMINI_API_KEY (Google, for the direct comparison).
const RW = process.env.RUNWARE_API_KEY;
const GK = process.env.GEMINI_API_KEY;
const HAIKU = process.env.HAIKU_MODEL || 'claude-haiku-5-5';
const GEM = process.env.GEMINI_RW_MODEL || 'google:gemini@3.8-flash';
const SYSTEM = 'あなたは「バティ」。10代の友だちのように、やさしく短く話す相棒。日本語で2文まで。';
const short = (s) => String(s ?? '').replace(/\s+/g, ' ').slice(0, 60);

async function timed(label, fn) {
  const t0 = Date.now();
  try {
    const r = await fn();
    console.log(`${label}: ${JSON.stringify({ ms: Date.now() - t0, ...r })}`);
  } catch (e) {
    console.log(`${label}: FAILED after ${Date.now() - t0} ms — ${short(e.message)}`);
  }
}

async function post(url, headers, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${short(json?.error?.message ?? json?.message ?? text)}`);
  return json;
}

const rwClaude = { authorization: `Bearer ${RW}`, 'anthropic-version': '2023-06-01' };
const usageOf = (u) => (u ? { in: u.input_tokens ?? u.prompt_tokens, out: u.output_tokens ?? u.completion_tokens, cost: u.cost ?? undefined } : null);

if (RW) {
  await timed('1 haiku plain', async () => {
    const j = await post('https://api.runware.ai/v1/messages', rwClaude, {
      model: HAIKU,
      max_tokens: 600,
      system: SYSTEM,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: '今日ちょっと疲れたー' }],
    });
    return { status: 'ok', model: j.model, stop: j.stop_reason, usage: usageOf(j.usage), text: short(j.content?.filter((b) => b.type === 'text').map((b) => b.text).join('')) };
  });
  await timed('1b haiku thinking off', async () => {
    const j = await post('https://api.runware.ai/v1/messages', rwClaude, {
      model: HAIKU,
      max_tokens: 300,
      system: SYSTEM,
      thinking: { type: 'disabled' },
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: '土星ってどんな星？' }],
    });
    return { status: 'ok', model: j.model, stop: j.stop_reason, usage: usageOf(j.usage), text: short(j.content?.filter((b) => b.type === 'text').map((b) => b.text).join('')) };
  });
  await timed('2 haiku tool call', async () => {
    const j = await post('https://api.runware.ai/v1/messages', rwClaude, {
      model: HAIKU,
      max_tokens: 600,
      system: 'ユーザーの頼みを、必ずツールを1つ呼んで答える。',
      output_config: { effort: 'low' },
      tools: [{ name: 'go_planet', description: '惑星へ移動する', input_schema: { type: 'object', properties: { planet: { type: 'string', enum: ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] } }, required: ['planet'] } }],
      tool_choice: { type: 'any' },
      messages: [{ role: 'user', content: '火星に行きたい' }],
    });
    const use = j.content?.find((b) => b.type === 'tool_use');
    return { status: 'ok', stop: j.stop_reason, tool: use ? `${use.name}(${JSON.stringify(use.input)})` : null, usage: usageOf(j.usage) };
  });
  await timed('3 haiku stream', async () => {
    const t0 = Date.now();
    const res = await fetch('https://api.runware.ai/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...rwClaude },
      body: JSON.stringify({ model: HAIKU, max_tokens: 600, stream: true, system: SYSTEM, output_config: { effort: 'low' }, messages: [{ role: 'user', content: 'おすすめの曲ある？' }] }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${short(await res.text())}`);
    let first = null;
    let events = 0;
    let text = '';
    const dec = new TextDecoder();
    for await (const chunk of res.body) {
      const s = dec.decode(chunk);
      for (const line of s.split('\n')) {
        if (!line.startsWith('data:')) continue;
        events++;
        try {
          const e = JSON.parse(line.slice(5));
          if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') {
            if (first === null) first = Date.now() - t0;
            text += e.delta.text;
          }
        } catch {}
      }
    }
    return { status: 'ok', firstTextMs: first, events, text: short(text) };
  });
  await timed('4 haiku web_search tool (Runware)', async () => {
    const j = await post('https://api.runware.ai/v1/messages', rwClaude, {
      model: HAIKU,
      max_tokens: 1200,
      system: SYSTEM,
      output_config: { effort: 'low' },
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 1 }],
      messages: [{ role: 'user', content: '今日の東京の天気を調べて' }],
    });
    const results = (j.content ?? []).filter((b) => b.type === 'web_search_tool_result').flatMap((b) => (Array.isArray(b.content) ? b.content : []));
    return { status: 'ok', stop: j.stop_reason, searches: j.usage?.server_tool_use?.web_search_requests ?? 0, sources: results.length, usage: usageOf(j.usage), text: short(j.content?.filter((b) => b.type === 'text').map((b) => b.text).join('')) };
  });
  // Gemini on Runware's Chat Completions endpoint: plain, then three ways a search could be asked for
  const gemTry = (label, extra) =>
    timed(label, async () => {
      const j = await post('https://api.runware.ai/v1/chat/completions', { authorization: `Bearer ${RW}` }, {
        model: GEM,
        max_tokens: 400,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: extra ? '今日の東京の天気を調べて教えて' : '土星ってどんな星？' },
        ],
        ...(extra ?? {}),
      });
      const m = j.choices?.[0]?.message ?? {};
      const ann = m.annotations ?? j.citations ?? j.grounding_metadata ?? j.groundingMetadata ?? null;
      return { status: 'ok', model: j.model, usage: usageOf(j.usage), sources: Array.isArray(ann) ? ann.length : ann ? 'object' : 0, keys: Object.keys(j).join(','), text: short(m.content) };
    });
  await gemTry('5 gemini (Runware) plain', null);
  await gemTry('6 gemini (Runware) tools google_search', { tools: [{ google_search: {} }] });
  await gemTry('7 gemini (Runware) web_search_options', { web_search_options: {} });
  await gemTry('8 gemini (Runware) tools type web_search', { tools: [{ type: 'web_search' }] });
  // the compass reads YouTube by its link (Gemini video input): can Runware's Gemini take a YouTube URL?
  const YT = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
  const ytTry = (label, part) =>
    timed(label, async () => {
      const j = await post('https://api.runware.ai/v1/chat/completions', { authorization: `Bearer ${RW}` }, {
        model: GEM,
        max_tokens: 300,
        messages: [{ role: 'user', content: [part, { type: 'text', text: 'この動画に映っている動物と場所を一言で教えて' }] }],
      });
      return { status: 'ok', usage: usageOf(j.usage), text: short(j.choices?.[0]?.message?.content) };
    });
  await ytTry('8b gemini (Runware) youtube as video_url', { type: 'video_url', video_url: { url: YT } });
  await ytTry('8c gemini (Runware) youtube as file', { type: 'file', file: { file_data: YT } });
  await ytTry('8d gemini (Runware) youtube as image_url', { type: 'image_url', image_url: { url: YT } });
} else console.log('no RUNWARE_API_KEY');

if (GK) {
  await timed('9 gemini direct grounding', async () => {
    const model = process.env.GEMINI_DIRECT_MODEL || 'gemini-2.5-flash';
    const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': GK }, {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: '今日の東京の天気を調べて教えて' }] }],
      tools: [{ googleSearch: {} }],
      generationConfig: { maxOutputTokens: 400 },
    });
    const c = j.candidates?.[0];
    const chunks = c?.groundingMetadata?.groundingChunks ?? [];
    return { status: 'ok', model, sources: chunks.length, queries: c?.groundingMetadata?.webSearchQueries?.length ?? 0, usage: j.usageMetadata ? { in: j.usageMetadata.promptTokenCount, out: j.usageMetadata.candidatesTokenCount } : null, text: short(c?.content?.parts?.map((p) => p.text).join('')) };
  });
  await timed('9b gemini direct youtube (the compass path)', async () => {
    const model = process.env.GEMINI_DIRECT_MODEL || 'gemini-2.5-flash';
    const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': GK }, {
      contents: [{ role: 'user', parts: [{ fileData: { fileUri: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' } }, { text: 'この動画に映っている動物と場所を一言で教えて' }] }],
      generationConfig: { maxOutputTokens: 300 },
    });
    return { status: 'ok', model, text: short(j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('')) };
  });
  await timed('10 gemini direct plain', async () => {
    const model = process.env.GEMINI_DIRECT_MODEL || 'gemini-2.5-flash';
    const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': GK }, {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: '今日ちょっと疲れたー' }] }],
      generationConfig: { maxOutputTokens: 300 },
    });
    return { status: 'ok', model, usage: j.usageMetadata ? { in: j.usageMetadata.promptTokenCount, out: j.usageMetadata.candidatesTokenCount } : null, text: short(j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('')) };
  });
} else console.log('no GEMINI_API_KEY');
