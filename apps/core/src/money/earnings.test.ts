import { describe, expect, it } from 'vitest';
import { payableYen, planSale, planSellerLeaves, saleDisplay, splitEarnings } from './earnings';

describe('sale plan (MARKET_FEE_BPS = 800: 8% gross including the card fee)', () => {
  it('8 yen: buyer pays 8.0 mana, seller 7.36 yen, platform 0.64 yen', () => {
    const p = planSale(8);
    expect(p).toEqual({ priceTenths: 80, priceHundredths: 800, feeHundredths: 64, sellerHundredths: 736 });
    expect(p.feeHundredths + p.sellerHundredths).toBe(p.priceHundredths);
  });
  it('the seller screen: 8円が売れた / 手数料 −0.6円 / 入金 約7.4円', () => {
    expect(saleDisplay(planSale(8))).toEqual({ priceYen: 8, feeYen: 0.6, netYen: 7.4 });
  });
  it('fee + seller always add up to the price (rounding table)', () => {
    for (const price of [1, 2, 3, 5, 8, 13, 88, 100, 999]) {
      const p = planSale(price);
      expect(p.feeHundredths + p.sellerHundredths).toBe(price * 100);
      expect(p.feeHundredths).toBe(Math.round(price * 8));
    }
  });
  it('rejects a price that is not whole yen', () => {
    expect(() => planSale(0)).toThrow();
    expect(() => planSale(8.5)).toThrow();
  });
});

describe('seller leaves: refund from UNPAID earnings only, newest first', () => {
  const at = (n: number) => new Date(2026, 11, n);
  const sold = (id: string, day: number) => ({ id, sellerHundredths: 736, createdAt: at(day) });
  it('enough unpaid: everything is refunded', () => {
    const r = planSellerLeaves([sold('a', 1), sold('b', 2), sold('c', 3)], 3 * 736);
    expect(r).toMatchObject({ refund: ['c', 'b', 'a'], skipped: [], remainingHundredths: 0 });
  });
  it('part of it already paid out: the newest are refunded, the oldest are not (the platform never pays)', () => {
    const r = planSellerLeaves([sold('a', 1), sold('b', 2), sold('c', 3)], 2 * 736 + 100);
    expect(r.refund).toEqual(['c', 'b']);
    expect(r.skipped).toEqual(['a']);
    expect(r.remainingHundredths).toBe(100);
  });
  it('nothing unpaid: nobody is refunded; a negative figure counts as zero', () => {
    expect(planSellerLeaves([sold('a', 1)], 0).refund).toEqual([]);
    expect(planSellerLeaves([sold('a', 1)], -50).refund).toEqual([]);
  });
});

describe('hold and payout rounding', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  it('credits newer than 14 days are pending, older are available', () => {
    const credits = [{ hundredths: 736, at: new Date('2026-12-01T00:00:00Z') }, { hundredths: 736, at: new Date('2026-12-05T00:00:00Z') }, { hundredths: 736, at: new Date('2026-12-19T00:00:00Z') }];
    expect(splitEarnings(2208, credits, now)).toEqual({ pending: 736, available: 1472 });
  });
  it('exactly 14 days old is available', () => {
    expect(splitEarnings(736, [{ hundredths: 736, at: new Date('2026-12-06T00:00:00Z') }], now)).toEqual({ pending: 0, available: 736 });
  });
  it('a payout rounds DOWN to whole yen and the fraction stays', () => {
    expect(payableYen(299_999)).toBe(2999);
    expect(payableYen(300_000)).toBe(3000);
    expect(payableYen(99)).toBe(0);
    expect(payableYen(-5)).toBe(0);
  });
});
