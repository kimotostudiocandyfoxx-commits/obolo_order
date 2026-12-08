import type { LlmProvider } from '@obolo/ai';
import { describe, expect, it, vi } from 'vitest';
import { withScribe } from './infra.module';

const chain = () => ({ name: 'chain', complete: vi.fn(), transcribe: vi.fn(async () => 'gemini words') }) as unknown as LlmProvider & { transcribe: ReturnType<typeof vi.fn> };
const log = { warn: vi.fn() };

describe('client 2026-12-08: speech → words on ElevenLabs Scribe first', () => {
  it('no key: the chain as it was', () => {
    const c = chain();
    expect(withScribe(c, undefined, log)).toBe(c);
  });

  it('with the key: Scribe hears it; the rest of the provider is untouched', async () => {
    const c = chain();
    const f = vi.fn(async () => new Response(JSON.stringify({ text: 'scribe words' }), { status: 200 }));
    const l = withScribe(c, 'sk', log, f as unknown as typeof fetch);
    expect(await l.transcribe!(Buffer.from([1]), 'audio/mp4')).toBe('scribe words');
    expect(c.transcribe).not.toHaveBeenCalled();
    expect(l.name).toBe('chain');
  });

  it('Scribe failing: the chain hears it', async () => {
    const c = chain();
    const f = vi.fn(async () => new Response('down', { status: 503 }));
    expect(await withScribe(c, 'sk', log, f as unknown as typeof fetch).transcribe!(Buffer.from([1]), 'audio/mp4')).toBe('gemini words');
  });
});
