import { describe, expect, it } from 'vitest';
import { LONG_PRESS, canRetract, isLongPressMove, lastLiveText, placeholderOf, restoreEntry, retractEntries, retractMessage, withoutMessage, type RetractEntry } from './retract';

const E = (key: string, side: 'me' | 'them', text: string, o: Partial<RetractEntry> = {}): RetractEntry => ({ key, side, kind: 'text', status: side === 'me' ? 'sent' : undefined, msgId: side === 'me' ? `m-${key}` : undefined, text, chunks: [{ text }], ...o });
const LIST = [E('a', 'them', 'こんにちは'), E('b', 'me', 'ひみつの はなし'), E('c', 'them', 'そうなんだ'), E('d', 'me', 'また あした')];

describe('unsend: the state model', () => {
  it('only my own delivered messages can be retracted', () => {
    expect(canRetract(LIST[1])).toBe(true);
    expect(canRetract(LIST[0])).toBe(false); // the friend's line
    expect(canRetract(E('x', 'me', 'a', { status: 'sending' }))).toBe(false);
    expect(canRetract(E('x', 'me', 'a', { status: 'failed' }))).toBe(false);
    expect(canRetract(E('x', 'me', 'a', { msgId: undefined }))).toBe(false);
    expect(canRetract(placeholderOf(LIST[1]))).toBe(false); // already retracted
  });
  it('a retracted entry keeps its key and its place but nothing it said', () => {
    const { list, backup } = retractEntries(LIST, 'b');
    expect(list.map((e) => e.key)).toEqual(['a', 'b', 'c', 'd']);
    const r = list[1];
    expect(r.retracted).toBe(true);
    expect(r.text).toBeUndefined(); expect(r.chunks).toEqual([]); expect(r.src).toBeUndefined();
    expect(JSON.stringify(list)).not.toContain('ひみつの');
    expect(backup?.text).toBe('ひみつの はなし');
    expect(LIST[1].retracted).toBeUndefined(); // the input was not mutated
  });
  it('the friend\'s lines and unknown keys are left alone', () => {
    expect(retractEntries(LIST, 'a').backup).toBeNull();
    expect(retractEntries(LIST, 'zzz').backup).toBeNull();
    expect(retractEntries(LIST, 'a').list).toEqual(LIST);
  });
  it('a refused retract restores the original in its place', () => {
    const { list, backup } = retractEntries(LIST, 'd');
    const back = restoreEntry(list, backup!);
    expect(back).toEqual(LIST);
    expect(restoreEntry(list.slice(0, 2), backup!)).toEqual(list.slice(0, 2)); // gone from the list: nothing to restore
  });
  it('the last-bubble logic skips a retracted message (the bubble shows the one before)', () => {
    expect(lastLiveText(LIST)).toBe(3);
    const { list } = retractEntries(LIST, 'd');
    expect(lastLiveText(list)).toBe(2);
    expect(lastLiveText(list, (e) => e.side === 'me')).toBe(1);
    expect(lastLiveText(retractEntries(list, 'b').list, (e) => e.side === 'me')).toBe(-1);
  });
  it('rebuilt history never shows the text again', () => { expect(withoutMessage([{ id: '1' }, { id: '2' }], '1')).toEqual([{ id: '2' }]); });
});

describe('unsend: the API seam', () => {
  it('ok when the server accepts, an error value (not a throw) when it refuses', async () => {
    const calls: string[] = [];
    const okApi = { deleteMessage: async (t: string, m: string) => { calls.push(`${t}/${m}`); } };
    expect(await retractMessage(okApi, 't1', 'm1')).toEqual({ ok: true });
    expect(calls).toEqual(['t1/m1']);
    const bad = { deleteMessage: async () => { throw new Error('offline'); } };
    expect(await retractMessage(bad, 't1', 'm1')).toEqual({ ok: false, error: 'offline' });
  });
});

describe('long-press rules', () => {
  it('about 0.45 s; a finger that moves more than 8 px is a scroll, not a long-press', () => {
    expect(LONG_PRESS.ms).toBe(450); expect(LONG_PRESS.slopPx).toBe(8);
    expect(isLongPressMove(3, 4)).toBe(true); expect(isLongPressMove(6, 6)).toBe(false); expect(isLongPressMove(0, 9)).toBe(false);
  });
});
