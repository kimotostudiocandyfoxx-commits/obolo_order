import { describe, expect, it, vi } from 'vitest';
import { micEnv } from '@/lib/mic/core';
import { Dictation, Transcript, faultOfSpeech, fakeRecognizer, speechAvailability } from './speech';

const R = (text: string, isFinal = false) => ({ isFinal, 0: { transcript: text } });

describe('Transcript', () => {
  it('finals plus interim; nothing counted twice when iOS resends the list', () => {
    const t = new Transcript();
    t.feed({ resultIndex: 0, results: [R('こんにちは')] });
    expect(t.text).toBe('こんにちは');
    t.feed({ resultIndex: 0, results: [R('こんにちは', true), R('げんき')] });
    expect(t.text).toBe('こんにちはげんき');
    t.feed({ resultIndex: 0, results: [R('こんにちは', true), R('げんきです', true)] });
    expect(t.text).toBe('こんにちはげんきです');
    expect(t.interim).toBe('');
    t.nextRun();
    expect(t.text).toBe('こんにちはげんきです');
  });
});

describe('availability and faults', () => {
  it('no recogniser or an in-app browser = unsupported (the keyboard is offered)', () => {
    const chrome = micEnv('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
    expect(speechAvailability(null, chrome)).toEqual({ ok: false, fault: 'unsupported' });
    expect(speechAvailability(fakeRecognizer('a'), chrome)).toEqual({ ok: true });
  });
  it('error codes -> fault words; a pause or our own abort is not a fault', () => {
    expect(faultOfSpeech('not-allowed')).toBe('denied');
    expect(faultOfSpeech('service-not-allowed')).toBe('denied');
    expect(faultOfSpeech('audio-capture')).toBe('no-device');
    expect(faultOfSpeech('network')).toBe('network');
    expect(faultOfSpeech('no-speech')).toBeNull();
    expect(faultOfSpeech('aborted')).toBeNull();
    expect(faultOfSpeech('weird')).toBe('failed');
  });
});

describe('Dictation (fake recogniser)', () => {
  it('streams words, then stop() hands over the final text', async () => {
    vi.useFakeTimers();
    const d = new Dictation(fakeRecognizer('ありがとう', { charMs: 100 }));
    const seen: string[] = [];
    const end = vi.fn();
    d.start({ onText: (t) => seen.push(t), onFault: () => { throw new Error('fault'); }, onEnd: end });
    await vi.advanceTimersByTimeAsync(300 + 3 * 100 + 10);
    expect(seen[seen.length - 1]).toBe('ありが');
    d.stop();
    await vi.advanceTimersByTimeAsync(100);
    expect(end).toHaveBeenCalledWith('ありが', false);
    expect(d.running).toBe(false);
    vi.useRealTimers();
  });
  it('cancel() throws everything away and calls nothing', async () => {
    vi.useFakeTimers();
    const d = new Dictation(fakeRecognizer('ありがとう', { charMs: 50 }));
    const end = vi.fn();
    const fault = vi.fn();
    d.start({ onText: () => {}, onFault: fault, onEnd: end });
    await vi.advanceTimersByTimeAsync(500);
    d.cancel();
    await vi.advanceTimersByTimeAsync(500);
    expect(end).not.toHaveBeenCalled();
    expect(fault).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
  it('permission denied -> onFault(denied), no end', async () => {
    vi.useFakeTimers();
    const d = new Dictation(fakeRecognizer('x', { fail: 'not-allowed' }));
    const fault = vi.fn();
    const end = vi.fn();
    d.start({ onText: () => {}, onFault: fault, onEnd: end });
    await vi.advanceTimersByTimeAsync(200);
    expect(fault).toHaveBeenCalledWith('denied');
    expect(end).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
  it('silence = an empty final text (the chat sends nothing)', async () => {
    vi.useFakeTimers();
    const d = new Dictation(fakeRecognizer('', {}));
    const end = vi.fn();
    d.start({ onText: () => {}, onFault: () => {}, onEnd: end });
    await vi.advanceTimersByTimeAsync(200);
    d.stop();
    await vi.advanceTimersByTimeAsync(200);
    expect(end).toHaveBeenCalledWith('', false);
    vi.useRealTimers();
  });
  it('the 60 s cap stops the take and says so', async () => {
    vi.useFakeTimers();
    const d = new Dictation(fakeRecognizer('あいうえお', { charMs: 100 }), { maxMs: 2000 });
    const end = vi.fn();
    d.start({ onText: () => {}, onFault: () => {}, onEnd: end });
    await vi.advanceTimersByTimeAsync(2200);
    expect(end).toHaveBeenCalled();
    expect(end.mock.calls[0][1]).toBe(true);
    vi.useRealTimers();
  });
});
