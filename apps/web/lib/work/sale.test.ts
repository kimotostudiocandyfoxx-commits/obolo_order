import { describe, expect, it } from 'vitest';
import { SALE_PRICE, isForSale, mockPriceOf, onPurchase, saleVariantOf } from './sale';

describe('for-sale works', () => {
  it('a flat 8 yen; null / undefined / 0 are normal works', () => {
    expect(SALE_PRICE).toBe(8);
    expect(isForSale(8)).toBe(true);
    expect(isForSale(null)).toBe(false);
    expect(isForSale(undefined)).toBe(false);
    expect(isForSale(0)).toBe(false);
  });
  it('the variant flag defaults to b', () => {
    expect(saleVariantOf('')).toBe('b');
    expect(saleVariantOf('?sale=a')).toBe('a');
    expect(saleVariantOf('?sale=c')).toBe('c');
    expect(saleVariantOf('?sale=z')).toBe('b');
  });
  it('about 1 in 6 mock works are for sale, and the rule is a pure function of the work number', () => {
    const n = 1200, c = Array.from({ length: n }, (_, i) => mockPriceOf(i)).filter((x) => x === 8).length;
    expect(c / n).toBeGreaterThan(0.12);
    expect(c / n).toBeLessThan(0.22);
    expect(mockPriceOf(37)).toBe(mockPriceOf(37));
  });
  it('onPurchase is a mock hook that resolves true', async () => {
    expect(await onPurchase({ id: 'w1', price: 8 })).toBe(true);
  });
});
