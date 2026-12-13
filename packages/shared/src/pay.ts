import { z } from 'zod';
import { MONTHLY_GRANT_MANA } from './config';
import { ORDER_PRICE_JPY } from './journey';
import { fxMonth } from './manaPrice';

/**
 * More ways to pay (client decisions 2026-11-29).
 *
 *  - Order passes: prepaid months of the Obolo Order, bought once (no auto-renewal), beside the ¥88/month card
 *    subscription. A pass stacks onto any remaining pass time and onto an active subscription's period end; each of its
 *    months brings MONTHLY_GRANT_MANA (the first at purchase, the next ones on each month boundary).
 *  - Two providers for one-time payments: Stripe (card, PayPay, konbini, JP bank transfer) and KOMOJU (carrier billing,
 *    e-money …, only when its key is set on the server).
 *  - Under 18 (by birth year): at most MINOR_MONTHLY_PAY_MAX_JPY a month (their own cycle, capCycle — client 2026-12-13) over every payment, and a
 *    one-time 「保護者の人の同意を得ています」 before the first one.
 *  - A balance never goes above MANA_BALANCE_MAX: a purchase that would pass it is refused, monthly grants stop there.
 */

/** the passes: 1 yen = 1 mana month by month — ¥88 per month, no discount (client 2026-11-29) */
export const ORDER_PASSES = [
  { id: 'pass1', months: 1, priceJpy: ORDER_PRICE_JPY * 1 },
  { id: 'pass2', months: 2, priceJpy: ORDER_PRICE_JPY * 2 },
  { id: 'pass3', months: 3, priceJpy: ORDER_PRICE_JPY * 3 },
  { id: 'pass6', months: 6, priceJpy: ORDER_PRICE_JPY * 6 },
  { id: 'pass12', months: 12, priceJpy: ORDER_PRICE_JPY * 12 },
] as const;
export type OrderPass = (typeof ORDER_PASSES)[number];
export type OrderPassId = OrderPass['id'];
export const findOrderPass = (id: string): OrderPass | undefined => ORDER_PASSES.find((p) => p.id === id);
/** the mana a pass brings over its months */
export const passMana = (p: { months: number }) => p.months * MONTHLY_GRANT_MANA;

/** the most mana a member can hold */
export const MANA_BALANCE_MAX = 8_888_888;
/** under this age (by birth year, as isChild) the monthly payment cap and the guardian check apply */
export const MINOR_PAY_AGE = 18;
/** the most an under-18 member can pay in one month (their own cycle, capCycle), all providers and kinds together */
export const MINOR_MONTHLY_PAY_MAX_JPY = 8888;
/**
 * Client 2026-12-13 (monthly limits by school age): junior high and younger (15 and under, by birth year) at most this a
 * month (their own cycle, capCycle); high school (16–17) MINOR_MONTHLY_PAY_MAX_JPY; adults no monthly cap.
 */
export const JUNIOR_PAY_MAX_AGE = 15;
export const JUNIOR_MONTHLY_PAY_MAX_JPY = 888;
/** Stripe's konbini minimum: a ¥88 pass or gem can't be paid at a konbini */
export const KONBINI_MIN_JPY = 120;
/** days before the end of a pass when {bati} says ORDER_SOON_LINE (and again on the day) */
export const ORDER_SOON_DAYS = 3;

export const PAY_WORDS = {
  soon: 'そろそろ、オーダーの期限だよ',
  guardian: '保護者の人の同意を得ています',
  konbini: 'コンビニは2か月分（176円）から',
  stripe: 'カード・PayPay・コンビニ・振込',
  komoju: 'キャリア決済・電子マネーなど',
  minorCap: '18さい未満の人は、1か月に8,888円までしか支払えないよ。次にマナがふえる日になったら、また買えるよ',
  juniorCap: '中学生までの人は、1か月に888円までしか支払えないよ。次にマナがふえる日になったら、また買えるよ',
  ceiling: 'マナは8,888,888までしか持てないよ。少し使ってから、また買ってね',
  guardianNeeded: '支払いの前に、保護者の人の同意をたしかめてね',
  pending: '支払いが済んだら、届くよ（コンビニや振込は、支払ったあとに届きます）',
} as const;

/** under 18 by the year they were born (no year yet = treated as under 18: the year is asked before anything else) */
export function isMinorPayer(birthYear: number | null | undefined, now = new Date()): boolean {
  return !birthYear || now.getFullYear() - birthYear < MINOR_PAY_AGE;
}

/**
 * Client 2026-12-13: this member's monthly limit (yen, over their own monthly cycle — capCycle) by school age — 888 for junior high and
 * younger, 8,888 for high school (and no birth year yet), null for adults. It caps paying (チャージ) and, in the pouch,
 * spending (works bought + mana used for making) alike; incoming 売上 are never capped.
 */
export function monthlyPayCapOf(birthYear: number | null | undefined, now = new Date()): number | null {
  if (!isMinorPayer(birthYear, now)) return null;
  if (birthYear && now.getFullYear() - birthYear <= JUNIOR_PAY_MAX_AGE) return JUNIOR_MONTHLY_PAY_MAX_JPY;
  return MINOR_MONTHLY_PAY_MAX_JPY;
}

/** the calendar month (Japan time) a payment is filed under (the cap itself runs on capCycle since 2026-12-13) */
export const payMonth = (at: Date = new Date()) => fxMonth(at);

/** `n` months after `d` (the same day of month, or the month's last day when it has fewer days), same time of day */
export function addMonths(d: Date, n: number): Date {
  const r = new Date(d.getTime());
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + n);
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}

/**
 * Client 2026-12-13: the monthly limits run on each member's OWN monthly cycle — the moment their mana refills (the
 * Eclipse subscription's renewal, `current_period_end`), or, without one, the day the account was made — never the
 * calendar month. The cycle holding `now`: from `start` (inclusive) to `end` (the next refill), the anchor's day each
 * month (the 29th–31st clamped to the month's end, as addMonths).
 */
export function capCycle(anchor: Date, now: Date = new Date()): { start: Date; end: Date } {
  // months between, then step to the cycle that holds now
  let k = (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + (now.getUTCMonth() - anchor.getUTCMonth());
  let start = addMonths(anchor, k);
  while (start > now) start = addMonths(anchor, --k);
  let end = addMonths(anchor, k + 1);
  while (end <= now) {
    k++;
    start = end;
    end = addMonths(anchor, k + 1);
  }
  return { start, end };
}
/** a member's cycle anchor: the subscription's renewal when there is one, else the account's first day */
export function capAnchorOf(u: { currentPeriodEnd?: Date | null; createdAt: Date }): Date {
  return u.currentPeriodEnd ?? u.createdAt;
}

/**
 * Where a new pass starts and ends: after the latest of now, the remaining pass time and an active subscription's paid
 * period (its months are not paid twice), for `months` months.
 */
export function passSpan(months: number, now: Date, orderUntil?: Date | null, subscriptionEnd?: Date | null): { startsAt: Date; endsAt: Date } {
  let start = now;
  if (orderUntil && orderUntil > start) start = orderUntil;
  if (subscriptionEnd && subscriptionEnd > start) start = subscriptionEnd;
  return { startsAt: start, endsAt: addMonths(start, months) };
}

/**
 * How many of a pass's months have their mana due at `now`: the first at purchase (always 1), month i (1…months-1) once
 * `addMonths(startsAt, i)` has come.
 */
export function passMonthsDue(startsAt: Date, months: number, now: Date): number {
  let due = 1;
  for (let i = 1; i < months; i++) if (addMonths(startsAt, i) <= now) due = i + 1;
  return Math.min(due, months);
}

/** the Japan-time calendar day number of a moment (for "3 days before" / "on the day") */
const jstDay = (d: Date) => Math.floor((d.getTime() + 9 * 3600_000) / 86_400_000);

/**
 * The notice before a pass ends (with no subscription renewing it): 'soon' from ORDER_SOON_DAYS days before, 'today' on
 * its last day (Japan time); null otherwise or after it ended.
 */
export function orderNoticeOf(orderUntil: Date | string | null | undefined, now = new Date()): 'soon' | 'today' | null {
  if (!orderUntil) return null;
  const until = new Date(orderUntil);
  if (until <= now) return null;
  // the last moment of the pass is a little before `until` (the same clock time: the day it ends is its last day)
  const left = jstDay(new Date(until.getTime() - 1)) - jstDay(now);
  if (left <= 0) return 'today';
  if (left <= ORDER_SOON_DAYS) return 'soon';
  return null;
}

export type PayProvider = 'stripe' | 'komoju';
export type PayKind = 'gem' | 'pass' | 'subscription' | 'invite_gift';
export type PaymentState = 'open' | 'awaiting' | 'paid' | 'failed' | 'expired' | 'refunded';

/** GET /billing/options — what the pay screens can offer */
export interface PayOptions {
  stripe: boolean;
  komoju: boolean;
  passes: readonly OrderPass[];
  /** under 18: the guardian check is still needed before the first payment */
  guardianNeeded: boolean;
  /** under 18: what can still be paid this month (null = no cap) */
  monthLeftJpy: number | null;
  manaBalance: number;
  manaMax: number;
}

/**
 * POST /billing/passes/:id/checkout (Stripe Embedded Checkout) or POST /billing/komoju/checkout (a redirect to KOMOJU's
 * hosted page). `demo`: no provider configured — the pass was applied at once without a charge.
 */
export type PayCheckout =
  | { mode: 'stripe'; paymentId: string; publishableKey: string; clientSecret: string; sessionId: string }
  | { mode: 'komoju'; paymentId: string; url: string }
  | { mode: 'demo'; paymentId: string; result: PaymentView };

/** GET /billing/payments/:id — the state of one payment (after Checkout, or back from KOMOJU) */
export interface PaymentView {
  id: string;
  provider: PayProvider | 'demo';
  kind: PayKind;
  product: string;
  amountJpy: number;
  status: PaymentState;
  /** the mana it added (gem) or its first month's mana (pass) */
  manaAdded: number;
  /** a pass: the Order now lasts until (ISO) */
  orderUntil: string | null;
  manaBalance: number | null;
}

export const PayCheckoutBody = z.object({
  kind: z.enum(['gem', 'pass']),
  id: z.string().min(1).max(40),
});
export type PayCheckoutBody = z.infer<typeof PayCheckoutBody>;

export const OrderNoticeToldBody = z.object({ what: z.enum(['soon', 'today']) });
export type OrderNoticeToldBody = z.infer<typeof OrderNoticeToldBody>;
