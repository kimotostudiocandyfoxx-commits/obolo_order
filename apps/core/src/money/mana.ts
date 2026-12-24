import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Bucket } from '@obolo/core-types';
import { accounts, ledgerEntries, ledgerTxs, manaLots } from '../db/schema-money';
import { CoreError } from '../errors';
import { createLot, returnToLots, spendableLots, splitFromLots, takeFromLots, type LotTake } from './lots';
import { lockUserMoney, platformAcct, postTx, userAcct, type AccountRef, type PostResult, type Q, type Reason } from './ledger';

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
  /** EXPIRY_MONTHS (1..6); default 6 */
  expiryMonths?: number;
}
export const monthsOf = (c: MoneyCtx): number => c.expiryMonths ?? 6;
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
export const txKnown = async (q: Q, key: string): Promise<{ meta: Record<string, unknown> } | undefined> => (await q.select({ meta: ledgerTxs.meta }).from(ledgerTxs).where(eq(ledgerTxs.idempotencyKey, key)).limit(1))[0];
export const takesOf = (meta: Record<string, unknown> | undefined): LotTake[] => ((meta?.lots as LotTake[] | undefined) ?? []).filter((x) => x && typeof x.id === 'string');

/**
 * Spends `tenths` from the user's LOTS, earliest expiry first (expired lots are ignored even before the sweep ran), into the platform's sink. All or nothing: `MANA_SHORT` and nothing is written
 * when the unexpired lots cannot cover it. `upTo` takes what is there instead (the storage fee: the shortfall becomes a recorded debt). Idempotent on `key`.
 * The lots used are written into the transaction's meta (`lots`), so a refund can put the mana back into the same lots.
 */
export async function spendMana(
  q: Q,
  c: MoneyCtx,
  o: { userId: string; tenths: number; purpose: SpendPurpose; reason: Reason; key: string; refType?: string; refId?: string; upTo?: boolean },
): Promise<SpendResult & { paid: number; short: number }> {
  assertAmount(o.tenths);
  return q.transaction(async (tx) => {
    await lockUserMoney(tx, o.userId, c.test, c.now);
    const known = await txKnown(tx, o.key);
    const lots = known ? [] : await spendableLots(tx, o.userId, c.now, { excludeBuckets: o.purpose === 'work_purchase' && !c.monthlyBuysWorks ? ['monthly'] : [] });
    const s = splitFromLots(lots, o.tenths);
    if (!known && s.short > 0 && !o.upTo) throw new CoreError('MANA_SHORT', 'Not enough mana');
    const paid = o.tenths - s.short;
    if (!known && paid === 0) return { txId: '', replayed: false, fromMonthly: 0, fromGem: 0, fromGift: 0, fromOperator: 0, paid: 0, short: o.tenths }; // an up-to spend with nothing available posts nothing
    const r = await postTx(tx, {
      key: o.key,
      fingerprint: `spend:${o.userId}:${o.tenths}:${o.purpose}:${o.upTo ? 'upto' : 'all'}`,
      reason: o.reason,
      userId: o.userId,
      refType: o.refType,
      refId: o.refId,
      meta: { lots: s.perLot },
      test: c.test,
      now: c.now,
      accounts: [...userBuckets(o.userId), SINK],
      plan: () => [...SPEND_ORDER.map((b) => ({ account: bucketAcct(o.userId, b), delta: -s.perBucket[b] })), { account: SINK, delta: paid }],
    });
    if (!r.replayed) await takeFromLots(tx, s.perLot);
    const x = fromEntries(r);
    const total = x.fromMonthly + x.fromGem + x.fromGift + x.fromOperator;
    return { ...x, paid: r.replayed ? total : paid, short: o.tenths - (r.replayed ? total : paid) };
  });
}

/**
 * gives the amounts of a spend back (a failed making). One refund per key. With `spendKey` the mana goes back into the SAME lots the spend took it from (original expiry);
 * without it (older spends have no lot record) it goes into a new lot of that bucket issued now.
 */
export async function refundSpend(q: Q, c: MoneyCtx, o: { userId: string; fromMonthly: number; fromGem: number; fromGift?: number; fromOperator?: number; reason: Reason; key: string; refType?: string; refId?: string; spendKey?: string }): Promise<PostResult> {
  const back: Taken = { monthly: o.fromMonthly, gem: o.fromGem, gift: o.fromGift ?? 0, operator: o.fromOperator ?? 0 };
  const total = back.monthly + back.gem + back.gift + back.operator;
  assertAmount(total);
  return q.transaction(async (tx) => {
    await lockUserMoney(tx, o.userId, c.test, c.now);
    const original = o.spendKey ? takesOf((await txKnown(tx, o.spendKey))?.meta) : [];
    const r = await postTx(tx, {
      key: o.key,
      fingerprint: `refund:${o.userId}:${back.monthly}:${back.gem}:${back.gift}:${back.operator}`,
      reason: o.reason,
      userId: o.userId,
      refType: o.refType,
      refId: o.refId,
      meta: { lots: original },
      test: c.test,
      now: c.now,
      accounts: [...userBuckets(o.userId), SINK],
      plan: () => [{ account: SINK, delta: -total }, ...SPEND_ORDER.filter((b) => back[b] > 0).map((b) => ({ account: bucketAcct(o.userId, b), delta: back[b] }))],
    });
    if (!r.replayed) await putBack(tx, c, o.userId, back, original, o.reason, r.txId);
    return r;
  });
}

/** returns `back` (per bucket) to the lots in `original` (same lots, same expiry); whatever has no lot to go to becomes a new lot of its bucket */
export async function putBack(q: Q, c: MoneyCtx, userId: string, back: Taken, original: readonly LotTake[], source: string, txId: string): Promise<void> {
  const left: Taken = { ...back };
  const give: { id: string; t: number }[] = [];
  for (const x of original) {
    const t = Math.min(left[x.bucket], x.t);
    if (t > 0) { give.push({ id: x.id, t }); left[x.bucket] -= t; }
  }
  await returnToLots(q, give);
  for (const b of SPEND_ORDER) if (left[b] > 0) await createLot(q, { userId, bucket: b, source, tenths: left[b], issuedAt: c.now, months: monthsOf(c), test: c.test, txId: undefined, refType: 'refund_tx', refId: txId });
}

/** mana in from the issuer: an invite gift, a gem purchase, an operator grant (and the dormant monthly grant). Every credit becomes a LOT that expires (see lots.ts). */
export async function grantMana(
  q: Q,
  c: MoneyCtx,
  o: { userId: string; bucket: Bucket; tenths: number; reason: Extract<Reason, 'monthly_grant' | 'gem_purchase' | 'test_grant' | 'invite_gift' | 'operator_grant'>; key: string; refType?: string; refId?: string; meta?: Record<string, unknown> },
): Promise<PostResult> {
  assertAmount(o.tenths);
  const target = bucketAcct(o.userId, o.bucket);
  return q.transaction(async (tx) => {
    await lockUserMoney(tx, o.userId, c.test, c.now);
    const r = await postTx(tx, {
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
    if (!r.replayed) {
      const note = typeof o.meta?.note === 'string' ? o.meta.note : undefined;
      await createLot(tx, { userId: o.userId, bucket: o.bucket, source: o.reason, tenths: o.tenths, issuedAt: c.now, months: monthsOf(c), test: c.test, txId: r.txId, refType: o.refType, refId: o.refId, note });
    }
    return r;
  });
}

/** the (dormant) monthly bucket goes to zero: the remainder moves to the sink as `expiry_reset`, and its lots are closed. Returns the tenths that expired. */
export async function expireMonthly(q: Q, c: MoneyCtx, o: { userId: string; key: string }): Promise<number> {
  return q.transaction(async (tx) => {
    await lockUserMoney(tx, o.userId, c.test, c.now);
    let expired = 0;
    const r = await postTx(tx, {
      key: o.key,
      fingerprint: `expire:${o.userId}`,
      reason: 'expiry_reset',
      userId: o.userId,
      test: c.test,
      now: c.now,
      accounts: [MONTHLY(o.userId), SINK],
      plan: (bal) => {
        expired = bal(MONTHLY(o.userId));
        return expired > 0 ? [{ account: MONTHLY(o.userId), delta: -expired }, { account: SINK, delta: expired }] : [];
      },
    }).catch((e: unknown) => {
      if (e instanceof Error && e.message === 'ledger: nothing to post') return null;
      throw e;
    });
    if (!r) return 0;
    if (!r.replayed) await tx.update(manaLots).set({ expiredTenths: sql`${manaLots.expiredTenths} + ${manaLots.remainingTenths}`, remainingTenths: 0 }).where(and(eq(manaLots.userId, o.userId), eq(manaLots.bucket, 'monthly')));
    return r.replayed ? 0 - (r.entries.find((e) => e.type === 'mana_monthly')?.delta ?? 0) : expired;
  });
}

export interface HistoryRow {
  at: Date;
  reason: string;
  /** the bucket the row touched most (only meaningful to the operator) */
  bucket: Bucket;
  /** + comes in, - goes out; a hold is never a row and a settle is what was CHARGED */
  delta: number;
  /** TOTAL after this event: spendable mana + mana set aside by running jobs (never the sum of touched buckets) */
  balanceAfter: number;
  purpose?: string;
  capped?: boolean;
  /** a settle / a failed job: mana that went back to the balance */
  returned?: number;
  /** operator view only */
  txId?: string;
  note?: string;
  buckets?: Partial<Record<Bucket, number>>;
}
export interface HistoryPage { items: HistoryRow[]; total: number; hasMore: boolean }

/**
 * The member's mana history, newest first, ONE row per business event. A hold is not a row (the balance already excludes held mana, and the screen shows it on its own line);
 * a settle is what was CHARGED (negative) with what went back in `returned`; a job that delivered nothing is a row with 0 and `returned`; an expiry is a negative row.
 * `balanceAfter` is the TOTAL the member had after the event (spendable + still held), computed from the whole ledger in true order (`ledger_txs.ord`).
 */
export async function manaHistory(q: Q, userId: string, limit = 50, o: { offset?: number; operator?: boolean } = {}): Promise<HistoryRow[]> {
  return (await manaHistoryPage(q, userId, { limit, offset: o.offset ?? 0, operator: o.operator })).items;
}
export async function manaHistoryPage(q: Q, userId: string, o: { limit: number; offset?: number; operator?: boolean }): Promise<HistoryPage> {
  const rows = await q
    .select({
      txId: ledgerTxs.id, at: ledgerTxs.createdAt, reason: ledgerTxs.reason, meta: ledgerTxs.meta, type: accounts.type, delta: ledgerEntries.delta,
    })
    .from(ledgerEntries)
    .innerJoin(accounts, eq(accounts.id, ledgerEntries.accountId))
    .innerJoin(ledgerTxs, eq(ledgerTxs.id, ledgerEntries.txId))
    .where(and(eq(accounts.userId, userId), inArray(accounts.type, [...ALL_BUCKET_TYPES])))
    .orderBy(asc(ledgerTxs.ord), asc(ledgerEntries.id));
  const byTx = new Map<string, { at: Date; reason: string; meta: Record<string, unknown>; sum: number; per: Partial<Record<Bucket, number>> }>();
  for (const r of rows) {
    const t = byTx.get(r.txId) ?? { at: r.at, reason: r.reason, meta: r.meta as Record<string, unknown>, sum: 0, per: {} };
    const b = bucketOfType(r.type);
    t.sum += r.delta;
    t.per[b] = (t.per[b] ?? 0) + r.delta;
    byTx.set(r.txId, t);
  }
  let owned = 0;
  const out: HistoryRow[] = [];
  for (const [txId, t] of byTx) {
    const meta = t.meta as { purpose?: string; charged?: number; capped?: boolean; note?: unknown };
    const main = (Object.entries(t.per).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]?.[0] ?? 'gift') as Bucket;
    const extra = o.operator ? { txId, buckets: t.per, ...(typeof meta.note === 'string' && meta.note ? { note: meta.note } : {}) } : {};
    if (t.reason === 'hold') continue; // owned mana does not change when it is only set aside
    if (t.reason === 'settle') {
      const charged = meta.charged ?? 0;
      owned -= charged;
      out.push({ at: t.at, reason: 'settle', bucket: main, delta: -charged, balanceAfter: owned, ...(meta.purpose ? { purpose: meta.purpose } : {}), ...(meta.capped ? { capped: true } : {}), returned: t.sum, ...extra });
      continue;
    }
    if (t.reason === 'hold_release') {
      out.push({ at: t.at, reason: 'hold_release', bucket: main, delta: 0, balanceAfter: owned, ...(meta.purpose ? { purpose: meta.purpose } : {}), returned: t.sum, ...extra });
      continue;
    }
    owned += t.sum;
    out.push({ at: t.at, reason: t.reason, bucket: main, delta: t.sum, balanceAfter: owned, ...extra });
  }
  out.reverse();
  const off = o.offset ?? 0;
  return { items: out.slice(off, off + o.limit), total: out.length, hasMore: off + o.limit < out.length };
}
