import { describe, expect, it } from 'vitest';
import { byteDaysOf, daysBetween, jstDay, makingPriceTenths, storageFeeTenths, storageUnitTenthsPerGb, yenToMicro, type StorageRule } from './formulas';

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

describe('storage fee: 0 bytes = 0; otherwise max(1.0 mana, 2.5 mana x average GB)', () => {
  const s: StorageRule = { manaPerGbTenths: 25, minFeeTenths: 10, gbBytes: 1_000_000_000 };
  const month = (gb: number) => storageFeeTenths(gb * 1e9 * 30, 30, s);
  it('rounding table (30-day month, constant use)', () => {
    expect(month(0)).toBe(0);
    expect(month(0.000001)).toBe(10); // 1 KB: the minimum, 1.0 mana
    expect(month(0.1)).toBe(10);
    expect(month(0.3)).toBe(10);
    expect(month(0.4)).toBe(10); // exactly 1.0 mana
    expect(month(0.42)).toBe(11); // 1.05 -> 1.1 (nearest tenth, halves up)
    expect(month(0.5)).toBe(13); // 1.25 -> 1.3
    expect(month(1)).toBe(25);
    expect(month(2)).toBe(50);
    expect(month(10)).toBe(250);
    expect(month(40)).toBe(1000);
  });
  it('proportional above the minimum: no hidden step', () => {
    for (let gb = 0.5; gb <= 20; gb += 0.5) expect(month(gb)).toBe(Math.round(gb * 25));
  });
  it('the average is over the days: half a month at 2 GB = one month at 1 GB', () => {
    expect(storageFeeTenths(2e9 * 15, 30, s)).toBe(storageFeeTenths(1e9 * 30, 30, s));
  });
  it('a few bytes for one day of the month still costs the 1.0 minimum (the owner chose a flat 1 mana for small users)', () => {
    expect(storageFeeTenths(1_000_000, 30, s)).toBe(10);
  });
  it('the unit is 2.5 mana', () => {
    expect(storageUnitTenthsPerGb(s)).toBe(25);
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
