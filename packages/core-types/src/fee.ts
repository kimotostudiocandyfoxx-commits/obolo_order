/**
 * The works market fee (DECISIONS #12): 8% gross INCLUDING the card company's share. One constant, used everywhere.
 * Unused in M1; it lives here so it has one home. Precision: hundredths of a yen per sale.
 */
export const MARKET_FEE_BPS = 800;

/** split a price in whole yen into hundredths of a yen: fee (rounded half up) and the seller's share. 8 yen -> 64 / 736 */
export function splitMarketFee(priceYen: number, feeBps: number = MARKET_FEE_BPS): { feeHundredths: number; sellerHundredths: number } {
  const total = Math.round(priceYen * 100);
  const feeHundredths = Math.round((total * feeBps) / 10_000);
  return { feeHundredths, sellerHundredths: total - feeHundredths };
}
