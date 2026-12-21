import { describe, expect, it } from 'vitest';
import { NOTE_EMPTY, NOTE_UNAVAILABLE, micGate, noteForFault, pickMic, takeOutcome } from './micSel';
import { micEnv } from '../mic/core';
import { fakeRecognizer, recognizerCtor, type RecognizerCtor } from '../moonchat/speech';

const REAL = class {} as unknown as RecognizerCtor;
const fake = () => fakeRecognizer('ねこ');
const denied = () => fakeRecognizer('', { fail: 'not-allowed' });
describe('mic selection', () => {
  it('default is the REAL recogniser', () => { const m = pickMic(null, REAL, fake, denied); expect(m.kind).toBe('real'); expect(m.ctor).toBe(REAL); });
  it('real is also the default when the param is something else', () => { expect(pickMic('real', REAL, fake, denied).kind).toBe('real'); expect(pickMic('', REAL, fake, denied).kind).toBe('real'); });
  it('the fake one only with an explicit ?mic=fake', () => { expect(pickMic('fake', REAL, fake, denied).kind).toBe('fake'); expect(pickMic(undefined, null, fake, denied).kind).not.toBe('fake'); });
  it('no browser recogniser: none (never the fake)', () => { const m = pickMic(null, null, fake, denied); expect(m.kind).toBe('none'); expect(m.ctor).toBeNull(); });
  it('simulated failures', () => { expect(pickMic('unsupported', REAL, fake, denied).ctor).toBeNull(); expect(pickMic('denied', REAL, fake, denied).kind).toBe('denied'); });
});
describe('take outcome', () => {
  it('an empty transcript sends nothing and shows the calm note', () => { for (const t of ['', '   ', null, undefined]) expect(takeOutcome(t)).toEqual({ send: null, note: NOTE_EMPTY }); });
  it('words are sent trimmed', () => { expect(takeOutcome(' ねこの え ')).toEqual({ send: 'ねこの え', note: null }); });
  it('unsupported: the mic note and the keyboard as the alternative', () => {
    expect(noteForFault('unsupported')).toEqual({ note: NOTE_UNAVAILABLE, keyboard: true, retry: false });
  });
  it('each cause has its own note (not everything is permission denied)', () => {
    const d = noteForFault('denied', IPAD_SAFARI), s = noteForFault('dictation', IPAD_SAFARI), c = noteForFault('capture', IPAD_SAFARI), n = noteForFault('network', IPAD_SAFARI);
    expect(d.note).toContain('「Safari」→「マイク」'); expect(d.alt).toContain('ぁあ');
    expect(s.note).toContain('音声入力'); expect(s.note).toContain('キーボード');
    expect(c.note).toContain('ほかの アプリ'); expect(c.retry).toBe(true);
    expect(n.retry).toBe(true);
    expect(new Set([d.note, s.note, c.note, n.note]).size).toBe(4);
  });
  it('the words', () => { expect(NOTE_EMPTY).toBe('きこえなかったよ。もういちど'); expect(NOTE_UNAVAILABLE).toBe('マイクが つかえません'); });
});

const IPAD_SAFARI = micEnv('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
const IPAD_CHROME = micEnv('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1');
describe('mic gate (real mic by default)', () => {
  const g = globalThis as unknown as { window?: unknown };
  const had = 'window' in g, prev = g.window;
  const withWindow = (w: unknown, f: () => void) => { g.window = w; try { f(); } finally { if (had) g.window = prev; else delete g.window; } };
  it('webkitSpeechRecognition present: the mic is ENABLED with no URL param', () => {
    withWindow({ webkitSpeechRecognition: REAL }, () => {
      const m = pickMic(null, recognizerCtor(), fake, denied);
      expect(m.kind).toBe('real');
      expect(micGate(m.kind, m.ctor, IPAD_SAFARI)).toEqual({ blocked: false, reason: 'ok' });
    });
  });
  it('SpeechRecognition (standard name) works the same', () => { withWindow({ SpeechRecognition: REAL }, () => { expect(recognizerCtor()).toBe(REAL); }); });
  it('absent (headless / old browser): blocked, the note is shown', () => {
    withWindow({}, () => {
      const m = pickMic(null, recognizerCtor(), fake, denied);
      expect(m.kind).toBe('none');
      expect(micGate(m.kind, m.ctor, IPAD_SAFARI)).toEqual({ blocked: true, reason: 'none' });
      expect(noteForFault('unsupported').note).toBe(NOTE_UNAVAILABLE);
    });
  });
  it('?mic=real is the same as no param', () => {
    withWindow({ webkitSpeechRecognition: REAL }, () => {
      const a = pickMic(null, recognizerCtor(), fake, denied), b = pickMic('real', recognizerCtor(), fake, denied);
      expect(b).toEqual(a); expect(micGate(b.kind, b.ctor, IPAD_SAFARI).blocked).toBe(false);
    });
  });
  it('blocked only for unusable environments, simulated failures or a refused permission', () => {
    expect(micGate('real', REAL, IPAD_CHROME)).toEqual({ blocked: true, reason: 'unusable' });
    expect(micGate('unsupported', null, IPAD_SAFARI).blocked).toBe(true);
    expect(micGate('real', REAL, IPAD_SAFARI, true)).toEqual({ blocked: true, reason: 'denied' });
    expect(micGate('fake', fake(), IPAD_CHROME).blocked).toBe(false);
  });
});
