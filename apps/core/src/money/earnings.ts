import { EARNINGS_HOLD_DAYS, MARKET_FEE_BPS, splitMarketFee, TENTHS_PER_MANA } from '@obolo/core-types';
import { CoreError } from '../errors';
import type { MoneyCtx } from './mana';
import { putBack, takesOf, txKnown } from './mana';
import { spendableLots, splitFromLots, takeFromLots } from './lots';
import { lockUserMoney, platformAcct, postTx, userAcct, type EntryPlan, type PostResult, type Q } from './ledger';

/**
 * Earnings (yen, integer HUNDREDTHS) for the works market (DECISIONS #3, #12, #13, #15, #16). Pure planning functions first, then two small
 * executors that put the plans on the ledger. There is NO buying endpoint and NO payout in M2 (M4/M5): these exist so the data model and the
 * invariants are proven now. No mana ever moves to another user: the buyer's mana goes to the platform sink, the seller is credited yen.
 */

export interface SalePlan {
  priceTenths: number;
  priceHundredths: number;
  /** the platform's 8% gross (0.64 yen on 8), card fee inside */
  feeHundredths: number;
  /** the seller's 92% (7.36 yen on 8) */
  sellerHundredths: number;
}
/** 8 yen -> 80 tenths of mana, 800 hundredths of yen = 64 fee + 736 seller */
export function planSale(priceYen: number, feeBps: number = MARKET_FEE_BPS): SalePlan {
  if (!Number.isInteger(priceYen) || priceYen <= 0) throw new Error('price must be a whole number of yen');
  const { feeHundredths, sellerHundredths } = splitMarketFee(priceYen, feeBps);
  return { priceTenths: priceYen * TENTHS_PER_MANA, priceHundredths: priceYen * 100, feeHundredths, sellerHundredths };
}

/** the seller's screen: 「8円が売れた / 手数料 −0.6円 / 入金 約7.4円」 (stored 0.64 / 7.36, shown to 0.1 yen) */
export function saleDisplay(p: SalePlan): { priceYen: number; feeYen: number; netYen: number } {
  const r1 = (h: number) => Math.round(h / 10) / 10;
  return { priceYen: p.priceHundredths / 100, feeYen: r1(p.feeHundredths), netYen: r1(p.sellerHundredths) };
}

export interface SoldPurchase {
  id: string;
  /** what the seller was credited for it */
  sellerHundredths: number;
  createdAt: Date;
}
/**
 * The seller leaves (or deletes a sold work): buyers get the full price back in mana, paid for by the seller's UNPAID earnings. Newest purchases
 * first; a purchase whose creator share is more than what is still unpaid is NOT refunded (the platform never pays out of its own pocket).
 * Paid-out amounts are never clawed back, so they are simply not in `unpaidHundredths`.
 */
export function planSellerLeaves(purchases: readonly SoldPurchase[], unpaidHundredths: number): { refund: string[]; skipped: string[]; remainingHundredths: number } {
  const newestFirst = [...purchases].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1));
  let left = Math.max(0, unpaidHundredths);
  const refund: string[] = [];
  const skipped: string[] = [];
  for (const p of newestFirst) {
    if (p.sellerHundredths <= left) {
      refund.push(p.id);
      left -= p.sellerHundredths;
    } else skipped.push(p.id);
  }
  return { refund, skipped, remainingHundredths: left };
}

/** pending (inside the 14-day hold) and available (past it) parts of the unpaid balance; `credits` are the sale credits of the account */
export function splitEarnings(balanceHundredths: number, credits: readonly { hundredths: number; at: Date }[], now: Date, holdDays: number = EARNINGS_HOLD_DAYS): { pending: number; available: number } {
  const since = now.getTime() - holdDays * 86_400_000;
  const pending = Math.min(Math.max(0, balanceHundredths), credits.filter((c) => c.at.getTime() > since).reduce((s, c) => s + c.hundredths, 0));
  return { pending, available: Math.max(0, balanceHundredths) - pending };
}
/** payout totals are rounded DOWN to whole yen; the fraction stays in the balance (DECISIONS #12) */
export const payableYen = (availableHundredths: number): number => Math.floor(Math.max(0, availableHundredths) / 100);

const SINK = platformAcct('platform_mana_sink');
const CLEARING = platformAcct('platform_yen_clearing');
const FEE = platformAcct('platform_yen_fee');

export interface SaleInput {
  buyerId: string;
  sellerId: string;
  /** the only work key is the work id */
  workId: string;
  priceYen: number;
  key: string;
}
/**
 * ONE transaction: the buyer's mana (monthly first, then gem; monthly skipped when MONTHLY_MANA_BUYS_WORKS is off) to the sink, and the yen side
 * clearing -> seller earnings (92%) + platform fee (8%). Each unit sums to zero. Used by the later purchase endpoint (M4); tests drive it now.
 */
export async function postSale(q: Q, c: MoneyCtx, o: SaleInput): Promise<PostResult & { plan: SalePlan; fromMonthly: number; fromGem: number }> {
  if (o.buyerId === o.sellerId) throw new Error('a seller cannot buy his own work');
  const plan = planSale(o.priceYen);
  const monthly = userAcct(o.buyerId, 'mana_monthly');
  const gem = userAcct(o.buyerId, 'mana_gem');
  const earn = userAcct(o.sellerId, 'earnings');
  return q.transaction(async (tx) => {
    await lockUserMoney(tx, o.buyerId, c.test, c.now);
    const known = await txKnown(tx, o.key);
    // a work is paid with monthly / gem mana only (as before), earliest expiry first, expired lots never
    const lots = known ? [] : await spendableLots(tx, o.buyerId, c.now, { excludeBuckets: c.monthlyBuysWorks ? ['gift', 'operator'] : ['gift', 'operator', 'monthly'] });
    const s = splitFromLots(lots, plan.priceTenths);
    if (!known && s.short > 0) throw new CoreError('MANA_SHORT', 'Not enough mana');
    const r = await postTx(tx, {
      key: o.key,
      fingerprint: `sale:${o.buyerId}:${o.sellerId}:${o.workId}:${o.priceYen}`,
      reason: 'work_purchase',
      userId: o.buyerId,
      refType: 'work',
      refId: o.workId,
      meta: { sellerId: o.sellerId, feeHundredths: plan.feeHundredths, sellerHundredths: plan.sellerHundredths, lots: s.perLot },
      test: c.test,
      now: c.now,
      accounts: [monthly, gem, SINK, CLEARING, earn, FEE],
      plan: () =>
        [
          { account: monthly, delta: -s.perBucket.monthly },
          { account: gem, delta: -s.perBucket.gem },
          { account: SINK, delta: plan.priceTenths },
          { account: CLEARING, delta: -plan.priceHundredths },
          { account: earn, delta: plan.sellerHundredths },
          { account: FEE, delta: plan.feeHundredths },
        ] satisfies EntryPlan[],
    });
    if (!r.replayed) await takeFromLots(tx, s.perLot);
    const f = (t: string) => 0 - (r.entries.find((e) => e.type === t)?.delta ?? 0);
    return { ...r, plan, fromMonthly: f('mana_monthly'), fromGem: f('mana_gem') };
  });
}

export interface LeaveRefundInput {
  purchaseId: string;
  buyerId: string;
  sellerId: string;
  fromMonthly: number;
  fromGem: number;
  priceYen: number;
  /** the key of the sale: the mana goes back into the lots it was taken from (original expiry) */
  saleKey?: string;
}
/** one purchase of a leaving seller: the buyer gets the full price back in the buckets it came from; the seller's creator share and the platform's 8% are reversed */
export async function postSellerLeavesRefund(q: Q, c: MoneyCtx, o: LeaveRefundInput): Promise<PostResult> {
  const plan = planSale(o.priceYen);
  if (o.fromMonthly + o.fromGem !== plan.priceTenths) throw new Error('refund must return the full price');
  const monthly = userAcct(o.buyerId, 'mana_monthly');
  const gem = userAcct(o.buyerId, 'mana_gem');
  const earn = userAcct(o.sellerId, 'earnings');
  return q.transaction(async (tx) => {
  await lockUserMoney(tx, o.buyerId, c.test, c.now);
  const original = o.saleKey ? takesOf((await txKnown(tx, o.saleKey))?.meta) : [];
  const r = await postTx(tx, {
    key: `seller-leaves:${o.purchaseId}`,
    fingerprint: `leave:${o.purchaseId}:${o.buyerId}:${o.sellerId}:${o.fromMonthly}:${o.fromGem}`,
    reason: 'seller_leaves',
    userId: o.buyerId,
    refType: 'purchase',
    refId: o.purchaseId,
    test: c.test,
    now: c.now,
    accounts: [monthly, gem, SINK, CLEARING, earn, FEE],
    plan: () => [
      { account: SINK, delta: -plan.priceTenths },
      ...(o.fromMonthly ? [{ account: monthly, delta: o.fromMonthly }] : []),
      ...(o.fromGem ? [{ account: gem, delta: o.fromGem }] : []),
      { account: earn, delta: -plan.sellerHundredths },
      { account: FEE, delta: -plan.feeHundredths },
      { account: CLEARING, delta: plan.priceHundredths },
    ],
  });
  if (!r.replayed) await putBack(tx, c, o.buyerId, { operator: 0, gift: 0, monthly: o.fromMonthly, gem: o.fromGem }, original, 'seller_leaves', r.txId);
  return r;
  });
}


