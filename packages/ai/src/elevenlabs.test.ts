import { describe, expect, it, vi } from 'vitest';
import { bareText, ELEVEN_FLASH_MODEL, ElevenError, elevenSettingsFor, elevenStt, elevenTts, KORORIN_ELEVEN_VOICES, pickKororinVoice } from './elevenlabs';

describe('ElevenLabs Flash (kororin voices)', () => {
  it('posts to the voice with xi-api-key, Flash, the language and settings; returns the bytes', async () => {
    const f = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
    const mp3 = await elevenTts('sk_test', { text: '[excited] やっほー！', voiceId: 'v1', languageCode: 'ja', tag: '[excited]' }, f as unknown as typeof fetch);
    expect([...mp3]).toEqual([1, 2, 3]);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.elevenlabs.io/v1/text-to-speech/v1?output_format=mp3_44100_128');
    expect((init.headers as Record<string, string>)['xi-api-key']).toBe('sk_test');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ text: 'やっほー！', model_id: ELEVEN_FLASH_MODEL, language_code: 'ja' });
    expect(body.voice_settings.style).toBeGreaterThan(0.5);
  });

  it('throws ElevenError with the status on a refusal', async () => {
    const f = vi.fn(async () => new Response('nope', { status: 401 }));
    await expect(elevenTts('k', { text: 'あ', voiceId: 'v' }, f as unknown as typeof fetch)).rejects.toMatchObject({ status: 401 });
    await expect(elevenTts('k', { text: '[excited]', voiceId: 'v' }, f as unknown as typeof fetch)).rejects.toBeInstanceOf(ElevenError);
  });

  it('a member always gets the same ready-made voice', () => {
    const ids = KORORIN_ELEVEN_VOICES.map((v) => v.id);
    expect(pickKororinVoice('user-1')).toBe(pickKororinVoice('user-1'));
    expect(ids).toContain(pickKororinVoice('user-2'));
    expect(pickKororinVoice('x', ['only'])).toBe('only');
  });

  it('Scribe: multipart to /v1/speech-to-text with the model and no audio tags; returns the text', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ text: ' こんにちは ', words: [{ end: 1.2 }] }), { status: 200 }));
    expect(await elevenStt('sk', { audio: Buffer.from([1, 2]), mime: 'audio/mp4' }, f as unknown as typeof fetch)).toBe('こんにちは');
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.elevenlabs.io/v1/speech-to-text');
    const form = init.body as FormData;
    expect(form.get('model_id')).toBe('scribe_v1');
    expect(form.get('tag_audio_events')).toBe('false');
    expect((form.get('file') as File).name).toBe('take.m4a');
  });

  it('strips Fish tags and maps styles', () => {
    expect(bareText('[whispering] ないしょ')).toBe('ないしょ');
    expect(elevenSettingsFor('[whispering]').speed).toBeLessThan(1);
    expect(elevenSettingsFor(undefined).speed).toBe(1);
  });
});
