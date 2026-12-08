import Anthropic from '@anthropic-ai/sdk';
import { meterClaude } from './meter';
import type { ChatRequest, LlmProvider, SearchAnswer, WebSource } from './types';

/** Bati's conversation model (client decision 2026-11-21, docs/工房とブルーナ_設計.md §14) — a fixed id, never an alias. */
export const CLAUDE_BUDDY_MODEL = 'claude-haiku-5-5';

/**
 * Runware serves Claude on an Anthropic Messages endpoint (client 2026-12-08: Bati's model through Runware, one bill;
 * Haiku 5.5 at the official price, $0.10 / $0.50 per MTok up to 100K). The SDK keeps working unchanged: base URL
 * https://api.runware.ai (the SDK adds /v1/messages), and the key goes as `Authorization: Bearer` (authToken), since
 * Runware does not read `x-api-key`.
 */
export const RUNWARE_ANTHROPIC_BASE = 'https://api.runware.ai';
export function runwareAnthropic(key: string, timeout = 30_000, fetchImpl?: typeof fetch): Anthropic {
  return new Anthropic({ authToken: key, baseURL: RUNWARE_ANTHROPIC_BASE, maxRetries: 1, timeout, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
}

/** Claude declined the turn (`stop_reason: "refusal"`): Haiku 5.5 has no server-side fallback, the caller answers itself. */
export class LlmRefusalError extends Error {
  constructor(readonly category: string | null) {
    super(`refused${category ? ` (${category})` : ''}`);
    this.name = 'LlmRefusalError';
  }
}

/**
 * The conversation must start with the user: leading partner lines (a greeting) move into the system text, the same
 * way as for Gemini. Consecutive lines of the same side are allowed (the API joins them).
 */
export function claudeMessages(req: ChatRequest): { system: string; messages: Anthropic.MessageParam[] } {
  const turns = [...req.history];
  const lead: string[] = [];
  while (turns.length && turns[0].role === 'assistant') lead.push(turns.shift()!.text);
  const messages: Anthropic.MessageParam[] = turns.map((t) => ({ role: t.role, content: t.text }));
  if (!messages.length) messages.push({ role: 'user', content: '…' });
  const system = lead.length ? `${req.system}\n\n（会話の最初にあなたが言ったこと：${lead.join(' / ')}）` : req.system;
  return { system, messages };
}

/**
 * Claude (Haiku 5.5) for Bati's conversation. Adaptive thinking is on by default on Haiku 5.5, so `thinking` is not
 * sent; depth is `effort: "low"`. No `temperature` (Haiku 5.5 rejects non-default sampling values). `max_tokens` leaves
 * room for the thinking: the caller's maxOutputTokens is the visible answer only.
 */
export class ClaudeProvider implements LlmProvider {
  /** 'claude' (Anthropic directly) or 'claude-runware' (the same model through Runware) */
  readonly name: string;
  /** answers sorting and replying in one call (buddyAnswer uses its one-call path) */
  readonly oneCall = true;
  private readonly client: Anthropic;
  constructor(
    apiKey: string,
    private readonly model: string = CLAUDE_BUDDY_MODEL,
    client?: Anthropic,
    name = 'claude',
    /** how hard it thinks (client 2026-12-08: task chains set it per task — a game's code thinks more than a spell) */
    private readonly effort: ClaudeEffort = 'low',
  ) {
    this.client = client ?? new Anthropic({ apiKey, maxRetries: 1, timeout: 30_000 });
    this.name = name;
  }

  /** the same model through Runware (runwareAnthropic) */
  static runware(key: string, model: string = CLAUDE_BUDDY_MODEL, client?: Anthropic, o: { timeoutMs?: number; effort?: ClaudeEffort } = {}): ClaudeProvider {
    return new ClaudeProvider('', model, client ?? runwareAnthropic(key, o.timeoutMs ?? 30_000), 'claude-runware', o.effort ?? 'low');
  }

  private params(req: ChatRequest): Anthropic.MessageCreateParamsNonStreaming {
    const { system, messages } = claudeMessages(req);
    return {
      model: this.model,
      // thinking comes out of the same budget: a small visible answer still needs room to think first
      max_tokens: claudeMaxTokens(req.maxOutputTokens),
      // a JSON task (book / lyrics / spell / game): Claude has no JSON mode here, so it is told; textOf unwraps a fence
      system: req.json ? `${system}\n\n${CLAUDE_JSON_ONLY}` : system,
      messages,
      output_config: { effort: this.effort },
    };
  }

  async chat(req: ChatRequest): Promise<string> {
    const params = this.params(req);
    // a long answer (a game's code) streams: the SDK refuses a non-streamed request this large
    const res = params.max_tokens > CLAUDE_STREAM_ABOVE ? await this.client.messages.stream(params).finalMessage() : await this.client.messages.create(params);
    meterClaude(this.model, res.usage);
    return req.json ? unfence(textOf(res)) : textOf(res);
  }

  /** the answer as it is written (onText gets each new piece); resolves to the whole text */
  async stream(req: ChatRequest, onText: (piece: string) => void): Promise<string> {
    const s = this.client.messages.stream(this.params(req));
    s.on('text', (piece) => onText(piece));
    const res = await s.finalMessage();
    meterClaude(this.model, res.usage);
    return textOf(res);
  }

  /**
   * Bati looks it up (M-R208): the web search server tool, at most CLAUDE_SEARCH_MAX_USES searches per answer (cost).
   * Haiku has no dynamic filtering (the `_20260209` tool's code-run filter is for the larger models), so it gets the
   * basic `_20250305` tool. A paused server turn is sent back once so it can finish.
   */
  async search(req: ChatRequest): Promise<SearchAnswer> {
    const base = this.params(req);
    const params: Anthropic.MessageCreateParamsNonStreaming = {
      ...base,
      tools: [
        /haiku/.test(this.model)
          ? { type: 'web_search_20250305', name: 'web_search', max_uses: CLAUDE_SEARCH_MAX_USES }
          : { type: 'web_search_20260209', name: 'web_search', max_uses: CLAUDE_SEARCH_MAX_USES },
      ],
    };
    let res = await this.client.messages.create(params);
    meterClaude(this.model, res.usage);
    let searches = res.usage?.server_tool_use?.web_search_requests ?? 0;
    if (res.stop_reason === 'pause_turn') {
      const first = res;
      res = await this.client.messages.create({ ...params, messages: [...base.messages, { role: 'assistant', content: first.content }] });
      meterClaude(this.model, res.usage);
      searches += res.usage?.server_tool_use?.web_search_requests ?? 0;
      res = { ...res, content: [...first.content, ...res.content] };
    }
    return { text: textOf(res), sources: claudeSources(res), searches };
  }
}

export type ClaudeEffort = 'low' | 'medium' | 'high';
/** the line a JSON task gets on Claude (no JSON mode on this path) */
export const CLAUDE_JSON_ONLY = 'Reply with the JSON object only: no code fence, no words before or after it.';
/** a request asking more than this many tokens is streamed (the SDK refuses large non-streamed requests) */
export const CLAUDE_STREAM_ABOVE = 16_000;
/** the cap: the visible answer ×3 (thinking shares the budget), at least 400, at most 64K */
export const claudeMaxTokens = (visible: number | undefined) => Math.min(64_000, Math.max(400, (visible ?? 800) * 3));
/** a JSON answer wrapped in a code fence → the JSON */
export const unfence = (t: string) => t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? t;

/** web searches one answer may make (each is billed) */
export const CLAUDE_SEARCH_MAX_USES = 2;

/** the pages the answer cites first, then the pages the search found; no repeats, at most three */
export function claudeSources(res: Anthropic.Message): WebSource[] {
  const found: { url: string; title: string | null }[] = [];
  for (const b of res.content) {
    if (b.type === 'text') for (const c of b.citations ?? []) if (c.type === 'web_search_result_location') found.push({ url: c.url, title: c.title });
  }
  for (const b of res.content) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) found.push({ url: r.url, title: r.title });
  }
  return pickSources(found);
}

/** unique, http(s) only, at most `max` */
export function pickSources(found: { url?: string | null; title?: string | null; domain?: string | null }[], max = 3): WebSource[] {
  const out: WebSource[] = [];
  const seen = new Set<string>();
  for (const f of found) {
    if (!f.url || !/^https?:\/\//i.test(f.url) || seen.has(f.url)) continue;
    let host = '';
    try {
      host = new URL(f.url).hostname.replace(/^www\./, '');
    } catch {
      continue;
    }
    seen.add(f.url);
    const title = (f.title ?? '').trim();
    // Gemini's grounding links pass through a Google redirect; its title is the site's own name
    const domain = (f.domain || (/vertexaisearch|googleusercontent/.test(host) && /^[\w.-]+\.[a-z]{2,}$/i.test(title) ? title : host)).replace(/^www\./, '');
    out.push({ url: f.url, title: (title || domain).slice(0, 80), domain });
    if (out.length >= max) break;
  }
  return out;
}

function textOf(res: Anthropic.Message): string {
  if (res.stop_reason === 'refusal') throw new LlmRefusalError(res.stop_details?.category ?? null);
  const text = res.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
  if (!text) throw new Error(`Claude (${res.model}) returned no text (${res.stop_reason})`);
  return text;
}
