import { createHash } from 'node:crypto';
import { asc, eq, inArray, isNull, and } from 'drizzle-orm';
import type { Db } from '../db/db';
import { accounts, ledgerEntries, ledgerTxs } from '../db/schema-money';
import { CoreError } from '../errors';
import { uuidv7 } from '../ids';

/** a database or a transaction of it: both can start a (nested) transaction, so every function here composes into a bigger one */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type Q = Db | Tx;

export type AccountType = 'mana_monthly' | 'mana_gem' | 'mana_gift' | 'mana_operator' | 'earnings' | 'platform_mana_issuer' | 'platform_mana_sink' | 'platform_mana_hold' | 'platform_yen_clearing' | 'platform_yen_fee';
export type Unit = 'mana_tenths' | 'yen_hundredths';
export type Reason =
  | 'monthly_grant' | 'gem_purchase' | 'test_grant' | 'making' | 'making_refund' | 'storage' | 'expiry_reset'
  | 'work_purchase' | 'work_sale' | 'work_fee' | 'refund' | 'seller_leaves' | 'payout'
  | 'invite_gift' | 'operator_grant' | 'hold' | 'hold_release' | 'settle' | 'order_refund' | 'expire';

export const UNIT_OF: Readonly<Record<AccountType, Unit>> = {
  mana_monthly: 'mana_tenths',
  mana_gem: 'mana_tenths',
  mana_gift: 'mana_tenths',
  mana_operator: 'mana_tenths',
  platform_mana_hold: 'mana_tenths',
  earnings: 'yen_hundredths',
  platform_mana_issuer: 'mana_tenths',
  platform_mana_sink: 'mana_tenths',
  platform_yen_clearing: 'yen_hundredths',
  platform_yen_fee: 'yen_hundredths',
};
/** the platform's other side of money coming in (issuer, clearing) may go negative; a user's account and the sinks never do */
const ALLOW_NEGATIVE: ReadonlySet<AccountType> = new Set(['platform_mana_issuer', 'platform_yen_clearing']);
export const isPlatformType = (t: AccountType): boolean => t.startsWith('platform_');

/** the first row of every account chain links to this */
export const GENESIS = '0'.repeat(64);

/** user id for a user's account, null for the platform's */
export interface AccountRef {
  userId: string | null;
  type: AccountType;
}
export const userAcct = (userId: string, type: 'mana_monthly' | 'mana_gem' | 'mana_gift' | 'mana_operator' | 'earnings'): AccountRef => ({ userId, type });
export const platformAcct = (type: Extract<AccountType, `platform_${string}`>): AccountRef => ({ userId: null, type });
const refKey = (r: AccountRef) => `${r.userId ?? '-'}:${r.type}`;

export interface EntryPlan {
  account: AccountRef;
  delta: number;
}
export interface PostSpec {
  /** idempotency key of the whole transaction: the same key never posts twice */
  key: string;
  /** what the caller intended (amounts, who): a replay with a different intent is an error, not a silent success */
  fingerprint: string;
  reason: Reason;
  /** the user this is about (null: platform only) */
  userId: string | null;
  refType?: string;
  refId?: string;
  meta?: Record<string, unknown>;
  /** money made in the core-test database is test money; the real database has none (DECISIONS #16) */
  test: boolean;
  now: Date;
  /** every account the transaction may touch (created if missing, locked in id order) */
  accounts: AccountRef[];
  /** decides the entries once the accounts are locked, from their balances. Entries must sum to zero per unit. */
  plan: (balanceOf: (a: AccountRef) => number) => EntryPlan[];
}
export interface PostedEntry {
  accountId: string;
  userId: string | null;
  type: AccountType;
  unit: Unit;
  delta: number;
  balanceAfter: number;
}
export interface PostResult {
  txId: string;
  replayed: boolean;
  entries: PostedEntry[];
}

/** SHA-256 over one entry's content and the previous entry's hash of the same account: any later change shows in the nightly check */
export function entryHash(e: { accountId: string; seq: number; txKey: string; reason: string; unit: string; delta: number; balanceAfter: number; createdAt: Date }, prevHash: string): string {
  const body = ['ledger/v1', e.accountId, String(e.seq), e.txKey, e.reason, e.unit, String(e.delta), String(e.balanceAfter), e.createdAt.toISOString(), prevHash].join('\n');
  return createHash('sha256').update(body, 'utf8').digest('hex');
}

type AccountRow = typeof accounts.$inferSelect;

async function ensureAccount(q: Q, ref: AccountRef, test: boolean, now: Date): Promise<AccountRow> {
  const where = and(ref.userId ? eq(accounts.userId, ref.userId) : isNull(accounts.userId), eq(accounts.type, ref.type));
  const [found] = await q.select().from(accounts).where(where).limit(1);
  if (found) return found;
  await q
    .insert(accounts)
    .values({ id: uuidv7(now.getTime()), userId: ref.userId, type: ref.type, unit: UNIT_OF[ref.type], allowNegative: ALLOW_NEGATIVE.has(ref.type), lastHash: GENESIS, test, createdAt: now, updatedAt: now })
    .onConflictDoNothing();
  const [made] = await q.select().from(accounts).where(where).limit(1);
  if (!made) throw new Error('account could not be created');
  return made;
}

/**
 * THE one place money moves. In one transaction: make sure the accounts exist, lock them in id order (so two requests never wait for each
 * other in a circle), look the key up (a replay returns the first result, a different intent under the same key is an error), let the caller
 * decide the entries from the locked balances, check they sum to zero per unit and that no balance goes below zero, then append the entries
 * (each with its account's next seq and hash chain link) and update the balances.
 */
export async function postTx(q: Q, spec: PostSpec): Promise<PostResult> {
  return q.transaction(async (tx) => {
    const refs = new Map<string, AccountRef>();
    for (const r of spec.accounts) refs.set(refKey(r), r);
    const rows = new Map<string, AccountRow>();
    for (const [k, r] of refs) rows.set(k, await ensureAccount(tx, r, spec.test, spec.now));
    const locked = await tx.select().from(accounts).where(inArray(accounts.id, [...rows.values()].map((r) => r.id))).orderBy(asc(accounts.id)).for('update');
    const byId = new Map(locked.map((r) => [r.id, r]));

    const [existing] = await tx.select().from(ledgerTxs).where(eq(ledgerTxs.idempotencyKey, spec.key)).limit(1);
    if (existing) {
      if (existing.fingerprint !== spec.fingerprint || existing.reason !== spec.reason) throw new CoreError('IDEMPOTENCY_CONFLICT', 'This idempotency key was used for a different request');
      return { txId: existing.id, replayed: true, entries: await loadEntries(tx, existing.id) };
    }

    const accountOf = (a: AccountRef): AccountRow => {
      const row = rows.get(refKey(a));
      const live = row && byId.get(row.id);
      if (!live) throw new Error(`ledger: account ${refKey(a)} was not declared`);
      return live;
    };
    const planned = spec.plan((a) => accountOf(a).balance);
    // one entry per account (merge), no zero entries, one unit per account, sum zero per unit
    const merged = new Map<string, { acct: AccountRow; delta: number }>();
    for (const e of planned) {
      if (!Number.isSafeInteger(e.delta)) throw new Error('ledger: amounts are integers');
      const acct = accountOf(e.account);
      const m = merged.get(acct.id) ?? { acct, delta: 0 };
      m.delta += e.delta;
      merged.set(acct.id, m);
    }
    const entries = [...merged.values()].filter((m) => m.delta !== 0).sort((a, b) => (a.acct.id < b.acct.id ? -1 : 1));
    const sums = new Map<string, number>();
    for (const m of entries) sums.set(m.acct.unit, (sums.get(m.acct.unit) ?? 0) + m.delta);
    for (const [unit, sum] of sums) if (sum !== 0) throw new Error(`ledger: ${spec.reason} does not sum to zero in ${unit} (${sum})`);
    if (entries.length === 0) throw new Error('ledger: nothing to post');
    for (const m of entries) {
      if (!m.acct.allowNegative && m.acct.balance + m.delta < 0) {
        throw m.acct.unit === 'mana_tenths' ? new CoreError('MANA_SHORT', 'Not enough mana') : new CoreError('NOT_ENOUGH_BALANCE', 'Not enough balance');
      }
    }

    const txId = uuidv7(spec.now.getTime());
    await tx.insert(ledgerTxs).values({
      id: txId, idempotencyKey: spec.key, fingerprint: spec.fingerprint, reason: spec.reason, userId: spec.userId,
      refType: spec.refType ?? null, refId: spec.refId ?? null, meta: spec.meta ?? {}, test: spec.test, createdAt: spec.now,
    });
    const out: PostedEntry[] = [];
    for (const m of entries) {
      const seq = m.acct.seq + 1;
      const balanceAfter = m.acct.balance + m.delta;
      const hash = entryHash({ accountId: m.acct.id, seq, txKey: spec.key, reason: spec.reason, unit: m.acct.unit, delta: m.delta, balanceAfter, createdAt: spec.now }, m.acct.lastHash);
      await tx.insert(ledgerEntries).values({
        id: uuidv7(spec.now.getTime()), txId, accountId: m.acct.id, unit: m.acct.unit, delta: m.delta, balanceAfter, seq, prevHash: m.acct.lastHash, hash, test: spec.test, createdAt: spec.now,
      });
      await tx.update(accounts).set({ balance: balanceAfter, seq, lastHash: hash, updatedAt: spec.now }).where(eq(accounts.id, m.acct.id));
      out.push({ accountId: m.acct.id, userId: m.acct.userId, type: m.acct.type as AccountType, unit: m.acct.unit as Unit, delta: m.delta, balanceAfter });
    }
    return { txId, replayed: false, entries: out };
  });
}

async function loadEntries(q: Q, txId: string): Promise<PostedEntry[]> {
  const rows = await q
    .select({ accountId: ledgerEntries.accountId, userId: accounts.userId, type: accounts.type, unit: ledgerEntries.unit, delta: ledgerEntries.delta, balanceAfter: ledgerEntries.balanceAfter })
    .from(ledgerEntries)
    .innerJoin(accounts, eq(accounts.id, ledgerEntries.accountId))
    .where(eq(ledgerEntries.txId, txId))
    .orderBy(asc(ledgerEntries.accountId));
  return rows.map((r) => ({ ...r, type: r.type as AccountType, unit: r.unit as Unit }));
}

/** the current balance of one account (0 when it does not exist yet) */
export async function balanceOfAccount(q: Q, ref: AccountRef): Promise<number> {
  const where = and(ref.userId ? eq(accounts.userId, ref.userId) : isNull(accounts.userId), eq(accounts.type, ref.type));
  const [r] = await q.select({ b: accounts.balance }).from(accounts).where(where).limit(1);
  return r?.b ?? 0;
}

/** serialises everything one user does with mana, storage bills and renewals (a row lock on the user's monthly account, created if missing) */
export async function lockUserMoney(q: Q, userId: string, test: boolean, now: Date): Promise<void> {
  await ensureAccount(q, userAcct(userId, 'mana_monthly'), test, now);
  await ensureAccount(q, userAcct(userId, 'mana_gem'), test, now);
  await ensureAccount(q, userAcct(userId, 'mana_gift'), test, now);
  await ensureAccount(q, userAcct(userId, 'mana_operator'), test, now);
  const [row] = await q.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.userId, userId), eq(accounts.type, 'mana_monthly'))).limit(1);
  if (row) await q.select().from(accounts).where(eq(accounts.id, row.id)).for('update');
}
