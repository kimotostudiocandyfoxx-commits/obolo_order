import { describe, expect, it, vi } from 'vitest';
import { buddyAnswer, videoNoteOf, VIDEO_NOTE_PROMPT } from './buddy';
import { ClaudeProvider, RUNWARE_ANTHROPIC_BASE, runwareAnthropic } from './claude';
import { DEFAULT_PERSONA } from './prompts/bati';
import { BatiBrainProvider, createBuddyLlm, createLlm, FallbackProvider, RunwareGeminiProvider, YOUTUBE_LINK } from './providers';
import type { ChatRequest, LlmProvider } from './types';

/** client 2026-12-08: Bati's brain — Claude Haiku 5.5 through Runware, searches and videos on Gemini */

const ctx = { buddyName: 'バティ', persona: DEFAULT_PERSONA, memorySummary: null, userDisplayName: 'ユキ', locale: 'ja' as const };

/** a fetch stand-in that records the request and answers with `body` */
function fakeFetch(body: unknown, status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { f, calls };
}

const claudeMessage = (text: string) => ({ id: 'm', type: 'message', role: 'assistant', model: 'anthropic:claude@haiku-5.5', stop_reason: 'end_turn', stop_sequence: null, content: [{ type: 'text', text }], usage: { input_tokens: 10, output_tokens: 5 } });

describe('Claude Haiku through Runware', () => {
  it('talks to Runware with the key as a Bearer token, never x-api-key, and no sampling parameters', async () => {
    const { f, calls } = fakeFetch(claudeMessage('やっほー！'));
    const p = ClaudeProvider.runware('rw-key', undefined, runwareAnthropic('rw-key', 5000, f));
    expect(p.name).toBe('claude-runware');
    await expect(p.chat({ system: 'S', history: [{ role: 'user', text: 'こんにちは' }], temperature: 0.7 })).resolves.toBe('やっほー！');
    expect(calls[0].url).toBe(`${RUNWARE_ANTHROPIC_BASE}/v1/messages`);
    const h = new Headers(calls[0].init.headers);
    expect(h.get('authorization')).toBe('Bearer rw-key');
    expect(h.get('x-api-key')).toBeNull();
    const sent = JSON.parse(String(calls[0].init.body)) as Record<string, unknown>;
    expect(sent.model).toBe('claude-haiku-5-5');
    expect(sent).not.toHaveProperty('temperature');
    expect(sent).not.toHaveProperty('top_p');
    expect(JSON.stringify(sent)).not.toContain('budget_tokens');
    expect(sent.output_config).toEqual({ effort: 'low' });
  });
});

describe('Bati brain chain', () => {
  it('defaults to Haiku on Runware, with Gemini behind it and Gemini for looking and searching', () => {
    const llm = createBuddyLlm({ runwareApiKey: 'rw', geminiApiKey: 'g' });
    expect(llm.name).toBe('claude-runware>gemini>gemini-runware|look:gemini-runware>gemini>gemini-runware');
    expect(llm.oneCall).toBe(true);
    expect(typeof llm.search).toBe('function');
    expect(typeof llm.perceive).toBe('function');
  });
  it('BATI_BRAIN switches: gemini = the ordinary chain, claude-direct = Anthropic key, no key = the ordinary chain', () => {
    expect(createBuddyLlm({ runwareApiKey: 'rw', geminiApiKey: 'g', batiBrain: 'gemini' }).name).toBe('gemini>gemini-runware');
    expect(createBuddyLlm({ runwareApiKey: 'rw', anthropicApiKey: 'a', geminiApiKey: 'g', batiBrain: 'claude-direct' }).name).toMatch(/^claude>/);
    expect(createBuddyLlm({ geminiApiKey: 'g' }).name).toBe('gemini');
    expect(createBuddyLlm({ anthropicApiKey: 'a', geminiApiKey: 'g' }).name).toMatch(/^claude>gemini\|look:gemini$/);
  });
  it('routes chat to the talking model, search and perceive to the looking model', async () => {
    const talk: LlmProvider = { name: 'haiku', oneCall: true, chat: vi.fn(async () => 'talk'), search: vi.fn(), perceive: vi.fn() };
    const look: LlmProvider = { name: 'gemini', chat: vi.fn(async () => 'look'), search: vi.fn(async () => ({ text: 'found', sources: [], searches: 1 })), perceive: vi.fn(async () => 'saw') };
    const b = new BatiBrainProvider(talk, look);
    const req: ChatRequest = { system: 'S', history: [{ role: 'user', text: 'x' }] };
    await expect(b.chat(req)).resolves.toBe('talk');
    await expect(b.search!(req)).resolves.toMatchObject({ text: 'found' });
    await expect(b.perceive!({ url: 'https://youtu.be/abcdefgh' }, 'p')).resolves.toBe('saw');
    expect(talk.search).not.toHaveBeenCalled();
    expect(talk.perceive).not.toHaveBeenCalled();
  });
});

describe('Gemini through Runware', () => {
  it('searches with web_search_options and keeps the cited pages', async () => {
    const { f, calls } = fakeFetch({
      choices: [{ message: { content: '今日は晴れだよ', annotations: [{ type: 'url_citation', url_citation: { url: 'https://tenki.jp/x', title: 'tenki.jp' } }] } }],
      usage: { prompt_tokens: 60, completion_tokens: 20 },
    });
    const r = await new RunwareGeminiProvider('rw', undefined, 5000, f).search({ system: 'S', history: [{ role: 'user', text: '天気' }] });
    expect(r).toEqual({ text: '今日は晴れだよ', sources: [{ url: 'https://tenki.jp/x', title: 'tenki.jp', domain: 'tenki.jp' }], searches: 1 });
    const sent = JSON.parse(String(calls[0].init.body)) as Record<string, unknown>;
    expect(sent.web_search_options).toEqual({});
    expect(sent.model).toBe('google:gemini@3.8-flash');
    expect(new Headers(calls[0].init.headers).get('authorization')).toBe('Bearer rw');
  });
  it('reads a YouTube link as an image_url part (the form Runware takes) and refuses inline sound', async () => {
    const { f, calls } = fakeFetch({ choices: [{ message: { content: '動物園のゾウ' } }] });
    const p = new RunwareGeminiProvider('rw', undefined, 5000, f);
    await expect(p.perceive({ url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' }, 'what?')).resolves.toBe('動物園のゾウ');
    const sent = JSON.parse(String(calls[0].init.body)) as { messages: { content: { type: string; image_url?: { url: string } }[] }[] };
    expect(sent.messages[0].content[0]).toEqual({ type: 'image_url', image_url: { url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' } });
    await expect(p.perceive({ mime: 'audio/mpeg', data: Buffer.from('x') }, 'p')).rejects.toThrow(/audio/);
  });
});

describe('the compass stays on Gemini', () => {
  it("the ordinary chain looks with Google's Gemini first and Runware's Gemini only if it fails", async () => {
    const llm = createLlm({ geminiApiKey: 'g', runwareApiKey: 'rw' });
    expect(llm.name).toBe('gemini>gemini-runware');
    // no Claude anywhere in the chain the compass (LLM token) uses
    expect(llm.name).not.toMatch(/claude/);
  });
  it('perceive falls back to the next provider on an outage (e.g. credits run out)', async () => {
    const down: LlmProvider = { name: 'gemini', chat: async () => '', perceive: async () => Promise.reject(new Error('HTTP 402')) };
    const up: LlmProvider = { name: 'gemini-runware', chat: async () => '', perceive: async () => '{"tags":[]}' };
    const errs: string[] = [];
    await expect(new FallbackProvider([down, up], (p) => errs.push(p)).perceive({ url: 'https://youtu.be/abcdefgh' }, 'p')).resolves.toBe('{"tags":[]}');
    expect(errs).toEqual(['gemini']);
  });
});

describe('a YouTube link in Bati chat', () => {
  const looker = (note: string | Error) => {
    const perceive = vi.fn(async () => {
      if (note instanceof Error) throw note;
      return note;
    });
    const chat = vi.fn(async (req: ChatRequest) => (req.system.includes('動画の中身') ? 'この動画、ゾウがかわいいね！' : 'ふつうの返事'));
    const llm: LlmProvider = { name: 'brain', chat, perceive };
    return { llm, perceive, chat };
  };
  it('finds the link forms', () => {
    for (const u of ['https://www.youtube.com/watch?v=jNQXAC9IVRw', 'https://youtu.be/jNQXAC9IVRw', 'https://youtube.com/shorts/abcDEF12', 'https://m.youtube.com/watch?feature=x&v=jNQXAC9IVRw'])
      expect(YOUTUBE_LINK.test(`これ見て ${u}`)).toBe(true);
    expect(YOUTUBE_LINK.test('https://example.com/watch?v=1')).toBe(false);
  });
  it('is watched by the looking model, then Bati answers from what it saw', async () => {
    const { llm, perceive, chat } = looker('動物園でゾウを紹介している短い動画。');
    const r = await buddyAnswer(llm, ctx, [{ role: 'user', text: 'これ見て！ https://youtu.be/jNQXAC9IVRw' }]);
    expect(perceive).toHaveBeenCalledWith({ url: 'https://youtu.be/jNQXAC9IVRw' }, VIDEO_NOTE_PROMPT);
    expect(r.text).toBe('この動画、ゾウがかわいいね！');
    expect(chat.mock.calls.some(([req]) => req.system.includes('動物園でゾウを紹介している短い動画。'))).toBe(true);
  });
  it('a message without a link is not sent to the looking model', async () => {
    const { llm, perceive } = looker('x');
    await buddyAnswer(llm, ctx, [{ role: 'user', text: '今日つかれた' }]);
    expect(perceive).not.toHaveBeenCalled();
  });
  it('a video that will not open: Bati says so honestly', async () => {
    const { llm } = looker(new Error('HTTP 400'));
    expect(await videoNoteOf(llm, [{ role: 'user', text: 'https://youtu.be/jNQXAC9IVRw' }])).toBe(false);
  });
});
