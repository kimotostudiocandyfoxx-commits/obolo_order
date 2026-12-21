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
    expect(faultOfSpeech('service-not-allowed')).toBe('dictation');
    expect(faultOfSpeech('audio-capture')).toBe('capture');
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

import { MAX_RESTARTS_IOS, resetSpeechStats, speechStats, type Recognizer } from './speech';
import { micAdvice } from '../mic/core';
import { beforeEach } from 'vitest';

/** a mocked recogniser that records its calls; `script` runs on start() */
function mockRec(log: { starts: number; aborts: number; stops: number }, script?: (r: Recognizer) => void) {
  return class M implements Recognizer {
    lang = ''; interimResults = false; continuous = false;
    onresult: Recognizer['onresult'] = null; onerror: Recognizer['onerror'] = null; onend: Recognizer['onend'] = null;
    start() { log.starts++; script?.(this); }
    stop() { log.stops++; setTimeout(() => this.onend?.(), 0); }
    abort() { log.aborts++; }
  };
}
const SAFARI = micEnv('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
describe('one request per press, one session at a time', () => {
  beforeEach(() => resetSpeechStats());
  it('a take calls start() once', async () => {
    const log = { starts: 0, aborts: 0, stops: 0 };
    const d = new Dictation(mockRec(log, (r) => { setTimeout(() => r.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'ねこ' } }] }), 0); }));
    const done = new Promise<string>((res) => d.start({ onText: () => {}, onFault: () => res('fault'), onEnd: (t) => res(t) }));
    await new Promise((r) => setTimeout(r, 5)); d.stop();
    expect(await done).toBe('ねこ');
    expect(log.starts).toBe(1); expect(speechStats.starts).toBe(1); expect(speechStats.takes).toBe(1); expect(speechStats.restarts).toBe(0);
  });
  it('a second start stops the first take silently (no overlapping sessions)', () => {
    const log1 = { starts: 0, aborts: 0, stops: 0 }, log2 = { starts: 0, aborts: 0, stops: 0 };
    let faults1 = 0, ends1 = 0;
    const a = new Dictation(mockRec(log1)); a.start({ onText: () => {}, onFault: () => faults1++, onEnd: () => ends1++ });
    const b = new Dictation(mockRec(log2)); b.start({ onText: () => {}, onFault: () => {}, onEnd: () => {} });
    expect(log1.aborts).toBe(1); expect(a.running).toBe(false); expect(b.running).toBe(true);
    expect(faults1 + ends1).toBe(0); // the old take is dropped without a message
    b.cancel();
  });
  it('error codes become distinct faults, and the messages differ by cause', async () => {
    const out: Record<string, string> = {};
    for (const code of ['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported']) {
      const log = { starts: 0, aborts: 0, stops: 0 };
      const d = new Dictation(mockRec(log, (r) => { setTimeout(() => r.onerror?.({ error: code }), 0); }));
      const f = await new Promise<string>((res) => d.start({ onText: () => {}, onFault: (x) => res(x), onEnd: () => res('end') }));
      out[code] = f;
    }
    expect(out).toEqual({ 'not-allowed': 'denied', 'service-not-allowed': 'dictation', 'audio-capture': 'capture', network: 'network', 'language-not-supported': 'lang' });
    const texts = new Set(Object.values(out).map((f) => micAdvice(f as never, SAFARI).text));
    expect(texts.size).toBe(5);
    expect(speechStats.lastError).toBe('language-not-supported');
  });
  it('a refused take latches nothing: the next press starts afresh and works', async () => {
    const bad = new Dictation(mockRec({ starts: 0, aborts: 0, stops: 0 }, (r) => { setTimeout(() => r.onerror?.({ error: 'not-allowed' }), 0); }));
    await new Promise<string>((res) => bad.start({ onText: () => {}, onFault: (x) => res(x), onEnd: () => res('end') }));
    const log = { starts: 0, aborts: 0, stops: 0 };
    const good = new Dictation(mockRec(log, (r) => { setTimeout(() => r.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'もう いちど' } }] }), 0); }));
    const done = new Promise<string>((res) => good.start({ onText: () => {}, onFault: () => res('fault'), onEnd: (t) => res(t) }));
    await new Promise((r) => setTimeout(r, 5)); good.stop();
    expect(await done).toBe('もう いちど'); expect(log.starts).toBe(1);
  });
  it('no start while the page is hidden', () => {
    const g = globalThis as unknown as { document?: unknown }; const had = 'document' in g, prev = g.document;
    g.document = { visibilityState: 'hidden' };
    try {
      const log = { starts: 0, aborts: 0, stops: 0 }; let fault = '';
      new Dictation(mockRec(log)).start({ onText: () => {}, onFault: (f) => { fault = f; }, onEnd: () => {} });
      expect(log.starts).toBe(0); expect(fault).toBe('capture');
    } finally { if (had) g.document = prev; else delete g.document; }
  });
  it('the restart loop is limited (iOS: at most one restart per take)', async () => {
    const log = { starts: 0, aborts: 0, stops: 0 };
    const d = new Dictation(mockRec(log, (r) => { setTimeout(() => r.onend?.(), 0); }), { maxRestarts: MAX_RESTARTS_IOS });
    await new Promise<void>((res) => d.start({ onText: () => {}, onFault: () => res(), onEnd: () => res() }));
    expect(log.starts).toBeLessThanOrEqual(1 + MAX_RESTARTS_IOS); expect(speechStats.restarts).toBeLessThanOrEqual(MAX_RESTARTS_IOS);
  });
});
