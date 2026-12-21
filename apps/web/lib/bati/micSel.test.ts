import { describe, expect, it } from 'vitest';
import { NOTE_EMPTY, NOTE_UNAVAILABLE, noteForFault, pickMic, takeOutcome } from './micSel';
import { fakeRecognizer, type RecognizerCtor } from '../moonchat/speech';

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
  it('unsupported / denied: the mic note and the keyboard as the alternative', () => {
    expect(noteForFault('denied')).toEqual({ note: NOTE_UNAVAILABLE, keyboard: true });
    expect(noteForFault('unsupported').keyboard).toBe(true);
  });
  it('the words', () => { expect(NOTE_EMPTY).toBe('きこえなかったよ。もういちど'); expect(NOTE_UNAVAILABLE).toBe('マイクが つかえません'); });
});
