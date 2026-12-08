import { ClaudeProvider, type ClaudeEffort } from './claude';
import { FallbackProvider, GeminiProvider, MockProvider, OpenAiProvider, RunwareGeminiProvider } from './providers';
import { runwareGeminiModelFor } from './runwareGemini';
import type { ChatRequest, LlmProvider } from './types';

/**
 * A per-task model setting (client 2026-11-25: books and games on Gemini now, Claude later by config only). A spec is a
 * comma-separated chain of `provider:model`, tried in order — any failure of one (a timeout, a quota, an outage) moves
 * on to the next. Providers: gemini, claude, openai. A step whose key is not set is skipped; nothing usable → the mock.
 *   NOVEL_MODEL=gemini:gemini-2.5-flash,gemini:gemini-flash-latest
 *   GAME_MODEL=gemini:gemini-2.5-pro,gemini:gemini-2.5-flash      (later: claude:claude-opus-…,gemini:gemini-2.5-pro)
 *   LYRICS_MODEL=gemini:gemini-2.5-flash,gemini:gemini-flash-latest
 */
export const TASK_MODEL_DEFAULTS = {
  /**
   * a book's chapters: Flash-class (long Japanese prose, cheap). Stays on Gemini (haiku-bakeoff 2026-12-08: Haiku's
   * chapters read well but came out about half as long, ~1,300 characters, even when 2,000–3,000 was asked)
   */
  novel: 'gemini:gemini-2.5-flash?think=0,gemini:gemini-flash-latest?think=0',
  /** a game's code: Pro-class, Flash behind it for a timeout / the quota */
  game: 'gemini:gemini-2.5-pro,gemini:gemini-2.5-flash',
  /** R17: the first game's template values (a tiny JSON) */
  gameTrial: 'gemini:gemini-2.5-flash-lite?think=0,gemini:gemini-2.5-flash?think=0',
  /** R17: a member's own game and every tweak, first */
  gameCheap: 'claude:claude-haiku-5-5?effort=medium,gemini:gemini-2.5-flash?think=4096,gemini:gemini-flash-latest?think=4096',
  /** R13: a song's lyrics with metatags (Japanese, short, JSON): Flash-class; Claude later by LYRICS_MODEL only */
  lyrics: 'claude:claude-haiku-5-5?effort=low,gemini:gemini-2.5-flash?think=0,gemini:gemini-flash-latest?think=0',
  /** R14: every スペル is built by the model first (short JSON, must be quick): Flash-class; Claude by SPELL_MODEL */
  spell: 'claude:claude-haiku-5-5?effort=low,gemini:gemini-2.5-flash?think=0,gemini:gemini-flash-latest?think=0',
} as const;
export type TaskName = keyof typeof TASK_MODEL_DEFAULTS;

export type ModelStep = {
  provider: 'gemini' | 'claude' | 'openai';
  model: string;
  /** R17: `?think=N` — a Gemini step's thinking cap */
  think?: number;
  /** client 2026-12-08: `?effort=low|medium|high` — a Claude step's effort (default low) */
  effort?: ClaudeEffort;
};
/** `model?think=N&effort=…` → the model and its options */
function options(step: ModelStep): ModelStep {
  const m = step.model.match(/^([^?]+)\?(.*)$/);
  if (!m) return step;
  const think = m[2].match(/(?:^|&)think=(\d+)/);
  const effort = m[2].match(/(?:^|&)effort=(low|medium|high)\b/);
  return { ...step, model: m[1].trim(), ...(think ? { think: Number(think[1]) } : {}), ...(effort ? { effort: effort[1] as ClaudeEffort } : {}) };
}
export function parseModelSpec(spec: string): ModelStep[] {
  return spec
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .flatMap((s): ModelStep[] => {
      const m = s.match(/^(gemini|claude|anthropic|openai):(.+)$/i);
      if (!m) return /^gemini|^claude|^gpt/i.test(s) ? [options({ provider: /^claude/i.test(s) ? 'claude' : /^gpt/i.test(s) ? 'openai' : 'gemini', model: s })] : [];
      const p = m[1].toLowerCase();
      return [options({ provider: p === 'anthropic' ? 'claude' : (p as ModelStep['provider']), model: m[2].trim() })];
    });
}

/** a provider that gives up after `ms` (so a slow Pro call falls back to Flash) */
export class TimeoutProvider implements LlmProvider {
  readonly name: string;
  constructor(
    private readonly inner: LlmProvider,
    private readonly ms: number,
  ) {
    this.name = inner.name;
  }
  chat(req: ChatRequest): Promise<string> {
    return Promise.race([this.inner.chat(req), new Promise<never>((_, no) => setTimeout(() => no(new Error(`${this.inner.name} timed out after ${this.ms} ms`)), this.ms))]);
  }
}

export function createTaskLlm(spec: string, keys: { geminiApiKey?: string; anthropicApiKey?: string; openaiApiKey?: string; runwareApiKey?: string }, o: { timeoutMs?: number; onError?: (provider: string, err: unknown) => void } = {}): LlmProvider {
  const chain: LlmProvider[] = [];
  const steps = parseModelSpec(spec);
  const add = (p: LlmProvider, name: string) => {
    const named = Object.assign(Object.create(Object.getPrototypeOf(p)), p, { name }) as LlmProvider;
    chain.push(o.timeoutMs ? new TimeoutProvider(named, o.timeoutMs) : named);
  };
  // client 2026-12-08 (Google's prepaid credit ran out, 402): each step on Runware first, in the spec's order (one
  // bill) — a Gemini step on the closest Gemini there, a Claude step on Anthropic's Messages endpoint there (same price;
  // client 2026-12-08: Haiku where it is as good and cheaper). Every step of the chain is kept behind those.
  if (keys.runwareApiKey) {
    const seen = new Set<string>();
    const wait = o.timeoutMs ? o.timeoutMs + 5_000 : 180_000;
    for (const s of steps) {
      if (s.provider === 'claude') {
        if (seen.has(s.model)) continue;
        seen.add(s.model);
        add(ClaudeProvider.runware(keys.runwareApiKey, s.model, undefined, { timeoutMs: wait, effort: s.effort }), `runware:${s.model}`);
        continue;
      }
      if (s.provider !== 'gemini') continue;
      const air = runwareGeminiModelFor(s.model);
      if (seen.has(air)) continue;
      seen.add(air);
      add(new RunwareGeminiProvider(keys.runwareApiKey, air, wait, fetch, null), `runware:${air}`);
    }
  }
  for (const s of steps) {
    const p =
      s.provider === 'gemini' && keys.geminiApiKey
        ? new GeminiProvider(keys.geminiApiKey, s.model, s.think != null ? { thinkingBudget: s.think } : {})
        : s.provider === 'claude' && keys.anthropicApiKey
          ? new ClaudeProvider(keys.anthropicApiKey, s.model, undefined, 'claude', s.effort ?? 'low')
          : s.provider === 'openai' && keys.openaiApiKey
            ? new OpenAiProvider(keys.openaiApiKey, s.model)
            : null;
    if (!p) continue;
    add(p, `${s.provider}:${s.model}`);
  }
  if (!chain.length) return new MockProvider();
  return chain.length === 1 ? chain[0] : new FallbackProvider(chain, o.onError);
}
