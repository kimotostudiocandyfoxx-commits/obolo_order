import { describe, expect, it, vi } from 'vitest';
import { createPictureProvider } from './images';
import { createLlm } from './providers';
import { geminiFetch, runwareCanAnswer, runwareGeminiModelFor, toGeminiResponse, toRunwareChat } from './runwareGemini';
import { createTaskLlm } from './task';

const G = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200, headers: { 'content-type': 'application/json' } });
const chatOk = (text: string) => ok({ choices: [{ message: { content: text } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });

describe('Gemini on Runware (client 2026-12-08: Google credit ran out)', () => {
  it('maps Google model names to Runware Gemini AIR ids', () => {
    expect(runwareGeminiModelFor('gemini-2.5-flash', {})).toBe('google:gemini@3.8-flash');
    expect(runwareGeminiModelFor('gemini-flash-lite-latest', {})).toBe('google:gemini@3.5-flash-lite');
    expect(runwareGeminiModelFor('gemini-2.5-pro', {})).toBe('google:gemini@3.1-pro');
    expect(runwareGeminiModelFor('gemini-2.5-flash-image', {})).toBe('google:nano-banana@2-lite');
    expect(runwareGeminiModelFor('gemini-2.5-flash-preview-tts', {})).toBe('google:gemini@3.8-flash-tts');
    expect(runwareGeminiModelFor('google:gemini@3.6-flash', {})).toBe('google:gemini@3.6-flash');
  });

  it('turns a generateContent body into Chat Completions (pictures, a YouTube link, JSON, schema, search)', () => {
    const req = toRunwareChat('gemini-2.5-flash', {
      systemInstruction: { parts: [{ text: 'be brief' }] },
      contents: [{ role: 'user', parts: [{ text: 'look' }, { inlineData: { mimeType: 'image/jpeg', data: 'AAA' } }, { fileData: { fileUri: 'https://youtu.be/x123456' } }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT' }, maxOutputTokens: 100, temperature: 0.2 },
      tools: [{ googleSearch: {} }],
    });
    expect(req.model).toBe('google:gemini@3.8-flash');
    expect(req.max_tokens).toBe(100 + 4096); // thinking counts inside the cap on Gemini 3.x
    expect(req.reasoning_effort).toBe('low');
    expect(req.response_format).toEqual({ type: 'json_object' });
    expect(req.web_search_options).toEqual({});
    const msgs = req.messages as { role: string; content: unknown }[];
    expect(msgs[0].role).toBe('system');
    expect(String(msgs[0].content)).toContain('be brief');
    expect(String(msgs[0].content)).toContain('"OBJECT"');
    expect(msgs[1].content).toEqual([
      { type: 'text', text: 'look' },
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } },
      { type: 'image_url', image_url: { url: 'https://youtu.be/x123456' } },
    ]);
  });

  it('leaves pictures-out, speech-out and inline sound to their own routes', () => {
    expect(runwareCanAnswer({ generationConfig: { responseModalities: ['IMAGE'] } })).toBe(false);
    expect(runwareCanAnswer({ generationConfig: { responseModalities: ['AUDIO'] } })).toBe(false);
    expect(runwareCanAnswer({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/mpeg', data: 'x' } }] }] })).toBe(false);
    expect(runwareCanAnswer({ contents: [{ parts: [{ text: 'hi' }] }] })).toBe(true);
  });

  it('answers in Gemini response shape (fenced JSON unwrapped)', () => {
    const r = toGeminiResponse({ choices: [{ message: { content: '```json\n{"a":1}\n```' } }], usage: { prompt_tokens: 3, completion_tokens: 2 } }, 'google:gemini@3.8-flash') as {
      candidates: { content: { parts: { text: string }[] } }[];
      usageMetadata: { promptTokenCount: number };
    };
    expect(JSON.parse(r.candidates[0].content.parts[0].text)).toEqual({ a: 1 });
    expect(r.usageMetadata.promptTokenCount).toBe(3);
  });

  it('geminiFetch: Runware first with a Bearer key, Google only when Runware fails', async () => {
    const calls: string[] = [];
    const fetcher = vi.fn(async (u: string | URL | Request, init?: RequestInit) => {
      calls.push(String(u));
      if (String(u).includes('runware')) {
        expect((init?.headers as Record<string, string>).authorization).toBe('Bearer rw-key');
        return chatOk('{"dj":[1,2]}');
      }
      return ok({ candidates: [{ content: { parts: [{ text: 'google' }] } }] });
    }) as unknown as typeof fetch;
    const res = await geminiFetch(G, { method: 'POST', body: JSON.stringify({ contents: [{ parts: [{ text: 'hi' }] }] }) }, { key: 'rw-key', fetcher });
    const j = (await res.json()) as { candidates: { content: { parts: { text: string }[] } }[] };
    expect(j.candidates[0].content.parts[0].text).toBe('{"dj":[1,2]}');
    expect(calls).toEqual(['https://api.runware.ai/v1/chat/completions']);

    const failing = vi.fn(async (u: string | URL | Request) => (String(u).includes('runware') ? new Response('{}', { status: 500 }) : ok({ candidates: [{ content: { parts: [{ text: 'google' }] } }] }))) as unknown as typeof fetch;
    const back = await geminiFetch(G, { method: 'POST', body: JSON.stringify({ contents: [{ parts: [{ text: 'hi' }] }] }) }, { key: 'rw-key', fetcher: failing });
    expect(((await back.json()) as { candidates: { content: { parts: { text: string }[] } }[] }).candidates[0].content.parts[0].text).toBe('google');
  });

  it('geminiFetch passes a picture-out request straight to Google', async () => {
    const fetcher = vi.fn(async () => ok({})) as unknown as typeof fetch;
    await geminiFetch(G, { method: 'POST', body: JSON.stringify({ generationConfig: { responseModalities: ['IMAGE'] } }) }, { key: 'rw-key', fetcher });
    expect((fetcher as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0]).toBe(G);
  });

  it('the ordinary chain and every task chain start on Runware, and work with no Google key', () => {
    expect(createLlm({ runwareApiKey: 'k', geminiApiKey: 'g' }).name).toBe('gemini-runware>gemini');
    expect(createLlm({ runwareApiKey: 'k' }).name).toBe('gemini-runware');
    const t = createTaskLlm('gemini:gemini-2.5-pro,gemini:gemini-2.5-flash', { runwareApiKey: 'k', geminiApiKey: 'g' }, { timeoutMs: 1000 });
    expect(t.name).toContain('runware:google:gemini@3.1-pro');
    expect(t.name.indexOf('runware:google:gemini@3.8-flash')).toBeLessThan(t.name.indexOf('gemini:gemini-2.5-pro'));
    expect(createTaskLlm('gemini:gemini-2.5-flash', { runwareApiKey: 'k' }).name).toBe('runware:google:gemini@3.8-flash');
  });

  it('a Gemini image model is painted by Nano Banana on Runware', () => {
    expect(createPictureProvider('gemini-2.5-flash-image', { runwareKey: 'k', geminiApiKey: 'g' }).name).toBe('runware:google:nano-banana@2-lite');
  });
});
