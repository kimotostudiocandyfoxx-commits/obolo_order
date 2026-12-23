import { and, desc, eq, inArray, notInArray } from 'drizzle-orm';
import type { Bucket } from '@obolo/core-types';
import { accounts, ledgerEntries, ledgerTxs } from '../db/schema-money';
import { CoreError } from '../errors';
import { platformAcct, postTx, userAcct, type AccountRef, type PostResult, type Q, type Reason } from './ledger';

/**
 * Mana operations on the ledger (DECISIONS #7, #14, stage 6A). Four buckets: `monthly` (resets at a renewal, no carry-over), `gem` (bought for
 * oneself), `gift` (came with an invite) and `operator` (free, issued by the operator). No bucket expires today (expiry is the lawyer's call;
 * an expiry is a new transaction type on one bucket, nothing here assumes none). Mana never moves between users: every transaction is user <-> platform.
 * All amounts are integer tenths.
 */
export interface MoneyCtx {
  test: boolean;
  now: Date;
  /** config switch MONTHLY_MANA_BUYS_WORKS */
  monthlyBuysWorks: boolean;
}
export type SpendPurpose = 'making' | 'storage' | 'work_purchase';

const MONTHLY = (u: string) => userAcct(u, 'mana_monthly');
const GEM = (u: string) => userAcct(u, 'mana_gem');
const GIFT = (u: string) => userAcct(u, 'mana_gift');
const OPERATOR = (u: string) => userAcct(u, 'mana_operator');
const SINK = platformAcct('platform_mana_sink');
const ISSUER = platformAcct('platform_mana_issuer');
export const HOLD_ACCT = platformAcct('platform_mana_hold');

/**
 * The order a spend draws from the buckets. Free mana first (operator-issued, then the monthly grant), then mana that came with an invite,
 * then mana the member bought. The order is ONE constant so the owner's lawyer can change it (it matters for how unused mana is treated).
 */
export const SPEND_ORDER = ['operator', 'monthly', 'gift', 'gem'] as const;
export const bucketAcct = (u: string, b: Bucket): AccountRef => (b === 'monthly' ? MONTHLY(u) : b === 'gem' ? GEM(u) : b === 'gift' ? GIFT(u) : OPERATOR(u));
export const ALL_BUCKET_TYPES = ['mana_monthly', 'mana_gem', 'mana_gift', 'mana_operator'] as const;
const bucketOfType = (t: string): Bucket => (t === 'mana_monthly' ? 'monthly' : t === 'mana_gem' ? 'gem' : t === 'mana_gift' ? 'gift' : 'operator');

export interface Balances {
  monthly: number;
  gem: number;
  gift: number;
  operator: number;
}
export type Taken = Record<Bucket, number>;
const zeroTaken = (): Taken => ({ operator: 0, monthly: 0, gift: 0, gem: 0 });

export async function balancesOf(q: Q, userId: string): Promise<Balances> {
  const rows = await q.select({ type: accounts.type, balance: accounts.balance }).from(accounts).where(and(eq(accounts.userId, userId), inArray(accounts.type, [...ALL_BUCKET_TYPES])));
  const get = (t: string) => rows.find((r) => r.type === t)?.balance ?? 0;
  return { monthly: get('mana_monthly'), gem: get('mana_gem'), gift: get('mana_gift'), operator: get('mana_operator') };
}
export const totalOf = (b: Balances): number => b.monthly + b.gem + b.gift + b.operator;

/** how much of `tenths` comes from each bucket (SPEND_ORDER); work purchases skip the monthly bucket when the switch is off */
export function splitSpend(bal: Partial<Balances>, tenths: number, purpose: SpendPurpose, monthlyBuysWorks: boolean): Taken & { short: number } {
  const out = zeroTaken();
  let left = tenths;
  for (const b of SPEND_ORDER) {
    const have = b === 'monthly' && purpose === 'work_purchase' && !monthlyBuysWorks ? 0 : (bal[b] ?? 0);
    const t = Math.min(have, left);
    out[b] = t;
    left -= t;
  }
  return { ...out, short: left };
}

export interface SpendResult {
  txId: string;
  replayed: boolean;
  fromMonthly: number;
  fromGem: number;
  fromGift: number;
  fromOperator: number;
}
const fromEntries = (r: PostResult): SpendResult => ({
  txId: r.txId,
  replayed: r.replayed,
  fromMonthly: 0 - (r.entries.find((e) => e.type === 'mana_monthly')?.delta ?? 0),
  fromGem: 0 - (r.entries.find((e) => e.type === 'mana_gem')?.delta ?? 0),
  fromGift: 0 - (r.entries.find((e) => e.type === 'mana_gift')?.delta ?? 0),
  fromOperator: 0 - (r.entries.find((e) => e.type === 'mana_operator')?.delta ?? 0),
});

export function assertAmount(tenths: number): void {
  if (!Number.isSafeInteger(tenths) || tenths <= 0) throw new CoreError('BAD_REQUEST', 'Amount must be a positive whole number of tenths');
}

const userBuckets = (u: string): AccountRef[] => SPEND_ORDER.map((b) => bucketAcct(u, b));

/**
 * Spends `tenths` from the user (SPEND_ORDER) into the platform's sink. All or nothing: `MANA_SHORT` and nothing is written when
 * the buckets cannot cover it. `upTo` takes what is there instead (the storage fee: the shortfall becomes a recorded debt). Idempotent on `key`.
 */
export async function spendMana(
  q: Q,
  c: MoneyCtx,
  o: { userId: string; tenths: number; purpose: SpendPurpose; reason: Reason; key: string; refType?: string; refId?: string; upTo?: boolean },
): Promise<SpendResult & { paid: number; short: number }> {
  assertAmount(o.tenths);
  let paid = o.tenths;
  const r = await postTx(q, {
    key: o.key,
    fingerprint: `spend:${o.userId}:${o.tenths}:${o.purpose}:${o.upTo ? 'upto' : 'all'}`,
    reason: o.reason,
    userId: o.userId,
    refType: o.refType,
    refId: o.refId,
    test: c.test,
    now: c.now,
    accounts: [...userBuckets(o.userId), SINK],
    plan: (bal) => {
      const s = splitSpend(Object.fromEntries(SPEND_ORDER.map((b) => [b, bal(bucketAcct(o.userId, b))])), o.tenths, o.purpose, c.monthlyBuysWorks);
      if (s.short > 0 && !o.upTo) throw new CoreError('MANA_SHORT', 'Not enough mana');
      paid = o.tenths - s.short;
      return paid === 0 ? [] : [...SPEND_ORDER.map((b) => ({ account: bucketAcct(o.userId, b), delta: -s[b] })), { account: SINK, delta: paid }];
    },
  }).catch((e: unknown) => {
    // an up-to spend with nothing available posts nothing (postTx refuses an empty transaction): that is a valid "paid 0"
    if (o.upTo && e instanceof Error && e.message === 'ledger: nothing to post') return null;
    throw e;
  });
  if (!r) return { txId: '', replayed: false, fromMonthly: 0, fromGem: 0, fromGift: 0, fromOperator: 0, paid: 0, short: o.tenths };
  const s = fromEntries(r);
  const total = s.fromMonthly + s.fromGem + s.fromGift + s.fromOperator;
  return { ...s, paid: r.replayed ? total : paid, short: o.tenths - (r.replayed ? total : paid) };
}

/** gives the amounts of a spend back to the buckets they came from (a failed making). One refund per key. */
export async function refundSpend(q: Q, c: MoneyCtx, o: { userId: string; fromMonthly: number; fromGem: number; fromGift?: number; fromOperator?: number; reason: Reason; key: string; refType?: string; refId?: string }): Promise<PostResult> {
  const back: Taken = { monthly: o.fromMonthly, gem: o.fromGem, gift: o.fromGift ?? 0, operator: o.fromOperator ?? 0 };
  const total = back.monthly + back.gem + back.gift + back.operator;
  assertAmount(total);
  return postTx(q, {
    key: o.key,
    fingerprint: `refund:${o.userId}:${back.monthly}:${back.gem}:${back.gift}:${back.operator}`,
    reason: o.reason,
    userId: o.userId,
    refType: o.refType,
    refId: o.refId,
    test: c.test,
    now: c.now,
    accounts: [...userBuckets(o.userId), SINK],
    plan: () => [{ account: SINK, delta: -total }, ...SPEND_ORDER.filter((b) => back[b] > 0).map((b) => ({ account: bucketAcct(o.userId, b), delta: back[b] }))],
  });
}

/** mana in from the issuer: the monthly grant, a gem purchase, an invite gift, an operator grant. The issuer is the platform's side of mana that did not exist before. */
export async function grantMana(
  q: Q,
  c: MoneyCtx,
  o: { userId: string; bucket: Bucket; tenths: number; reason: Extract<Reason, 'monthly_grant' | 'gem_purchase' | 'test_grant' | 'invite_gift' | 'operator_grant'>; key: string; refType?: string; refId?: string; meta?: Record<string, unknown> },
): Promise<PostResult> {
  assertAmount(o.tenths);
  const target = bucketAcct(o.userId, o.bucket);
  return postTx(q, {
    key: o.key,
    fingerprint: `grant:${o.userId}:${o.bucket}:${o.tenths}`,
    reason: o.reason,
    userId: o.userId,
    refType: o.refType,
    refId: o.refId,
    ...(o.meta ? { meta: o.meta } : {}),
    test: c.test,
    now: c.now,
    accounts: [target, ISSUER],
    plan: () => [{ account: ISSUER, delta: -o.tenths }, { account: target, delta: o.tenths }],
  });
}

/** the monthly bucket goes to zero at the renewal (no carry-over): the remainder moves to the sink as `expiry_reset`. Returns the tenths that expired. */
export async function expireMonthly(q: Q, c: MoneyCtx, o: { userId: string; key: string }): Promise<number> {
  let expired = 0;
  const accountsOf: AccountRef[] = [MONTHLY(o.userId), SINK];
  const r = await postTx(q, {
    key: o.key,
    fingerprint: `expire:${o.userId}`,
    reason: 'expiry_reset',
    userId: o.userId,
    test: c.test,
    now: c.now,
    accounts: accountsOf,
    plan: (bal) => {
      expired = bal(MONTHLY(o.userId));
      return expired > 0 ? [{ account: MONTHLY(o.userId), delta: -expired }, { account: SINK, delta: expired }] : [];
    },
  }).catch((e: unknown) => {
    if (e instanceof Error && e.message === 'ledger: nothing to post') return null;
    throw e;
  });
  if (!r) return 0;
  return r.replayed ? 0 - (r.entries.find((e) => e.type === 'mana_monthly')?.delta ?? 0) : expired;
}

export interface HistoryRow {
  at: Date;
  reason: string;
  bucket: Bucket;
  delta: number;
  balanceAfter: number;
  purpose?: string;
  capped?: boolean;
}
/**
 * The member's mana history, newest first, one row per business event: a hold is not shown (the balance already excludes held mana); a settle
 * is shown as what was CHARGED (negative), whatever was given back; everything else is the entry itself.
 */
export async function manaHistory(q: Q, userId: string, limit = 50): Promise<HistoryRow[]> {
  const rows = await q
    .select({ at: ledgerEntries.createdAt, reason: ledgerTxs.reason, type: accounts.type, delta: ledgerEntries.delta, balanceAfter: ledgerEntries.balanceAfter, id: ledgerEntries.id, txId: ledgerEntries.txId, meta: ledgerTxs.meta })
    .from(ledgerEntries)
    .innerJoin(accounts, eq(accounts.id, ledgerEntries.accountId))
    .innerJoin(ledgerTxs, eq(ledgerTxs.id, ledgerEntries.txId))
    .where(and(eq(accounts.userId, userId), inArray(accounts.type, [...ALL_BUCKET_TYPES]), notInArray(ledgerTxs.reason, ['hold', 'hold_release'])))
    .orderBy(desc(ledgerEntries.createdAt), desc(ledgerEntries.id))
    .limit(limit * 4);
  // a settle touches several buckets: fold them into one row
  const out: HistoryRow[] = [];
  const seen = new Map<string, HistoryRow>();
  for (const r of rows) {
    if (r.reason === 'settle') {
      const meta = r.meta as { purpose?: string; charged?: number; capped?: boolean };
      const prev = seen.get(r.txId);
      if (prev) { prev.balanceAfter += r.balanceAfter; continue; } // the balances of the buckets this settle touched, added
      const row: HistoryRow = { at: r.at, reason: r.reason, bucket: bucketOfType(r.type), delta: -(meta.charged ?? 0), balanceAfter: r.balanceAfter, ...(meta.purpose ? { purpose: meta.purpose } : {}), ...(meta.capped ? { capped: true } : {}) };
      seen.set(r.txId, row);
      out.push(row);
      continue;
    }
    out.push({ at: r.at, reason: r.reason, bucket: bucketOfType(r.type), delta: r.delta, balanceAfter: r.balanceAfter });
  }
  return out.slice(0, limit);
}
