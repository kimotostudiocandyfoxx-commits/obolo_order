import { GoogleGenAI } from '@google/genai';
import { runwareThinking } from './runwareGemini';
import { ClaudeProvider, LlmRefusalError, pickSources } from './claude';
import { meterGemini, reportCost } from './meter';
import { mockSongDesign } from './song';
import { mockSongEdit } from './songEdit';
import type { ChatRequest, LlmProvider, SearchAnswer } from './types';

/**
 * Gemini wants the conversation to start with the user and to alternate: leading partner lines
 * (e.g. the greeting) move into the system text, consecutive lines of the same side are merged.
 */
export function geminiContents(req: ChatRequest): { system: string; contents: { role: 'user' | 'model'; parts: { text: string }[] }[] } {
  const turns = [...req.history];
  const lead: string[] = [];
  while (turns.length && turns[0].role === 'assistant') lead.push(turns.shift()!.text);
  const contents: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
  for (const t of turns) {
    const role = t.role === 'assistant' ? 'model' : 'user';
    const last = contents[contents.length - 1];
    if (last?.role === role) last.parts[0].text += `\n${t.text}`;
    else contents.push({ role, parts: [{ text: t.text }] });
  }
  const system = lead.length ? `${req.system}\n\n（会話の最初にあなたが言ったこと：${lead.join(' / ')}）` : req.system;
  return { system, contents };
}

/** Gemini on Runware (client 2026-12-08: one bill) — the model the probe checked (bati-brain-probe.yml) */
export const RUNWARE_GEMINI_MODEL = 'google:gemini@3.8-flash';
const RUNWARE_CHAT_URL = 'https://api.runware.ai/v1/chat/completions';

/** a public YouTube link (watch, youtu.be, shorts, live) */
export const YOUTUBE_LINK = /https?:\/\/(?:(?:www|m|music)\.)?(?:youtube\.com\/(?:watch\?[^\s]*v=|shorts\/|live\/|embed\/)|youtu\.be\/)[\w-]{6,}[^\s]*/i;

/**
 * Gemini through Runware's OpenAI Chat Completions endpoint (bati-brain-probe, 2026-12-08): plain answers; a web search
 * with `web_search_options` (the pages come back as `annotations`; `tools: [{google_search}]` is rejected); and a public
 * YouTube link read as the video when sent as an `image_url` part (`video_url` / `file` parts are rejected). Inline
 * pictures go as data URLs; inline sound is not taken here (the caller's next provider answers).
 */
export class RunwareGeminiProvider implements LlmProvider {
  readonly name = 'gemini-runware';
  constructor(
    private readonly key: string,
    private readonly model: string = RUNWARE_GEMINI_MODEL,
    private readonly timeoutMs = 45_000,
    private readonly fetcher: typeof fetch = fetch,
    /** the answer's cap when the request sets none (a book chapter / a game's code: none, the model's own) */
    private readonly defaultMax: number | null = 800,
  ) {}

  private async ask(body: Record<string, unknown>): Promise<{ text: string; sources: SearchAnswer['sources']; usage?: { prompt_tokens?: number; completion_tokens?: number } }> {
    const res = await this.fetcher(RUNWARE_CHAT_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.key}` },
      // the thinking counts inside max_tokens on Gemini 3.x (runwareThinking): room on top of the answer's cap
      body: JSON.stringify({ model: this.model, ...body, ...runwareThinking(this.model, typeof body.max_tokens === 'number' ? body.max_tokens : undefined) }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const json = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: string | null; annotations?: { url?: string; title?: string; url_citation?: { url?: string; title?: string } }[] } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
      error?: { message?: string };
    } | null;
    if (!res.ok) throw new Error(`Runware Gemini HTTP ${res.status}: ${json?.error?.message ?? ''}`.trim());
    const m = json?.choices?.[0]?.message;
    const text = (m?.content ?? '').trim();
    if (!text) throw new Error(`Runware Gemini (${this.model}) returned an empty response`);
    const sources = pickSources((m?.annotations ?? []).map((a) => ({ url: a.url_citation?.url ?? a.url, title: a.url_citation?.title ?? a.title })));
    return { text, sources, usage: json?.usage };
  }

  private meter(usage: { prompt_tokens?: number; completion_tokens?: number } | undefined, searches = 0) {
    meterGemini(this.model, usage ? { promptTokenCount: usage.prompt_tokens ?? 0, candidatesTokenCount: usage.completion_tokens ?? 0 } : null, searches);
  }

  private messages(req: ChatRequest) {
    const { system, contents } = geminiContents(req);
    return [{ role: 'system', content: system }, ...contents.map((c) => ({ role: c.role === 'model' ? 'assistant' : 'user', content: c.parts[0].text }))];
  }

  async chat(req: ChatRequest): Promise<string> {
    const max = req.maxOutputTokens ?? this.defaultMax;
    const r = await this.ask({ messages: this.messages(req), ...(max ? { max_tokens: max } : {}), ...(req.json ? { response_format: { type: 'json_object' } } : {}) });
    this.meter(r.usage);
    return r.text;
  }

  async search(req: ChatRequest): Promise<SearchAnswer> {
    const r = await this.ask({ messages: this.messages(req), max_tokens: req.maxOutputTokens ?? 800, web_search_options: {} });
    this.meter(r.usage, 1);
    return { text: r.text, sources: r.sources, searches: 1 };
  }

  async perceive(input: { mime: string; data: Buffer } | { url: string }, prompt: string): Promise<string> {
    let part: { type: 'image_url'; image_url: { url: string } };
    if ('url' in input) part = { type: 'image_url', image_url: { url: input.url } };
    else if (/^image\//.test(input.mime)) part = { type: 'image_url', image_url: { url: `data:${input.mime};base64,${input.data.toString('base64')}` } };
    else throw new Error(`Runware Gemini does not take ${input.mime} here`);
    const r = await this.ask({ messages: [{ role: 'user', content: [part, { type: 'text', text: prompt }] }], max_tokens: 900 });
    this.meter(r.usage);
    return r.text;
  }
}

/**
 * Bati's brain (client 2026-12-08): the conversation from `talk` (Claude Haiku 5.5 through Runware, with the ordinary
 * chain behind it for an outage), while a web search and anything that has to look or listen (a YouTube link, a
 * picture) go quietly to `look` (Gemini). The member never sees the switch: Bati's voice is the same prompt.
 */
export class BatiBrainProvider implements LlmProvider {
  readonly name: string;
  readonly oneCall?: boolean;
  readonly stream?: LlmProvider['stream'];
  readonly search?: LlmProvider['search'];
  readonly perceive?: LlmProvider['perceive'];
  readonly transcribe?: LlmProvider['transcribe'];
  constructor(
    private readonly talk: LlmProvider,
    look: LlmProvider,
  ) {
    this.name = `${talk.name}|look:${look.name}`;
    this.oneCall = talk.oneCall;
    if (talk.stream) this.stream = (req, onText) => talk.stream!(req, onText);
    const searcher = look.search ? look : talk.search ? talk : null;
    if (searcher) this.search = (req) => searcher.search!(req);
    const looker = look.perceive ? look : talk.perceive ? talk : null;
    if (looker) this.perceive = (input, prompt) => looker.perceive!(input, prompt);
    const hearer = look.transcribe ? look : talk.transcribe ? talk : null;
    if (hearer) this.transcribe = (audio, mime) => hearer.transcribe!(audio, mime);
  }
  chat(req: ChatRequest): Promise<string> {
    return this.talk.chat(req);
  }
}

export class GeminiProvider implements LlmProvider {
  readonly name = 'gemini';
  private readonly client: GoogleGenAI;
  /** first model that answers is kept; the rest are fallbacks when a model name is unknown / retired */
  private readonly models: string[];
  constructor(
    apiKey: string,
    model: string | string[],
    /** R17: a cap on the thinking tokens (billed as output) — 0 = none, for short JSON / prose tasks (`?think=N` in a task chain) */
    private readonly o: { thinkingBudget?: number } = {},
  ) {
    this.client = new GoogleGenAI({ apiKey });
    this.models = Array.isArray(model) ? model : [model];
  }
  /** the thinking cap for a model (Pro models cannot turn it off: at least 128) */
  private thinking(model: string) {
    const b = this.o.thinkingBudget;
    if (b == null || !/2\.5|flash|pro/i.test(model)) return {};
    return { thinkingConfig: { thinkingBudget: /pro/i.test(model) ? Math.max(128, b) : b } };
  }
  async chat(req: ChatRequest): Promise<string> {
    const { system, contents } = geminiContents(req);
    let lastErr: unknown;
    for (const model of this.models) {
      try {
        const res = await this.client.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: system,
            temperature: req.temperature ?? 0.9,
            maxOutputTokens: req.maxOutputTokens ?? 800,
            ...(req.json ? { responseMimeType: 'application/json' } : {}),
            ...this.thinking(model),
          },
        });
        meterGemini(model, res.usageMetadata);
        const text = res.text?.trim();
        if (!text) throw new Error(`Gemini (${model}) returned an empty response`);
        return text;
      } catch (e) {
        lastErr = e;
        // only an unknown model name moves on to the next model
        if (!/404|not found|NOT_FOUND|is not supported/i.test(String(e))) throw e;
      }
    }
    throw lastErr;
  }

  /** Bati looks it up (M-R208): Google Search grounding; the pages come from the grounding metadata */
  async search(req: ChatRequest): Promise<SearchAnswer> {
    const { system, contents } = geminiContents(req);
    let lastErr: unknown;
    for (const model of this.models) {
      try {
        const res = await this.client.models.generateContent({
          model,
          contents,
          config: { systemInstruction: system, temperature: req.temperature ?? 0.4, maxOutputTokens: req.maxOutputTokens ?? 800, tools: [{ googleSearch: {} }] },
        });
        meterGemini(model, res.usageMetadata, res.candidates?.[0]?.groundingMetadata?.webSearchQueries?.length ? 1 : 0);
        const text = res.text?.trim();
        if (!text) throw new Error(`Gemini (${model}) returned an empty response`);
        const meta = res.candidates?.[0]?.groundingMetadata;
        const sources = pickSources((meta?.groundingChunks ?? []).map((c) => ({ url: c.web?.uri, title: c.web?.title, domain: c.web?.domain })));
        return { text, sources, searches: meta?.webSearchQueries?.length ? 1 : 0 };
      } catch (e) {
        lastErr = e;
        if (!/404|not found|NOT_FOUND|is not supported/i.test(String(e))) throw e;
      }
    }
    throw lastErr;
  }

  async perceive(input: { mime: string; data: Buffer } | { url: string }, prompt: string): Promise<string> {
    // a public YouTube link is passed as it is (Gemini reads it; nothing is downloaded)
    const media = 'url' in input ? { fileData: { fileUri: input.url } } : { inlineData: { mimeType: input.mime, data: input.data.toString('base64') } };
    let lastErr: unknown;
    for (const model of this.models) {
      try {
        const res = await this.client.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [media, { text: prompt }] }],
          config: { temperature: 0.4, maxOutputTokens: 900, responseMimeType: 'application/json' },
        });
        meterGemini(model, res.usageMetadata);
        const text = res.text?.trim();
        if (!text) throw new Error(`Gemini (${model}) returned an empty response`);
        return text;
      } catch (e) {
        lastErr = e;
        if (!/404|not found|NOT_FOUND|is not supported/i.test(String(e))) throw e;
      }
    }
    throw lastErr;
  }

  async transcribe(audio: Buffer, mime: string): Promise<string> {
    let lastErr: unknown;
    for (const model of this.models) {
      try {
        const res = await this.client.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType: mime, data: audio.toString('base64') } },
                { text: 'この音声で話されている言葉を、そのまま文字に起こしてください。話し言葉のまま、句読点は自然に入れる。説明や前置きは書かず、起こした文だけを出力。タイムスタンプ（00:00 など）、話者名、[音楽] [ノイズ] のような音の説明は書かない。人の声で話された言葉がなければ、何も出力しない。' },
              ],
            },
          ],
          config: { temperature: 0, maxOutputTokens: 600 },
        });
        meterGemini(model, res.usageMetadata);
        return (res.text ?? '').trim();
      } catch (e) {
        lastErr = e;
        if (!/404|not found|NOT_FOUND|is not supported/i.test(String(e))) throw e;
      }
    }
    throw lastErr;
  }
}

/** Fallback provider (spec §2.2/§7.4). Plain fetch to keep the dependency surface small. */
export class OpenAiProvider implements LlmProvider {
  readonly name = 'openai';
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {}
  async chat(req: ChatRequest): Promise<string> {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        model: this.model,
        temperature: req.temperature ?? 0.9,
        max_tokens: req.maxOutputTokens ?? 800,
        ...(req.json ? { response_format: { type: 'json_object' } } : {}),
        messages: [{ role: 'system', content: req.system }, ...req.history.map((t) => ({ role: t.role, content: t.text }))],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI error ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    // the fallback only: priced like a mid model (no OpenAI table; never zero)
    if (json.usage) reportCost({ provider: 'openai', model: this.model, usd: ((json.usage.prompt_tokens ?? 0) * 1 + (json.usage.completion_tokens ?? 0) * 4) / 1e6, units: { in: json.usage.prompt_tokens ?? 0, out: json.usage.completion_tokens ?? 0 }, exact: false });
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('OpenAI returned an empty response');
    return text;
  }
}

/**
 * Offline provider used when no API key is configured (local dev / preview without secrets).
 * Gives in-character canned replies so the Moon UI can be demoed end-to-end.
 */
export class MockProvider implements LlmProvider {
  readonly name = 'mock';
  /** Offline: there is no speech recognition, a fixed line keeps the flow testable. */
  async transcribe(): Promise<string> {
    return 'テストの声です';
  }
  /** Offline: a fixed read keeps the compass testable */
  async perceive(_input: unknown, prompt: string): Promise<string> {
    if (prompt.includes('COMPASS_SPELL')) return mockCompassSpell(prompt);
    const song = prompt.includes('song');
    return JSON.stringify({
      cards: song
        ? [{ group: 'ジャンル', text: 'シティポップ' }, { group: '速さとリズム', text: 'ゆったり' }, { group: '楽器', text: 'ピアノ' }, { group: '声', text: 'やわらかい声' }, { group: '曲の形', text: 'サビから始まる' }, { group: '雰囲気', text: '夜のドライブ' }]
        : [{ group: '絵のタッチ', text: '水彩' }, { group: '絵のタッチ', text: 'にじみ' }, { group: 'キャラ', text: '二頭身' }, { group: '背景', text: '夕暮れの海辺' }, { group: '色と光', text: '逆光' }, { group: '構図', text: '下から見上げる' }, { group: '雰囲気', text: 'なつかしい' }],
    });
  }
  /** Offline: a fixed answer with one made-up page, so the link chips can be seen (no network) */
  async search(req: ChatRequest): Promise<SearchAnswer> {
    const last = [...req.history].reverse().find((t) => t.role === 'user')?.text ?? '';
    return { text: `「${last.slice(0, 20)}」のこと、調べたらこうなんだって！（テスト用の答え）`, sources: [{ title: 'テスト用のページ', url: 'https://example.com/', domain: 'example.com' }], searches: 0 };
  }
  async chat(req: ChatRequest): Promise<string> {
    const last = [...req.history].reverse().find((t) => t.role === 'user')?.text ?? '';
    if (req.system.includes('COMPASS_SPELL')) return mockCompassSpell(req.system);
    if (req.json && req.system.includes('SONG_DESIGN')) return mockSongDesign(last);
    if (req.json && req.system.includes('SONG_EDIT')) return mockSongEdit(last);
    const ja = /[぀-ヿ一-龯]/.test(last) || req.system.includes('あなたは');
    if (req.system.includes('長期記憶') || req.system.includes('long-term memory')) {
      // Offline "summary": keep existing bullets + the user's latest lines.
      const existing = last.split('\n').filter((l) => l.startsWith('- '));
      const said = last
        .split('\n')
        .filter((l) => l.startsWith('USER: '))
        .slice(-3)
        .map((l) => `- ${ja ? 'ユーザーの発言' : 'User said'}: ${l.slice(6, 60)}`);
      return [...new Set([...existing, ...said])].slice(-15).join('\n');
    }
    const pick = <T,>(xs: T[]) => xs[last.length % xs.length];
    return ja
      ? pick([
          `「${last.slice(0, 24)}」かぁ、いいね！🌙 もっと聞かせて！`,
          `なるほど〜！それ、すごく面白いと思う✨ どうしてそう思ったの？`,
          `うんうん、わかるよ。ボクはいつでもキミの味方だからね🎵`,
        ])
      : pick([
          `"${last.slice(0, 24)}" — ooh, tell me more! 🌙`,
          `That's really interesting ✨ What made you think of it?`,
          `I hear you. I'm always on your side 🎵`,
        ]);
  }
}

/** Tries providers in order; returns the first successful answer. */
export class FallbackProvider implements LlmProvider {
  readonly name: string;
  readonly oneCall?: boolean;
  constructor(
    private readonly providers: LlmProvider[],
    private readonly onError?: (provider: string, err: unknown) => void,
  ) {
    this.name = providers.map((p) => p.name).join('>');
    this.oneCall = providers[0]?.oneCall;
  }
  async chat(req: ChatRequest): Promise<string> {
    let lastErr: unknown;
    for (const p of this.providers) {
      try {
        return await p.chat(req);
      } catch (err) {
        // a refusal is an answer, not an outage: the caller handles it (no other model is asked)
        if (err instanceof LlmRefusalError) throw err;
        lastErr = err;
        this.onError?.(p.name, err);
      }
    }
    throw lastErr ?? new Error('No LLM provider configured');
  }

  /** the first provider streams; if it fails before writing anything, the next ones answer in one piece */
  async stream(req: ChatRequest, onText: (piece: string) => void): Promise<string> {
    let lastErr: unknown;
    for (const p of this.providers) {
      let wrote = false;
      try {
        if (p.stream)
          return await p.stream(req, (t) => {
            wrote = true;
            onText(t);
          });
        const text = await p.chat(req);
        onText(text);
        return text;
      } catch (err) {
        if (err instanceof LlmRefusalError || wrote) throw err;
        lastErr = err;
        this.onError?.(p.name, err);
      }
    }
    throw lastErr ?? new Error('No LLM provider configured');
  }

  /** the first provider that can search; an outage moves on to the next one that can (a refusal does not) */
  async search(req: ChatRequest): Promise<SearchAnswer> {
    let lastErr: unknown;
    for (const p of this.providers) {
      if (!p.search) continue;
      try {
        return await p.search(req);
      } catch (err) {
        if (err instanceof LlmRefusalError) throw err;
        lastErr = err;
        this.onError?.(p.name, err);
      }
    }
    throw lastErr ?? new Error('No provider can search');
  }

  /** the first provider that can look or listen; an outage (e.g. Google credits run out) moves on to the next one that can */
  async perceive(input: { mime: string; data: Buffer } | { url: string }, prompt: string): Promise<string> {
    let lastErr: unknown;
    for (const p of this.providers) {
      if (!p.perceive) continue;
      try {
        return await p.perceive(input, prompt);
      } catch (err) {
        lastErr = err;
        this.onError?.(p.name, err);
      }
    }
    throw lastErr ?? new Error('No provider can look or listen');
  }

  async transcribe(audio: Buffer, mime: string): Promise<string> {
    const p = this.providers.find((x) => x.transcribe);
    if (!p?.transcribe) throw new Error('No speech-to-text provider');
    return p.transcribe(audio, mime);
  }
}

export interface LlmConfig {
  /** Bati's conversation (createBuddyLlm): Claude Haiku 5.5 when set (client decision 2026-11-21) */
  anthropicApiKey?: string;
  anthropicModel?: string;
  geminiApiKey?: string;
  geminiModel?: string;
  openaiApiKey?: string;
  openaiModel?: string;
  /** Runware (client 2026-12-08): Bati's Claude, and Gemini behind Google's own endpoint */
  runwareApiKey?: string;
  /** Gemini on Runware (default RUNWARE_GEMINI_MODEL) */
  runwareGeminiModel?: string;
  /** Bati's model (default haiku-runware) */
  batiBrain?: BatiBrain;
  /** Bati's Claude model (default claude-haiku-5-5) */
  haikuModel?: string;
  onError?: (provider: string, err: unknown) => void;
}

/** Build the provider chain from config. With no keys at all, falls back to MockProvider. */
export function createLlm(cfg: LlmConfig): LlmProvider {
  const chain: LlmProvider[] = [];
  // P-AI-1: Flash-Lite for every text call (Bati chat on all planets, song design) — client, 2026-10-06 (cost).
  // The "-latest" alias follows Google's current Flash-Lite, so a retired version never breaks the app.
  // client 2026-12-08 (Google's prepaid credit ran out, 402): every Gemini call on Runware first (one bill), Google's own
  // endpoint only behind it; the compass keeps reading YouTube on Gemini (Runware's)
  if (cfg.runwareApiKey) chain.push(new RunwareGeminiProvider(cfg.runwareApiKey, cfg.runwareGeminiModel || RUNWARE_GEMINI_MODEL));
  if (cfg.geminiApiKey) chain.push(new GeminiProvider(cfg.geminiApiKey, cfg.geminiModel ? [cfg.geminiModel] : ['gemini-flash-lite-latest', 'gemini-2.5-flash-lite']));
  if (cfg.openaiApiKey) chain.push(new OpenAiProvider(cfg.openaiApiKey, cfg.openaiModel || 'gpt-4o-mini'));
  if (chain.length === 0) return new MockProvider();
  return chain.length === 1 ? chain[0] : new FallbackProvider(chain, cfg.onError);
}

/** which model Bati talks with (BATI_BRAIN) */
export type BatiBrain = 'haiku-runware' | 'claude-direct' | 'gemini';

/**
 * Bati's conversation (client 2026-12-08, replacing 2026-11-21's direct key): Claude Haiku 5.5 through Runware, with the
 * ordinary chain behind it for an outage; a web search and anything to look at or listen to (a YouTube link, a picture)
 * go quietly to Gemini — Runware's first (one bill), Google's own behind it. `claude-direct` talks with Anthropic's own
 * endpoint (ANTHROPIC_API_KEY); `gemini` is the ordinary chain alone. Without the key a brain needs, it is the ordinary
 * chain, so the app keeps working.
 */
export function createBuddyLlm(cfg: LlmConfig): LlmProvider {
  const base = createLlm(cfg);
  const brain: BatiBrain = cfg.batiBrain ?? 'haiku-runware';
  const model = cfg.haikuModel || cfg.anthropicModel || undefined;
  const claude =
    brain === 'gemini'
      ? null
      : brain === 'haiku-runware' && cfg.runwareApiKey
        ? ClaudeProvider.runware(cfg.runwareApiKey, model)
        : cfg.anthropicApiKey
          ? new ClaudeProvider(cfg.anthropicApiKey, cfg.anthropicModel || undefined)
          : null;
  if (!claude) return base;
  if (base.name === 'mock') return claude;
  const talk = new FallbackProvider([claude, base], cfg.onError);
  const look = cfg.runwareApiKey ? new FallbackProvider([new RunwareGeminiProvider(cfg.runwareApiKey, cfg.runwareGeminiModel || RUNWARE_GEMINI_MODEL), base], cfg.onError) : base;
  return new BatiBrainProvider(talk, look);
}

/** Offline: the compass's fixed reads (a picture: a watercolour seaside at dusk; a song: a night-drive city pop) */
export function mockCompassSpell(prompt: string): string {
  const song = /listen to the song|song video/.test(prompt);
  return JSON.stringify({
    tags: song
      ? [
          { ja: '夜のドライブ', en: 'a night drive through the city', group: 'theme' },
          { ja: 'シティポップ', en: '1980s city pop', group: 'genre' },
          { ja: 'しっとり', en: 'mellow', group: 'mood' },
          { ja: 'ふつうの速さ', en: 'mid tempo', group: 'tempo' },
          { ja: 'シンセ', en: 'synthesizer', group: 'instrument' },
          { ja: 'ベース', en: 'bass', group: 'instrument' },
          { ja: 'やさしい歌声', en: 'soft vocals', group: 'voice' },
        ]
      : [
          { ja: '夕暮れの海辺', en: 'a seaside at dusk', group: 'theme' },
          { ja: '水彩', en: 'watercolor', group: 'style' },
          { ja: 'なつかしい', en: 'nostalgic', group: 'mood' },
          { ja: 'やわらかい色', en: 'soft pastel colors', group: 'color' },
          { ja: '夕焼け', en: 'sunset light', group: 'light' },
          { ja: '遠くから', en: 'wide view', group: 'composition' },
        ],
  });
}
