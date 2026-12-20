import { describe, expect, it } from 'vitest';
import { KEPT_MAX, mergeKept, nextTotal } from './kept';

describe('the trip-wide Bluena list', () => {
  it('adds each scene keep once and keeps scenes apart', () => {
    let l = mergeKept([], 'home-1', [3, 5]);
    l = mergeKept(l, 'home-1', [3, 5, 8]);
    l = mergeKept(l, 'ramen', [3]);
    expect(l).toEqual(['home-1:3', 'home-1:5', 'home-1:8', 'ramen:3']);
  });
  it('returns the same list when nothing is new, and caps the length', () => {
    const l = ['a:1'];
    expect(mergeKept(l, 'a', [1])).toBe(l);
    expect(mergeKept([], 'x', Array.from({ length: KEPT_MAX + 20 }, (_, i) => i))).toHaveLength(KEPT_MAX);
  });
  it('counts a running total that never goes down (the id list is capped, the total is not)', () => {
    expect(nextTotal(0, 0, 2)).toBe(2);
    expect(nextTotal(600, KEPT_MAX, 1)).toBe(601);
    expect(nextTotal(0, 30, 0)).toBe(30);
    expect(nextTotal(NaN, 3, 1)).toBe(4);
  });
});

describe('dropKept (a sorting-step discard, 激推しモード)', () => {
  it('removes one key and lowers the pouch total by one; an unknown key changes nothing', async () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } as unknown as Storage;
    const { syncKept, dropKept, loadKept } = await import('./kept');
    expect(syncKept('geki', ['a', 'b'])).toBe(2);
    expect(dropKept('geki', 'a')).toBe(1);
    expect(loadKept()).toEqual(['geki:b']);
    expect(dropKept('geki', 'zzz')).toBe(1);
    delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
  });
});
