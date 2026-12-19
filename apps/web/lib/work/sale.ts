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

/**
 * The lab's mock for-sale works: ONE rule of the work number (about 1 in 6, spread by a hash so it does not follow the friends' id / who pattern). The idle
 * frame, the tap card and Showtime all ask this (through `friendPriceOf` in lib/meadow/cutinWork.ts), so the same work is always the same shape: no re-roll,
 * no default fallback. Production: the work's own `price`.
 */
export const mockPriceOf = (workNo: number): number | null => (((Math.imul(workNo * 2 + 1, 2654435761) >>> 8) % 6) === 0 ? SALE_PRICE : null);

/** HOOK for the real purchase flow (server charge, then the work is the buyer's): mock = a window event, resolves true */
export async function onPurchase(work: { id?: string | number; price?: number | null }): Promise<boolean> {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('work:purchase', { detail: { id: work.id ?? null, price: work.price ?? SALE_PRICE, mock: true } }));
  return true;
}
