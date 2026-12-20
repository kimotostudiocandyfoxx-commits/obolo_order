import { describe, expect, it } from 'vitest';
import { byteDaysOf, daysBetween, DEFAULT_RULE, jstDay, makingPriceTenths, storageFeeTenths, storageUnitTenthsPerGb, yenToMicro, type StorageRule } from './formulas';

describe('making price: ceil(cost / (1 - fee) x 1.08) in tenths of a mana', () => {
  // cost (yen) -> exact mana before rounding -> tenths charged. fee 3.6%, margin 8%.
  const table: [number, number, number][] = [
    [0.2, 0.224, 3], // cheap image model: 0.3 mana
    [0.3, 0.336, 4],
    [0.5, 0.56, 6],
    [1, 1.1203, 12],
    [2, 2.2406, 23],
    [4, 4.4813, 45],
    [8, 8.9627, 90],
    [18, 20.166, 202],
    [88, 98.5892, 986],
  ];
  it.each(table)('cost %s yen -> %s mana exact -> %s tenths', (cost, exact, tenths) => {
    expect(makingPriceTenths(yenToMicro(cost))).toBe(tenths);
    expect(exact).toBeCloseTo((cost / 0.964) * 1.08, 3);
    expect(tenths / 10).toBeGreaterThanOrEqual((cost / 0.964) * 1.08 - 1e-9); // never under the rule
    expect((tenths - 1) / 10).toBeLessThan((cost / 0.964) * 1.08); // and never more than one tenth over
  });
  it('no cost -> nothing; a tiny cost still costs one tenth', () => {
    expect(makingPriceTenths(0)).toBe(0);
    expect(makingPriceTenths(-5)).toBe(0);
    expect(makingPriceTenths(1)).toBe(1);
  });
  it('the price always covers cost + the card fee on it + 8% (OBOLO never sells below the rule)', () => {
    for (let micro = 1; micro < 3_000_000; micro += 9_973) {
      const tenths = makingPriceTenths(micro);
      const yenIn = (tenths / 10) * (1 - 0.036); // what one mana brings after the card fee
      expect(yenIn).toBeGreaterThanOrEqual((micro / 1e6) * 1.08 - 1e-9);
    }
  });
  it('a bigger cost never costs less (monotone)', () => {
    let last = 0;
    for (let micro = 0; micro < 2_000_000; micro += 7_919) {
      const t = makingPriceTenths(micro);
      expect(t).toBeGreaterThanOrEqual(last);
      last = t;
    }
  });
  it('other fee and margin values follow the same rule', () => {
    expect(makingPriceTenths(yenToMicro(10), { feeBps: 0, marginBps: 800 })).toBe(108);
    expect(makingPriceTenths(yenToMicro(10), { feeBps: 360, marginBps: 0 })).toBe(104); // 10.373 -> 10.4
    expect(() => makingPriceTenths(1, { feeBps: 10_000, marginBps: 0 })).toThrow();
  });
});

describe('storage fee: ceil(average GB x unit), unit = R2 cost with fee share then +8%', () => {
  const s: StorageRule = { costMicroYenPerGb: yenToMicro(0.015 * 150), gbBytes: 1_000_000_000, rule: DEFAULT_RULE };
  it('the unit is about 2.5 mana per GB-month (2.52 exact)', () => {
    expect(storageUnitTenthsPerGb(s)).toBeCloseTo(25.2, 1);
  });
  it('rounding table (30-day month, constant use)', () => {
    const month = (gb: number) => storageFeeTenths(gb * 1e9 * 30, 30, s);
    expect(month(0)).toBe(0);
    expect(month(0.001)).toBe(1); // 1 MB: at least a tenth
    expect(month(0.1)).toBe(3); // 2.52
    expect(month(0.5)).toBe(13); // 12.6
    expect(month(1)).toBe(26); // 25.2 rounded up once
    expect(month(10)).toBe(253); // 252.07
    expect(month(40)).toBe(1009); // 1008.3
  });
  it('the average is over the days: half a month at 2 GB = one month at 1 GB', () => {
    expect(storageFeeTenths(2e9 * 15, 30, s)).toBe(storageFeeTenths(1e9 * 30, 30, s));
  });
  it('rounds up once on the total, not per day', () => {
    // 1 byte for 30 days would be 30 separate round-ups if rounded per day
    expect(storageFeeTenths(30, 30, s)).toBe(1);
  });
});

describe('days and snapshots', () => {
  it('JST day boundary: 15:00Z is already the next day in Tokyo', () => {
    expect(jstDay(new Date('2026-12-20T14:59:59Z'))).toBe('2026-12-20');
    expect(jstDay(new Date('2026-12-20T15:00:00Z'))).toBe('2026-12-21');
  });
  it('daysBetween is [start, end)', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(daysBetween('2026-12-30', '2026-12-30')).toEqual([]);
  });
  it('a day with no snapshot carries the previous one forward', () => {
    const m = new Map([['2026-12-02', 100], ['2026-12-05', 40]]);
    // days 01..06: 0(before first, carryIn 0) 100 100 100 40 40 -> 380
    expect(byteDaysOf(m, '2026-12-01', '2026-12-07')).toEqual({ byteDays: 380, days: 6 });
    expect(byteDaysOf(new Map(), '2026-12-01', '2026-12-04', 7)).toEqual({ byteDays: 21, days: 3 });
  });
});
