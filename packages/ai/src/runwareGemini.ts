import { meterClaude, meterGemini, meterRunware } from './meter';

/**
 * Every Gemini call through Runware (client 2026-12-08: Google AI Studio's prepaid credit ran out — 402 — and every
 * Gemini service moves to Runware, one bill). Google's own endpoint is kept only as the last fallback.
 *
 *  - text / pictures / a YouTube link in, text out: Runware's OpenAI Chat Completions endpoint, Gemini AIR ids
 *  - pictures out (Gemini image): Runware's image task, Nano Banana (Gemini's image model on Runware) — see images.ts
 *  - speech out (Gemini TTS): Runware's audioInference task, Gemini Flash TTS
 */
export const RUNWARE_CHAT_COMPLETIONS = 'https://api.runware.ai/v1/chat/completions';
export const RUNWARE_TASKS = 'https://api.runware.ai/v1';
/** Gemini's image model on Runware (Nano Banana 2 Lite, the app's art-lab pick) */
export const RUNWARE_GEMINI_IMAGE_MODEL = 'google:nano-banana@2-lite';
/** Gemini TTS on Runware */
export const RUNWARE_GEMINI_TTS_MODEL = 'google:gemini@3.8-flash-tts';

/** the Runware key from the environment (RUNWARE_API_KEY, else the look's key, which production always sets) */
export function runwareKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env.RUNWARE_API_KEY || env.LOOK_RUNWARE_KEY || undefined;
}

/**
 * Gemini 3.x on Runware thinks before it answers, and its `max_tokens` counts the thinking too (probe 2026-12-08: a
 * 200-token cap left 8–30 tokens of answer, finish "length"; even reasoning_effort "none" thought ~190 tokens). So a cap
 * asked for the answer gets this much room on top, and the thinking is kept low. Flash-Lite does not think.
 */
export const RUNWARE_THINK_ROOM = 4096;
/**
 * Gemini Pro on Runware refuses `response_format: json_object` ("Missing required parameter: 'jsonSchema'", haiku-bakeoff
 * 2026-12-08) — so a game's full chain on Pro failed every time and fell to Flash. Pro gets the JSON from the instructions.
 */
export const runwareJsonFormat = (model: string, json: boolean) => (json && !/pro/i.test(model) ? { response_format: { type: 'json_object' } } : {});
export function runwareThinking(model: string, maxTokens: number | undefined): { max_tokens?: number; reasoning_effort?: 'low' } {
  const lite = /lite/i.test(model);
  return { ...(maxTokens ? { max_tokens: maxTokens + (lite ? 0 : RUNWARE_THINK_ROOM) } : {}), ...(lite ? {} : { reasoning_effort: 'low' as const }) };
}

/** a Google Gemini model name → the closest Gemini on Runware (an AIR id passes through unchanged) */
export function runwareGeminiModelFor(model: string, env: NodeJS.ProcessEnv = process.env): string {
  const m = model.trim();
  if (/^google:/i.test(m)) return m;
  if (/tts/i.test(m)) return env.RUNWARE_GEMINI_TTS_MODEL || RUNWARE_GEMINI_TTS_MODEL;
  if (/image/i.test(m)) return RUNWARE_GEMINI_IMAGE_MODEL;
  if (/pro/i.test(m)) return env.RUNWARE_GEMINI_PRO_MODEL || 'google:gemini@3.1-pro';
  if (/flash-lite|lite/i.test(m)) return env.RUNWARE_GEMINI_LITE_MODEL || 'google:gemini@3.5-flash-lite';
  return env.RUNWARE_GEMINI_MODEL || 'google:gemini@3.8-flash';
}

type GPart = { text?: string; inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; mimeType?: string; data?: string }; fileData?: { fileUri?: string; mimeType?: string }; file_data?: { file_uri?: string; fileUri?: string } };
type GContent = { role?: string; parts?: GPart[] };
export type GeminiBody = {
  contents?: GContent[];
  systemInstruction?: { parts?: GPart[] } | string;
  system_instruction?: { parts?: GPart[] };
  generationConfig?: { temperature?: number; maxOutputTokens?: number; responseMimeType?: string; responseSchema?: unknown; responseModalities?: string[]; seed?: number; topP?: number; [k: string]: unknown };
  tools?: unknown[];
};

/** a request Runware's chat endpoint can answer: text out only (pictures / speech out go to their own tasks) */
export function runwareCanAnswer(body: GeminiBody): boolean {
  const mod = body.generationConfig?.responseModalities ?? [];
  if (mod.some((x) => /image|audio/i.test(x))) return false;
  // inline sound / video bytes are not taken by Runware's chat endpoint
  for (const c of body.contents ?? []) for (const p of c.parts ?? []) {
    const mime = p.inlineData?.mimeType ?? p.inline_data?.mime_type ?? p.inline_data?.mimeType;
    if (mime && !/^image\//i.test(mime)) return false;
  }
  return true;
}

const partsText = (parts?: GPart[]) => (parts ?? []).map((p) => p.text ?? '').join('');

/** a Gemini generateContent body → a Chat Completions body for Runware */
export function toRunwareChat(model: string, body: GeminiBody): Record<string, unknown> {
  const sysRaw = typeof body.systemInstruction === 'string' ? body.systemInstruction : partsText(body.systemInstruction?.parts ?? body.system_instruction?.parts);
  const g = body.generationConfig ?? {};
  const json = /json/i.test(g.responseMimeType ?? '');
  const schema = g.responseSchema ? `\n\nReply with JSON only, matching this schema (Gemini schema notation):\n${JSON.stringify(g.responseSchema)}` : json ? '\n\nReply with JSON only.' : '';
  const system = `${sysRaw}${schema}`.trim();
  const messages: Record<string, unknown>[] = system ? [{ role: 'system', content: system }] : [];
  for (const c of body.contents ?? []) {
    const content: Record<string, unknown>[] = [];
    for (const p of c.parts ?? []) {
      if (p.text != null) content.push({ type: 'text', text: p.text });
      const inl = p.inlineData ?? (p.inline_data ? { mimeType: p.inline_data.mime_type ?? p.inline_data.mimeType, data: p.inline_data.data } : undefined);
      if (inl?.data) content.push({ type: 'image_url', image_url: { url: `data:${inl.mimeType ?? 'image/jpeg'};base64,${inl.data}` } });
      const uri = p.fileData?.fileUri ?? p.file_data?.file_uri ?? p.file_data?.fileUri;
      // a YouTube link is read as the video when sent as an image_url part (bati-brain-probe, 2026-12-08)
      if (uri) content.push({ type: 'image_url', image_url: { url: uri } });
    }
    const onlyText = content.every((x) => x.type === 'text');
    messages.push({ role: c.role === 'model' ? 'assistant' : 'user', content: onlyText ? content.map((x) => x.text).join('\n') : content });
  }
  const search = (body.tools ?? []).some((t) => t && typeof t === 'object' && ('googleSearch' in t || 'google_search' in t));
  const air = runwareGeminiModelFor(model);
  return {
    model: air,
    messages,
    ...runwareThinking(air, g.maxOutputTokens),
    ...(g.temperature != null ? { temperature: g.temperature } : {}),
    ...(g.topP != null ? { top_p: g.topP } : {}),
    ...(g.seed != null ? { seed: g.seed } : {}),
    ...runwareJsonFormat(air, json),
    ...(search ? { web_search_options: {} } : {}),
  };
}

type ChatJson = { choices?: { message?: { content?: string | null; annotations?: { url?: string; title?: string; url_citation?: { url?: string; title?: string } }[] }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string } };

/** Runware's answer in Gemini's response shape (candidates / usageMetadata / grounding chunks), so callers do not change */
export function toGeminiResponse(j: ChatJson, model: string): Record<string, unknown> {
  const m = j.choices?.[0]?.message;
  let text = (m?.content ?? '').trim();
  // a JSON answer wrapped in a code fence
  const fence = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) text = fence[1];
  const chunks = (m?.annotations ?? []).map((a) => ({ web: { uri: a.url_citation?.url ?? a.url, title: a.url_citation?.title ?? a.title } })).filter((c) => c.web.uri);
  return {
    candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP', ...(chunks.length ? { groundingMetadata: { groundingChunks: chunks, webSearchQueries: ['web'] } } : {}) }],
    usageMetadata: { promptTokenCount: j.usage?.prompt_tokens ?? 0, candidatesTokenCount: j.usage?.completion_tokens ?? 0 },
    modelVersion: model,
  };
}

/** one Gemini generateContent request answered on Runware (Gemini's response shape back) */
export async function geminiOnRunware(key: string, model: string, body: GeminiBody, o: { timeoutMs?: number; fetcher?: typeof fetch } = {}): Promise<Record<string, unknown>> {
  const req = toRunwareChat(model, body);
  const res = await (o.fetcher ?? fetch)(RUNWARE_CHAT_COMPLETIONS, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify(req),
    signal: AbortSignal.timeout(o.timeoutMs ?? 90_000),
  });
  const j = (await res.json().catch(() => null)) as ChatJson | null;
  if (!res.ok || !j) throw new Error(`Runware Gemini HTTP ${res.status}: ${j?.error?.message ?? ''}`.trim());
  if (!(j.choices?.[0]?.message?.content ?? '').trim()) throw new Error(`Runware Gemini (${String(req.model)}) returned an empty response`);
  // booked here at the Runware model's own price (GEMINI_PRICES has the AIR ids); `metered` stops the caller's
  // meteredGemini from booking it again at the old Google model's price
  meterGemini(String(req.model), { promptTokenCount: j.usage?.prompt_tokens ?? 0, candidatesTokenCount: j.usage?.completion_tokens ?? 0 }, req.web_search_options ? 1 : 0);
  return { ...toGeminiResponse(j, String(req.model)), metered: true };
}

/**
 * The same Gemini generateContent body answered by Claude on Runware (client 2026-12-08: text work where Haiku is as good
 * and cheaper — the MV storyboard). Pictures go as image blocks; a JSON / schema request is told so in the system text.
 * Gemini's response shape back, already metered.
 */
export async function geminiBodyOnClaude(key: string, model: string, body: GeminiBody, o: { timeoutMs?: number; effort?: 'low' | 'medium' | 'high'; fetcher?: typeof fetch } = {}): Promise<Record<string, unknown>> {
  const chat = toRunwareChat('gemini-flash', body);
  const msgs = (chat.messages as { role: string; content: string | { type: string; text?: string; image_url?: { url: string } }[] }[]) ?? [];
  const system = msgs.filter((m) => m.role === 'system').map((m) => String(m.content)).join('\n');
  const json = !!body.generationConfig?.responseMimeType?.includes('json') || !!body.generationConfig?.responseSchema;
  const messages = msgs
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content:
        typeof m.content === 'string'
          ? m.content
          : m.content.map((p) => {
              if (p.type === 'text') return { type: 'text', text: p.text ?? '' };
              const d = p.image_url?.url.match(/^data:([^;]+);base64,(.*)$/);
              return d ? { type: 'image', source: { type: 'base64', media_type: d[1], data: d[2] } } : { type: 'image', source: { type: 'url', url: p.image_url?.url ?? '' } };
            }),
    }));
  const visible = body.generationConfig?.maxOutputTokens ?? 2000;
  const res = await (o.fetcher ?? fetch)('https://api.runware.ai/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}`, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model,
      max_tokens: Math.min(64_000, Math.max(800, visible * 2)),
      ...(system || json ? { system: [system, json ? 'Reply with the JSON object only: no code fence, no words before or after it.' : ''].filter(Boolean).join('\n\n') } : {}),
      messages,
      output_config: { effort: o.effort ?? 'low' },
    }),
    signal: AbortSignal.timeout(o.timeoutMs ?? 90_000),
  });
  const j = (await res.json().catch(() => null)) as { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; stop_reason?: string; error?: { message?: string } } | null;
  if (!res.ok || !j) throw new Error(`Runware Claude HTTP ${res.status}: ${j?.error?.message ?? ''}`.trim());
  if (j.stop_reason === 'refusal') throw new Error(`Runware Claude (${model}) refused`);
  let text = (j.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('').trim();
  text = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? text;
  if (!text) throw new Error(`Runware Claude (${model}) returned no text (${j.stop_reason ?? ''})`);
  meterClaude(model, j.usage ?? null);
  return { candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: j.usage?.input_tokens ?? 0, candidatesTokenCount: j.usage?.output_tokens ?? 0 }, modelVersion: model, metered: true };
}

const GOOGLE_GENERATE = /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/([^:/?]+):generateContent/;

/**
 * A drop-in for `fetch` at the app's direct Gemini calls: a generateContent request goes to Runware first (Gemini's
 * response shape back, so the caller's parsing and metering stay as they are), Google's own endpoint only when
 * Runware can not take it (pictures / speech out, inline sound) or fails. Anything else passes straight to fetch.
 */
export async function geminiFetch(input: string | URL, init?: RequestInit, o: { key?: string; fetcher?: typeof fetch; /** a Claude model on Runware to try first (text work, e.g. the storyboard) */ claude?: string | null } = {}): Promise<Response> {
  const url = String(input);
  const fetcher = o.fetcher ?? fetch;
  const m = url.match(GOOGLE_GENERATE);
  const key = o.key ?? runwareKeyFromEnv();
  if (!m || !key || typeof init?.body !== 'string') return fetcher(input, init);
  let body: GeminiBody;
  try {
    body = JSON.parse(init.body) as GeminiBody;
  } catch {
    return fetcher(input, init);
  }
  if (!runwareCanAnswer(body)) return fetcher(input, init);
  if (o.claude) {
    try {
      const json = await geminiBodyOnClaude(key, o.claude, body, { fetcher });
      return new Response(JSON.stringify(json), { status: 200, headers: { 'content-type': 'application/json' } });
    } catch (e) {
      console.warn(`[gemini→claude] ${String(e).slice(0, 200)}; trying Gemini on Runware`);
    }
  }
  try {
    const json = await geminiOnRunware(key, decodeURIComponent(m[1]), body, { fetcher });
    return new Response(JSON.stringify(json), { status: 200, headers: { 'content-type': 'application/json' } });
  } catch (e) {
    // Google's own endpoint as the last try (its 402 / error comes back to the caller as before)
    console.warn(`[gemini→runware] ${String(e).slice(0, 200)}; trying Google`);
    return fetcher(input, init);
  }
}

/** Gemini TTS on Runware: the words (with their delivery), a prebuilt Gemini voice → the audio (mp3) */
export async function runwareGeminiSpeech(
  key: string,
  r: { text: string; voice?: string; style?: string; model?: string },
  o: { timeoutMs?: number; fetcher?: typeof fetch } = {},
): Promise<{ data: Buffer; mime: string; cost?: number }> {
  const fetcher = o.fetcher ?? fetch;
  const model = r.model ? runwareGeminiModelFor(r.model) : RUNWARE_GEMINI_TTS_MODEL;
  const taskUUID = crypto.randomUUID();
  const res = await fetcher(RUNWARE_TASKS, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify([
      {
        taskType: 'audioInference',
        taskUUID,
        model,
        speech: { text: r.text, ...(r.voice ? { voice: r.voice } : {}) },
        ...(r.style ? { settings: { style: r.style } } : {}),
        outputType: 'URL',
        outputFormat: 'MP3',
        includeCost: true,
      },
    ]),
    signal: AbortSignal.timeout(o.timeoutMs ?? 120_000),
  });
  const j = (await res.json().catch(() => ({}))) as { data?: { taskUUID?: string; audioURL?: string; audioBase64Data?: string; cost?: number; status?: string }[]; errors?: unknown[] };
  if (j.errors?.length || !res.ok) throw new Error(`Runware TTS ${res.status} ${JSON.stringify(j.errors ?? j).slice(0, 200)}`);
  let d = j.data?.find((x) => x.taskUUID === taskUUID) ?? j.data?.[0];
  // still being made: ask for it by its task
  const until = Date.now() + (o.timeoutMs ?? 120_000);
  while (d && !d.audioURL && !d.audioBase64Data && Date.now() < until) {
    await new Promise((ok) => setTimeout(ok, 2500));
    const p = await fetcher(RUNWARE_TASKS, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify([{ taskType: 'getResponse', taskUUID }]), signal: AbortSignal.timeout(20_000) });
    const pj = (await p.json().catch(() => ({}))) as typeof j;
    if (pj.errors?.length) throw new Error(`Runware TTS ${JSON.stringify(pj.errors).slice(0, 200)}`);
    d = pj.data?.find((x) => x.taskUUID === taskUUID) ?? d;
    if (d?.status === 'error') throw new Error(`Runware TTS ${JSON.stringify(d).slice(0, 200)}`);
  }
  if (!d || (!d.audioURL && !d.audioBase64Data)) throw new Error('Runware TTS: no audio came back');
  meterRunware(model, [d]);
  const cost = typeof d.cost === 'number' ? { cost: d.cost } : {};
  if (d.audioBase64Data) return { data: Buffer.from(d.audioBase64Data, 'base64'), mime: 'audio/mpeg', ...cost };
  const a = await fetcher(d.audioURL!, { signal: AbortSignal.timeout(60_000) });
  if (!a.ok) throw new Error(`Runware TTS audio ${a.status}`);
  return { data: Buffer.from(await a.arrayBuffer()), mime: a.headers.get('content-type') ?? 'audio/mpeg', ...cost };
}
