/**
 * FOR-SALE works (owner 2026-12-19): any planet can sell works, every sale price is a flat 8 yen per work. A for-sale work is shown in the frame kit as a
 * wrapped teaser (shape + the numeral 8, never colour alone); `price` on a work: null / undefined = a normal work, 8 = for sale.
 * No real payment: `onPurchase` is the one hook the real flow replaces (the mock only fires a window event so the lab can see it).
 */
export const SALE_PRICE = 8;
export type SaleVariant = 'a' | 'b' | 'c';
/** ?sale=a | b | c (default b: the figure-8 frame) */
export const saleVariantOf = (search: string): SaleVariant => {
  const v = new URLSearchParams(search).get('sale');
  return v === 'a' || v === 'c' ? v : 'b';
};
export const isForSale = (price?: number | null): boolean => price != null && price > 0;

/** the lab's mock for-sale works among the friends' mock works (workNo % 12 = the cast index): 3 of 12 */
const MOCK_SALE = new Set([2, 6, 9]);
export const mockPriceOf = (workNo: number): number | null => (MOCK_SALE.has(((workNo % 12) + 12) % 12) ? SALE_PRICE : null);

/** HOOK for the real purchase flow (server charge, then the work is the buyer's): mock = a window event, resolves true */
export async function onPurchase(work: { id?: string | number; price?: number | null }): Promise<boolean> {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('work:purchase', { detail: { id: work.id ?? null, price: work.price ?? SALE_PRICE, mock: true } }));
  return true;
}
