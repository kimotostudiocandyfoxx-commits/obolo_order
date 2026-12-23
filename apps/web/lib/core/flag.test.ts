import { describe, expect, it } from 'vitest';
import { coreActive, coreDevUser, resolveFlag } from './flag';

const mem = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const URL = 'https://core.example';

describe('core flag', () => {
  it('is OFF by default: no URL, or a URL without ?core=1', () => {
    expect(resolveFlag({ url: '', search: '', stored: null }).on).toBe(false);
    expect(resolveFlag({ url: URL, search: '', stored: null }).on).toBe(false);
    expect(resolveFlag({ url: URL, search: '?plaza=mio', stored: null })).toEqual({ on: false, store: null });
  });
  it('without a build URL nothing turns it on, not even ?core=1', () => {
    expect(resolveFlag({ url: '', search: '?core=1', stored: '1' })).toEqual({ on: false, store: null });
  });
  it('?core=1 turns it on and is remembered; ?core=0 turns it off and wins over what was remembered', () => {
    const s = mem();
    expect(coreActive({ url: URL, search: '?core=1', store: s })).toBe(true);
    expect(coreActive({ url: URL, search: '', store: s })).toBe(true); // a later page of the same session
    expect(coreActive({ url: URL, search: '?core=0', store: s })).toBe(false);
    expect(coreActive({ url: URL, search: '', store: s })).toBe(false); // stays off
    expect(coreActive({ url: URL, search: '?core=1&core=0', store: s })).toBe(true); // the first ?core= counts (URLSearchParams.get)
  });
  it('a storage that throws never breaks the page: it is just off (or on for this load with ?core=1)', () => {
    const bad = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); }, removeItem: () => {} };
    expect(coreActive({ url: URL, search: '', store: bad })).toBe(false);
    expect(coreActive({ url: URL, search: '?core=1', store: bad })).toBe(true);
  });
  it('the dev viewer comes from ?coreUser= (a uuid only) and is remembered; nothing else is accepted', () => {
    const s = mem();
    const id = '0b8a4b52-5d1c-4b0b-9a53-6f3a1c2d7e10';
    expect(coreDevUser({ search: `?coreUser=${id}`, store: s })).toBe(id);
    expect(coreDevUser({ search: '', store: s })).toBe(id);
    const s2 = mem();
    expect(coreDevUser({ search: '?coreUser=not-a-uuid', store: s2 })).toBeNull();
  });
});

describe('the cutover switch (NEXT_PUBLIC_NEW_WORLD)', () => {
  it('off (default): nothing changes', () => {
    expect(resolveFlag({ url: URL, search: '', stored: null, newWorld: false }).on).toBe(false);
  });
  it('on: the core is on for everyone, with no ?core=1; ?core=0 or a stored 0 still turns it off; without a core URL it can never be on', () => {
    expect(resolveFlag({ url: URL, search: '', stored: null, newWorld: true }).on).toBe(true);
    expect(resolveFlag({ url: URL, search: '?core=0', stored: null, newWorld: true })).toEqual({ on: false, store: '0' });
    expect(resolveFlag({ url: URL, search: '', stored: '0', newWorld: true }).on).toBe(false);
    expect(resolveFlag({ url: '', search: '', stored: null, newWorld: true }).on).toBe(false);
  });
});
