import { describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR } from './flow';
import { KEY, toSaved } from './persist';
import { initialState } from './flow';
import { DONE_KEY, DRESS_PATH, entryDecision, launchedOf, markLaunched, moonAfterLaunch, progressOf, scopedKey, scopedStorage } from './entry';

const mem = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const progress = (o: Partial<ReturnType<typeof toSaved>>) => ({ ...toSaved(initialState()), ...o });

describe('new or existing: the entry decision', () => {
  it('a profile that is not complete (a new account) starts the story, whatever is stored', () => {
    expect(entryDecision({ complete: false }, null, false)).toBe('start');
    expect(entryDecision({ complete: false }, progress({ received: true }), true)).toBe('start');
  });
  it('a complete profile with nothing stored goes straight to the app (an existing member)', () => {
    expect(entryDecision({ complete: true }, null, false)).toBe('app');
    expect(entryDecision({ complete: true }, progress({ received: false }), false)).toBe('app'); // never got past the gate: the profile was made another way
  });
  it('a complete profile whose story was left after the reception resumes it (the reception PUT already made it complete)', () => {
    expect(entryDecision({ complete: true }, progress({ received: true, name: 'ゆめ' }), false)).toBe('start');
    expect(entryDecision({ complete: true }, progress({ received: true, name: 'ゆめ', dressed: true, avatar: DEFAULT_AVATAR, step: 'rocket' }), false)).toBe('start');
  });
  it('once the story reached the Moon the member is existing for good', () => {
    expect(entryDecision({ complete: true }, progress({ received: true, name: 'ゆめ', dressed: true, avatar: DEFAULT_AVATAR, step: 'done' }), true)).toBe('app');
  });
});

describe('per-member storage', () => {
  it('keys carry the member id: a second account on the same browser never inherits the first one\'s progress', () => {
    const b = mem();
    const a1 = scopedStorage('u1', b)!, a2 = scopedStorage('u2', b)!;
    a1.setItem(KEY, JSON.stringify(progress({ received: true, name: 'ゆめ' })));
    expect(progressOf(b, 'u1')?.received).toBe(true);
    expect(progressOf(b, 'u2')).toBeNull();
    expect(a2.getItem(KEY)).toBeNull();
    expect([...b.m.keys()]).toEqual([scopedKey(KEY, 'u1')]);
    a1.removeItem(KEY);
    expect(progressOf(b, 'u1')).toBeNull();
  });
  it('no storage = no progress, and a throwing storage never breaks the decision', () => {
    expect(scopedStorage('u', null)).toBeNull();
    const bad = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(progressOf(bad, 'u')).toBeNull();
    expect(launchedOf(bad, 'u')).toBe(false);
    expect(() => markLaunched(bad, 'u')).not.toThrow();
  });
  it('markLaunched writes the marker and forgets the progress', () => {
    const b = mem();
    scopedStorage('u1', b)!.setItem(KEY, JSON.stringify(progress({ received: true, name: 'ゆめ' })));
    expect(launchedOf(b, 'u1')).toBe(false);
    markLaunched(b, 'u1');
    expect(launchedOf(b, 'u1')).toBe(true);
    expect(launchedOf(b, 'u2')).toBe(false);
    expect(progressOf(b, 'u1')).toBeNull();
    expect(b.m.get(scopedKey(DONE_KEY, 'u1'))).toBe('1');
  });
});

describe('where the story ends and where the revisit lives', () => {
  it('the Moon: /moon once the cutover is on, /enter before it (only /enter has the plaza without it)', () => {
    expect(moonAfterLaunch(true)).toBe('/moon');
    expect(moonAfterLaunch(false)).toBe('/enter');
  });
  it('the revisit address', () => { expect(DRESS_PATH).toBe('/temple/start?revisit=1'); });
});
