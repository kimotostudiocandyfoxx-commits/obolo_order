import { describe, expect, it, vi } from 'vitest';
import { bareText, ELEVEN_FLASH_MODEL, ELEVEN_V3_MODEL, elevenAddVoice, elevenDeleteVoice, ElevenError, elevenMusic, elevenSettingsFor, elevenStt, elevenTts, KORORIN_ELEVEN_VOICES, pickKororinVoice } from './elevenlabs';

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

describe('半月編 H3/H4: v3, temporary voices, music', () => {
  it('v3 keeps the feeling tag and uses its own settings', async () => {
    let sent: { text: string; voice_settings: unknown } | null = null;
    const f = (async (_u: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    }) as unknown as typeof fetch;
    await elevenTts('k', { text: '[happy] やあ', voiceId: 'v', model: ELEVEN_V3_MODEL, keepTags: true }, f);
    expect(sent!.text).toBe('[happy] やあ');
    expect(sent!.voice_settings).toEqual({ stability: 0.5, similarity_boost: 0.8 });
  });
  it('adds a voice from files and deletes it (404 counts as gone)', async () => {
    const f = (async (u: string, init: RequestInit) => {
      if (u.endsWith('/v1/voices/add')) {
        expect(init.body).toBeInstanceOf(FormData);
        return new Response(JSON.stringify({ voice_id: 'tmp1' }), { status: 200 });
      }
      return new Response('', { status: 404 });
    }) as unknown as typeof fetch;
    expect(await elevenAddVoice('k', { name: 'obolo-u-tmp-x', files: [{ data: Buffer.from('abc'), mime: 'audio/mpeg' }] }, f)).toBe('tmp1');
    expect(await elevenDeleteVoice('k', 'tmp1', f)).toBe(true);
  });
  it('music: a composition plan of the styles and sections', async () => {
    let body: { composition_plan: { positive_global_styles: string[]; sections: { duration_ms: number; lines: string[] }[] }; model_id: string } | null = null;
    const f = (async (_u: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response(new Uint8Array([9]), { status: 200 });
    }) as unknown as typeof fetch;
    const mp3 = await elevenMusic('k', { styles: ['city pop', '135 BPM'], sections: [{ name: 'Chorus', styles: [], ms: 20000, lines: ['夜の遊園地へ'] }] }, f);
    expect(mp3.length).toBe(1);
    expect(body!.model_id).toBe('music_v1');
    expect(body!.composition_plan.positive_global_styles).toContain('135 BPM');
    expect(body!.composition_plan.sections[0]).toMatchObject({ duration_ms: 20000, lines: ['夜の遊園地へ'] });
  });
});
