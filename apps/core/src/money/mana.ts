import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Bucket } from '@obolo/core-types';
import { accounts, ledgerEntries, ledgerTxs } from '../db/schema-money';
import { CoreError } from '../errors';
import { platformAcct, postTx, userAcct, type AccountRef, type PostResult, type Q, type Reason } from './ledger';

/**
 * Mana operations on the ledger (DECISIONS #7, #14). Two buckets: `monthly` (resets at each renewal, no carry-over) and `gem` (no expiry in
 * the test). Spend order: monthly first, then gem. Mana never moves between users: every transaction here is user <-> platform.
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
const SINK = platformAcct('platform_mana_sink');
const ISSUER = platformAcct('platform_mana_issuer');

export interface Balances {
  monthly: number;
  gem: number;
}
export async function balancesOf(q: Q, userId: string): Promise<Balances> {
  const rows = await q.select({ type: accounts.type, balance: accounts.balance }).from(accounts).where(and(eq(accounts.userId, userId), inArray(accounts.type, ['mana_monthly', 'mana_gem'])));
  const get = (t: string) => rows.find((r) => r.type === t)?.balance ?? 0;
  return { monthly: get('mana_monthly'), gem: get('mana_gem') };
}

/** how much of `tenths` comes from each bucket (monthly first); work purchases skip the monthly bucket when the switch is off */
export function splitSpend(bal: Balances, tenths: number, purpose: SpendPurpose, monthlyBuysWorks: boolean): { monthly: number; gem: number; short: number } {
  const monthlyOk = purpose === 'work_purchase' && !monthlyBuysWorks ? 0 : bal.monthly;
  const monthly = Math.min(monthlyOk, tenths);
  const gem = Math.min(bal.gem, tenths - monthly);
  return { monthly, gem, short: tenths - monthly - gem };
}

export interface SpendResult {
  txId: string;
  replayed: boolean;
  fromMonthly: number;
  fromGem: number;
}
const fromEntries = (r: PostResult): SpendResult => ({
  txId: r.txId,
  replayed: r.replayed,
  fromMonthly: 0 - (r.entries.find((e) => e.type === 'mana_monthly')?.delta ?? 0),
  fromGem: 0 - (r.entries.find((e) => e.type === 'mana_gem')?.delta ?? 0),
});

function assertAmount(tenths: number): void {
  if (!Number.isSafeInteger(tenths) || tenths <= 0) throw new CoreError('BAD_REQUEST', 'Amount must be a positive whole number of tenths');
}

/**
 * Spends `tenths` from the user (monthly first, then gem) into the platform's sink. All or nothing: `MANA_SHORT` and nothing is written when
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
    accounts: [MONTHLY(o.userId), GEM(o.userId), SINK],
    plan: (bal) => {
      const s = splitSpend({ monthly: bal(MONTHLY(o.userId)), gem: bal(GEM(o.userId)) }, o.tenths, o.purpose, c.monthlyBuysWorks);
      if (s.short > 0 && !o.upTo) throw new CoreError('MANA_SHORT', 'Not enough mana');
      paid = o.tenths - s.short;
      return paid === 0
        ? []
        : [{ account: MONTHLY(o.userId), delta: -s.monthly }, { account: GEM(o.userId), delta: -s.gem }, { account: SINK, delta: paid }];
    },
  }).catch((e: unknown) => {
    // an up-to spend with nothing available posts nothing (postTx refuses an empty transaction): that is a valid "paid 0"
    if (o.upTo && e instanceof Error && e.message === 'ledger: nothing to post') return null;
    throw e;
  });
  if (!r) return { txId: '', replayed: false, fromMonthly: 0, fromGem: 0, paid: 0, short: o.tenths };
  const s = fromEntries(r);
  const total = s.fromMonthly + s.fromGem;
  return { ...s, paid: r.replayed ? total : paid, short: o.tenths - (r.replayed ? total : paid) };
}

/** gives the amounts of a spend back to the buckets they came from (a failed making). One refund per key. */
export async function refundSpend(q: Q, c: MoneyCtx, o: { userId: string; fromMonthly: number; fromGem: number; reason: Reason; key: string; refType?: string; refId?: string }): Promise<PostResult> {
  const total = o.fromMonthly + o.fromGem;
  assertAmount(total);
  return postTx(q, {
    key: o.key,
    fingerprint: `refund:${o.userId}:${o.fromMonthly}:${o.fromGem}`,
    reason: o.reason,
    userId: o.userId,
    refType: o.refType,
    refId: o.refId,
    test: c.test,
    now: c.now,
    accounts: [MONTHLY(o.userId), GEM(o.userId), SINK],
    plan: () => [
      { account: SINK, delta: -total },
      ...(o.fromMonthly ? [{ account: MONTHLY(o.userId), delta: o.fromMonthly }] : []),
      ...(o.fromGem ? [{ account: GEM(o.userId), delta: o.fromGem }] : []),
    ],
  });
}

/** mana in from the issuer: the monthly grant, a gem purchase, or a test grant. The issuer is the platform's side of mana that did not exist before. */
export async function grantMana(q: Q, c: MoneyCtx, o: { userId: string; bucket: Bucket; tenths: number; reason: Extract<Reason, 'monthly_grant' | 'gem_purchase' | 'test_grant'>; key: string; refType?: string; refId?: string }): Promise<PostResult> {
  assertAmount(o.tenths);
  const target = o.bucket === 'monthly' ? MONTHLY(o.userId) : GEM(o.userId);
  return postTx(q, {
    key: o.key,
    fingerprint: `grant:${o.userId}:${o.bucket}:${o.tenths}`,
    reason: o.reason,
    userId: o.userId,
    refType: o.refType,
    refId: o.refId,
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
}
/** the user's last mana entries, newest first */
export async function manaHistory(q: Q, userId: string, limit = 50): Promise<HistoryRow[]> {
  const rows = await q
    .select({ at: ledgerEntries.createdAt, reason: ledgerTxs.reason, type: accounts.type, delta: ledgerEntries.delta, balanceAfter: ledgerEntries.balanceAfter, id: ledgerEntries.id })
    .from(ledgerEntries)
    .innerJoin(accounts, eq(accounts.id, ledgerEntries.accountId))
    .innerJoin(ledgerTxs, eq(ledgerTxs.id, ledgerEntries.txId))
    .where(and(eq(accounts.userId, userId), inArray(accounts.type, ['mana_monthly', 'mana_gem'])))
    .orderBy(desc(ledgerEntries.createdAt), desc(ledgerEntries.id))
    .limit(limit);
  return rows.map((r) => ({ at: r.at, reason: r.reason, bucket: r.type === 'mana_monthly' ? 'monthly' : 'gem', delta: r.delta, balanceAfter: r.balanceAfter }));
}
