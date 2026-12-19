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
  it('3 of the 12 mock works are for sale', () => {
    expect([...Array(12).keys()].filter((n) => mockPriceOf(n) === 8)).toHaveLength(3);
    expect(mockPriceOf(14)).toBe(8); // wraps
  });
  it('onPurchase is a mock hook that resolves true', async () => {
    expect(await onPurchase({ id: 'w1', price: 8 })).toBe(true);
  });
});
