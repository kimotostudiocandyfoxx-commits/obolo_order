import { describe, expect, it } from 'vitest';
import { nextTrio } from './planetTrip';
import { POUCH_FEE_BPS_DEFAULT, POUCH_WORDS, WORK_PRICE_JPY, pouchCanSell, pouchMarketOf, pouchOn } from './pouch';
import type { HomeWork } from './planetHome';

const w = (id: string, author: string, price = 0, owned = false): HomeWork =>
  ({ id, kind: 'planet_post', author: { id: author, name: author }, rel: 'stranger', text: '', url: null, flownAt: '2026-12-13T00:00:00Z', price, owned }) as HomeWork;

describe('the pouch (client 2026-12-13)', () => {
  it('one price for every work: 8 yen, and all 8 go to the maker (client 2026-12-13)', () => {
    expect(WORK_PRICE_JPY).toBe(8);
    expect(POUCH_FEE_BPS_DEFAULT).toBe(0);
  });

  it('by age: no market under 13, junior high 13–15 (sells with a guardian\'s yes), open from 16 or with no birth year', () => {
    const now = new Date('2026-12-13T00:00:00Z');
    expect(pouchMarketOf(2014, now)).toBe('none');
    expect(pouchMarketOf(2013, now)).toBe('junior');
    expect(pouchMarketOf(2011, now)).toBe('junior');
    expect(pouchMarketOf(2010, now)).toBe('open');
    expect(pouchMarketOf(null, now)).toBe('open');
    expect(pouchCanSell('none', true)).toBe(false);
    expect(pouchCanSell('junior', false)).toBe(false);
    expect(pouchCanSell('junior', true)).toBe(true);
    expect(pouchCanSell('open', false)).toBe(true);
  });

  it('is on for everyone with POUCH=on, else only for a tester who switched it on', () => {
    expect(pouchOn({ tester: false, flag: null }, 'on')).toBe(true);
    expect(pouchOn({ tester: false, flag: '1' }, 'off')).toBe(false);
    expect(pouchOn({ tester: true, flag: '1' }, 'off')).toBe(true);
    expect(pouchOn({ tester: true, flag: null }, undefined)).toBe(false);
  });

  it('a trio holds at most one work for sale (owned ones count as free)', () => {
    const view = {
      trend: [w('t1', 'a', 8), w('t2', 'b')],
      recommended: [w('r1', 'c', 8), w('r2', 'd')],
      fresh: [w('f1', 'e', 8), w('f2', 'f', 8, true)],
    };
    const trio = nextTrio(view, new Set());
    const paid = Object.values(trio).filter((x) => x && (x.price ?? 0) > 0 && !x.owned);
    expect(paid).toHaveLength(1);
    expect(trio.trend?.id).toBe('t1');
    expect(trio.recommended?.id).toBe('r2');
    expect(trio.fresh?.id).toBe('f2');
  });

  it('speaks easy Japanese, no emoji', () => {
    expect(POUCH_WORDS.buy()).toBe('8円で観る');
    expect(POUCH_WORDS.monthLeft(800, '2027-01-05T10:00:00Z')).toBe('1月5日までに あと800円');
    expect(POUCH_WORDS.monthLeft(8)).toBe('次にふえる日まで あと8円');
    for (const v of Object.values(POUCH_WORDS)) {
      const s = typeof v === 'function' ? (v as (n?: number) => string)() : v;
      expect(s).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(s).not.toMatch(/AI/);
    }
  });
});
