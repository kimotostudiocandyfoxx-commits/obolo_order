import { afterEach, describe, expect, it, vi } from 'vitest';
import { claudeMaxTokens, ClaudeProvider, CLAUDE_STREAM_ABOVE, unfence } from './claude';
import { meteredGemini, setCostSink, type CostEvent } from './meter';
import { geminiFetch } from './runwareGemini';
import { createTaskLlm, parseModelSpec } from './task';

/** client 2026-12-08: Haiku on Runware where it is as good as Gemini and cheaper (scripts/haiku-bakeoff) */
describe('Haiku task chains', () => {
  afterEach(() => setCostSink(null));

  it('`?effort=` is a Claude step option, next to `?think=`', () => {
    expect(parseModelSpec('claude:claude-haiku-5-5?effort=medium,gemini:gemini-2.5-flash?think=0')).toEqual([
      { provider: 'claude', model: 'claude-haiku-5-5', effort: 'medium' },
      { provider: 'gemini', model: 'gemini-2.5-flash', think: 0 },
    ]);
  });

  it('a Claude step goes through Runware first, in the spec order, before the Gemini steps', () => {
    const llm = createTaskLlm('claude:claude-haiku-5-5,gemini:gemini-2.5-flash', { runwareApiKey: 'rw' });
    expect(llm.name).toBe('runware:claude-haiku-5-5>runware:google:gemini@3.8-flash');
  });

  it('without a Runware key, Claude needs Anthropic’s own key (else skipped)', () => {
    expect(createTaskLlm('claude:claude-haiku-5-5', {}).name).toBe('mock');
    expect(createTaskLlm('claude:claude-haiku-5-5', { anthropicApiKey: 'a' }).name).toBe('claude:claude-haiku-5-5');
  });

  it('Haiku params: no temperature, the effort asked, the JSON line for a JSON task, a fenced answer unwrapped', async () => {
    const create = vi.fn(async () => ({ model: 'claude-haiku-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: '```json\n{"a":1}\n```' }], usage: { input_tokens: 10, output_tokens: 5 } }));
    const p = new ClaudeProvider('', 'claude-haiku-5-5', { messages: { create } } as never, 'claude-runware', 'medium');
    const out = await p.chat({ system: 'sys', history: [{ role: 'user', text: 'hi' }], json: true, temperature: 0.9, maxOutputTokens: 2000 });
    expect(out).toBe('{"a":1}');
    const arg = create.mock.calls[0][0] as Record<string, unknown>;
    expect(arg).not.toHaveProperty('temperature');
    expect(arg).not.toHaveProperty('thinking');
    expect(arg.output_config).toEqual({ effort: 'medium' });
    expect(String(arg.system)).toContain('JSON object only');
    expect(arg.max_tokens).toBe(6000);
  });

  it('a long answer (a game) is streamed; the cap stays under 64K', async () => {
    expect(claudeMaxTokens(24_000)).toBe(64_000);
    expect(claudeMaxTokens(6000)).toBeGreaterThan(CLAUDE_STREAM_ABOVE);
    const finalMessage = vi.fn(async () => ({ model: 'm', stop_reason: 'end_turn', content: [{ type: 'text', text: '{"code":"x"}' }], usage: { input_tokens: 1, output_tokens: 1 } }));
    const create = vi.fn();
    const p = new ClaudeProvider('', 'claude-haiku-5-5', { messages: { create, stream: () => ({ finalMessage }) } } as never, 'claude-runware');
    expect(await p.chat({ system: 's', history: [{ role: 'user', text: 'g' }], json: true, maxOutputTokens: 24_000 })).toBe('{"code":"x"}');
    expect(create).not.toHaveBeenCalled();
  });

  it('unfence keeps a plain answer as it is', () => {
    expect(unfence('{"a":1}')).toBe('{"a":1}');
  });
});

describe('metering on the Runware drop-in', () => {
  afterEach(() => setCostSink(null));

  it('geminiFetch books the Runware model’s own price once; the caller’s meteredGemini does not book it again', async () => {
    const seen: CostEvent[] = [];
    setCostSink((e) => seen.push(e));
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 1000, completion_tokens: 500 } }), { status: 200 }));
    const res = await geminiFetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', { method: 'POST', body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'x' }] }] }) }, { key: 'rw', fetcher: fetcher as never });
    meteredGemini('gemini-2.5-flash', await res.json());
    expect(seen).toHaveLength(1);
    expect(seen[0].model).toBe('google:gemini@3.8-flash');
    // 1000 × $0.75 + 500 × $3.75 per 1M
    expect(seen[0].usd).toBeCloseTo((1000 * 0.75 + 500 * 3.75) / 1e6, 8);
  });

  it('with a Claude model asked, the body goes to Runware’s Messages endpoint first (JSON told, booked at Claude’s price)', async () => {
    const seen: CostEvent[] = [];
    setCostSink((e) => seen.push(e));
    const urls: string[] = [];
    const fetcher = vi.fn(async (u: string, init: RequestInit) => {
      urls.push(String(u));
      const b = JSON.parse(String(init.body)) as Record<string, unknown>;
      expect(b.model).toBe('claude-haiku-5-5');
      expect(String(b.system)).toContain('JSON object only');
      expect(b).not.toHaveProperty('temperature');
      return new Response(JSON.stringify({ content: [{ type: 'text', text: '{"scenes":[]}' }], stop_reason: 'end_turn', usage: { input_tokens: 2000, output_tokens: 800 } }), { status: 200 });
    });
    const res = await geminiFetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent',
      { method: 'POST', body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'storyboard' }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.7, maxOutputTokens: 8192 } }) },
      { key: 'rw', fetcher: fetcher as never, claude: 'claude-haiku-5-5' },
    );
    const j = (await res.json()) as { candidates: { content: { parts: { text: string }[] } }[] };
    expect(urls).toEqual(['https://api.runware.ai/v1/messages']);
    expect(j.candidates[0].content.parts[0].text).toBe('{"scenes":[]}');
    expect(seen.map((e) => e.provider)).toEqual(['claude']);
  });

  it('Claude failing falls back to Gemini on Runware', async () => {
    const urls: string[] = [];
    const fetcher = vi.fn(async (u: string) => {
      urls.push(String(u));
      if (String(u).endsWith('/messages')) return new Response(JSON.stringify({ error: { message: 'down' } }), { status: 503 });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":1}' } }], usage: {} }), { status: 200 });
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const res = await geminiFetch('https://generativelanguage.googleapis.com/v1beta/models/m:generateContent', { method: 'POST', body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'x' }] }] }) }, { key: 'rw', fetcher: fetcher as never, claude: 'claude-haiku-5-5' });
    warn.mockRestore();
    expect(urls).toEqual(['https://api.runware.ai/v1/messages', 'https://api.runware.ai/v1/chat/completions']);
    expect(res.status).toBe(200);
  });
});
