import { describe, expect, it } from 'vitest';
import { downsample, foldLive, liveText, liveUrl, NO_WORDS, pickCaption, toBase64, toPcm16 } from './scribeLive';

describe('the live words (client 2026-12-09: the one big mic)', () => {
  it('48 kHz → 16 kHz: a third of the samples, each the mean of its three', () => {
    const f = new Float32Array([0.3, 0.3, 0.3, -0.6, -0.6, -0.6, 0, 0.3, 0.6]);
    const d = downsample(f, 48000);
    expect(Array.from(d).map((x) => Math.round(x * 10) / 10)).toEqual([0.3, -0.6, 0.3]);
    expect(downsample(f, 16000)).toBe(f);
    expect(downsample(new Float32Array(441), 44100).length).toBe(160);
  });
  it('16-bit little-endian PCM, clipped', () => {
    const b = toPcm16(new Float32Array([0, 1, -1, 2]));
    const v = new DataView(b.buffer);
    expect([v.getInt16(0, true), v.getInt16(2, true), v.getInt16(4, true), v.getInt16(6, true)]).toEqual([0, 32767, -32768, 32767]);
    expect(toBase64(new Uint8Array([104, 105]))).toBe('aGk=');
  });
  it('the websocket address names the model, the token, 16 kHz PCM, Japanese and the pauses as commits', () => {
    const u = new URL(liveUrl({ url: 'wss://api.elevenlabs.io/v1/speech-to-text/realtime', model: 'scribe_v2_realtime', token: 't/1', language: 'ja' }));
    expect(u.origin + u.pathname).toBe('wss://api.elevenlabs.io/v1/speech-to-text/realtime');
    expect(Object.fromEntries(u.searchParams)).toEqual({ model_id: 'scribe_v2_realtime', token: 't/1', audio_format: 'pcm_16000', language_code: 'ja', commit_strategy: 'vad' });
  });
  it('committed segments add up; the forming one shows after them and is replaced as it grows', () => {
    let w = NO_WORDS;
    w = foldLive(w, { message_type: 'session_started' });
    expect(w).toBe(NO_WORDS);
    w = foldLive(w, { message_type: 'partial_transcript', text: 'こんに' });
    w = foldLive(w, { message_type: 'partial_transcript', text: 'こんにちは' });
    expect(liveText(w)).toBe('こんにちは');
    w = foldLive(w, { message_type: 'committed_transcript', text: 'こんにちは。' });
    w = foldLive(w, { message_type: 'partial_transcript', text: '今日は' });
    expect(liveText(w)).toBe('こんにちは。今日は');
    w = foldLive(w, { message_type: 'committed_transcript', text: 'OK' });
    w = foldLive(w, { message_type: 'committed_transcript', text: 'thanks' });
    expect(liveText(w)).toBe('こんにちは。OK thanks');
    expect(foldLive(w, { message_type: 'auth_error', text: 'x' })).toBe(w);
  });
  it('the take’s own words win only when the live words are empty or clearly cut short', () => {
    expect(pickCaption('', 'やっほー')).toBe('やっほー');
    expect(pickCaption('やっほー', '')).toBe('やっほー');
    expect(pickCaption('やっほー元気', 'やっほー、元気？')).toBe('やっほー元気');
    expect(pickCaption('やっ', 'やっほー、元気？今日ひま？')).toBe('やっほー、元気？今日ひま？');
  });
});
