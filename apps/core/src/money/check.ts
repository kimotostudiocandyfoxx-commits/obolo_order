import { asc, eq, sql } from 'drizzle-orm';
import { events } from '../db/schema';
import { accounts, ledgerEntries, ledgerTxs, makingJobs, manaHolds, manaLots, storageBills } from '../db/schema-money';
import { uuidv7 } from '../ids';
import { entryHash, GENESIS, type Q } from './ledger';

/**
 * The nightly ledger check (CORE-DESIGN §5 "invariants", DECISIONS #17). A function only: nothing schedules it yet (a later cloud step does).
 * It reads everything and reports problems; it never fixes anything. Reading the whole ledger is right for the 300-person test; page it by
 * account when it grows.
 */
export type Problem =
  | { kind: 'seq_gap'; account: string; seq: number; expected: number }
  | { kind: 'link_broken'; account: string; seq: number }
  | { kind: 'hash_mismatch'; account: string; seq: number }
  | { kind: 'balance_mismatch'; account: string; seq: number }
  | { kind: 'account_mismatch'; account: string; field: 'balance' | 'seq' | 'last_hash' }
  | { kind: 'negative_balance'; account: string; balance: number }
  | { kind: 'tx_not_zero'; tx: string; unit: string; sum: number }
  | { kind: 'unit_not_zero'; unit: string; sum: number }
  | { kind: 'test_flag'; where: string }
  | { kind: 'bill_mismatch'; bill: string; paid: number; ledger: number }
  | { kind: 'making_mismatch'; job: string; expected: number; ledger: number }
  | { kind: 'hold_mismatch'; hold: string; expected: number; ledger: number }
  | { kind: 'hold_account_mismatch'; held: number; ledger: number }
  | { kind: 'lot_mismatch'; user: string; bucket: string; lots: number; ledger: number }
  | { kind: 'lot_bad'; lot: string; what: string };

export interface LedgerReport {
  ok: boolean;
  problems: Problem[];
  accounts: number;
  entries: number;
  txs: number;
}

export interface ChainEntry {
  seq: number;
  delta: number;
  balanceAfter: number;
  prevHash: string;
  hash: string;
  txKey: string;
  reason: string;
  unit: string;
  createdAt: Date;
}
/** one account's chain, entries in seq order (pure: the tests also feed it forged rows) */
export function verifyChain(accountId: string, rows: readonly ChainEntry[], acct: { balance: number; seq: number; lastHash: string }): Problem[] {
  const out: Problem[] = [];
  let prev = GENESIS;
  let balance = 0;
  rows.forEach((r, i) => {
    const expected = i + 1;
    if (r.seq !== expected) out.push({ kind: 'seq_gap', account: accountId, seq: r.seq, expected });
    if (r.prevHash !== prev) out.push({ kind: 'link_broken', account: accountId, seq: expected });
    if (entryHash({ accountId, seq: r.seq, txKey: r.txKey, reason: r.reason, unit: r.unit, delta: r.delta, balanceAfter: r.balanceAfter, createdAt: r.createdAt }, r.prevHash) !== r.hash) out.push({ kind: 'hash_mismatch', account: accountId, seq: expected });
    if (balance + r.delta !== r.balanceAfter) out.push({ kind: 'balance_mismatch', account: accountId, seq: expected });
    balance = r.balanceAfter;
    prev = r.hash;
  });
  if (acct.balance !== balance) out.push({ kind: 'account_mismatch', account: accountId, field: 'balance' });
  if (acct.seq !== rows.length) out.push({ kind: 'account_mismatch', account: accountId, field: 'seq' });
  if (acct.lastHash !== prev) out.push({ kind: 'account_mismatch', account: accountId, field: 'last_hash' });
  return out;
}

/** `expectTest`: the database's world (true in core-test, false in the real one); every money row must carry it */
export async function verifyLedger(q: Q, expectTest: boolean): Promise<LedgerReport> {
  const problems: Problem[] = [];
  const accts = await q.select().from(accounts);
  const txs = await q.select().from(ledgerTxs);
  const txById = new Map(txs.map((t) => [t.id, t]));
  const entries = await q.select().from(ledgerEntries).orderBy(asc(ledgerEntries.accountId), asc(ledgerEntries.seq));

  const byAccount = new Map<string, typeof entries>();
  for (const e of entries) {
    const l = byAccount.get(e.accountId) ?? [];
    l.push(e);
    byAccount.set(e.accountId, l);
  }
  const txSums = new Map<string, number>();
  const unitSums = new Map<string, number>();
  for (const e of entries) {
    const t = txById.get(e.txId);
    if (!t) {
      problems.push({ kind: 'test_flag', where: `entry ${e.id} has no transaction` });
      continue;
    }
    txSums.set(`${e.txId}|${e.unit}`, (txSums.get(`${e.txId}|${e.unit}`) ?? 0) + e.delta);
    unitSums.set(e.unit, (unitSums.get(e.unit) ?? 0) + e.delta);
    if (e.test !== expectTest || t.test !== expectTest) problems.push({ kind: 'test_flag', where: `entry ${e.id}` });
  }
  for (const a of accts) {
    if (a.test !== expectTest) problems.push({ kind: 'test_flag', where: `account ${a.id}` });
    if (!a.allowNegative && a.balance < 0) problems.push({ kind: 'negative_balance', account: a.id, balance: a.balance });
    const rows = (byAccount.get(a.id) ?? []).map((e) => ({
      seq: e.seq, delta: e.delta, balanceAfter: e.balanceAfter, prevHash: e.prevHash, hash: e.hash, unit: e.unit, createdAt: e.createdAt,
      txKey: txById.get(e.txId)?.idempotencyKey ?? '', reason: txById.get(e.txId)?.reason ?? '',
    }));
    problems.push(...verifyChain(a.id, rows, a));
  }
  for (const [k, sum] of txSums) if (sum !== 0) problems.push({ kind: 'tx_not_zero', tx: k.split('|')[0], unit: k.split('|')[1], sum });
  // all accounts of a unit together are zero: money only moves, it is never made or lost
  const balanceSums = new Map<string, number>();
  for (const a of accts) balanceSums.set(a.unit, (balanceSums.get(a.unit) ?? 0) + a.balance);
  for (const [unit, sum] of balanceSums) if (sum !== 0) problems.push({ kind: 'unit_not_zero', unit, sum });
  for (const t of txs) if (t.test !== expectTest) problems.push({ kind: 'test_flag', where: `tx ${t.id}` });

  // business tables agree with the ledger: what a storage bill says was paid, what a making says was charged
  const sinkRows = await q
    .select({ refType: ledgerTxs.refType, refId: ledgerTxs.refId, delta: ledgerEntries.delta })
    .from(ledgerEntries)
    .innerJoin(ledgerTxs, eq(ledgerTxs.id, ledgerEntries.txId))
    .innerJoin(accounts, eq(accounts.id, ledgerEntries.accountId))
    .where(sql`${accounts.type} = 'platform_mana_sink' and ${ledgerTxs.refType} in ('storage_bill', 'making_job', 'mana_hold')`);
  const into = new Map<string, number>();
  for (const r of sinkRows) into.set(`${r.refType}:${r.refId}`, (into.get(`${r.refType}:${r.refId}`) ?? 0) + r.delta);
  for (const b of await q.select().from(storageBills)) {
    const ledger = into.get(`storage_bill:${b.id}`) ?? 0;
    if (ledger !== b.paidTenths) problems.push({ kind: 'bill_mismatch', bill: b.id, paid: b.paidTenths, ledger });
  }
  for (const j of await q.select().from(makingJobs)) {
    const expected = j.state === 'refunded' ? 0 : j.priceTenths;
    const ledger = into.get(`making_job:${j.id}`) ?? 0;
    if (ledger !== expected) problems.push({ kind: 'making_mismatch', job: j.id, expected, ledger });
  }
  // holds: a settled hold put exactly its charge into the sink; what the open holds reserve is exactly what the platform hold account holds
  const holds = await q.select().from(manaHolds);
  for (const h of holds) {
    const expected = h.state === 'settled' ? (h.chargedTenths ?? 0) : 0;
    const ledger = into.get(`mana_hold:${h.id}`) ?? 0;
    if (ledger !== expected) problems.push({ kind: 'hold_mismatch', hold: h.id, expected, ledger });
  }
  const open = holds.filter((h) => h.state === 'held').reduce((a, h) => a + h.maxTenths, 0);
  const holdAcct = accts.find((a) => a.type === 'platform_mana_hold');
  if ((holdAcct?.balance ?? 0) !== open) problems.push({ kind: 'hold_account_mismatch', held: open, ledger: holdAcct?.balance ?? 0 });
  // lots: per user and bucket the lots add up to the account (expired-but-unswept mana is still in both); every lot is internally consistent; nothing is spendable past its date
  const lots = await q.select().from(manaLots);
  const lotSum = new Map<string, number>();
  for (const l of lots) {
    lotSum.set(`${l.userId}|${l.bucket}`, (lotSum.get(`${l.userId}|${l.bucket}`) ?? 0) + l.remainingTenths);
    if (l.remainingTenths < 0 || l.remainingTenths + l.expiredTenths > l.amountTenths) problems.push({ kind: 'lot_bad', lot: l.id, what: 'parts' });
    if (l.expiresAt <= l.issuedAt) problems.push({ kind: 'lot_bad', lot: l.id, what: 'dates' });
    if (l.test !== expectTest) problems.push({ kind: 'test_flag', where: `lot ${l.id}` });
  }
  const typeOf: Record<string, string> = { mana_monthly: 'monthly', mana_gem: 'gem', mana_gift: 'gift', mana_operator: 'operator' };
  for (const a of accts) {
    if (!a.userId || !typeOf[a.type]) continue;
    const have = lotSum.get(`${a.userId}|${typeOf[a.type]}`) ?? 0;
    lotSum.delete(`${a.userId}|${typeOf[a.type]}`);
    if (have !== a.balance) problems.push({ kind: 'lot_mismatch', user: a.userId, bucket: typeOf[a.type], lots: have, ledger: a.balance });
  }
  for (const [k, v] of lotSum) if (v !== 0) problems.push({ kind: 'lot_mismatch', user: k.split('|')[0], bucket: k.split('|')[1], lots: v, ledger: 0 });
  return { ok: problems.length === 0, problems, accounts: accts.length, entries: entries.length, txs: txs.length };
}

/**
 * The nightly job body: runs the check and writes one event (`ledger.check` ok, `ledger.check_failed` with the first problems). The alert
 * "failed money check" (ops/ALERTS.md) is one filter on the failed type.
 */
export async function runNightlyLedgerCheck(q: Q, o: { test: boolean; now: Date; /** where a failure is also logged (pino-style `error(obj, msg)`); the alert filter reads message "ledger.check_failed" */ log?: { error: (obj: object, msg: string) => void } }): Promise<LedgerReport> {
  const report = await verifyLedger(q, o.test);
  if (!report.ok) o.log?.error({ problems: report.problems.slice(0, 20), count: report.problems.length }, 'ledger.check_failed');
  await q.insert(events).values({
    id: uuidv7(o.now.getTime()), actorId: null, type: report.ok ? 'ledger.check' : 'ledger.check_failed', ref: null, test: o.test, at: o.now,
    data: { ok: report.ok, accounts: report.accounts, entries: report.entries, txs: report.txs, problems: report.problems.slice(0, 20) },
  });
  return report;
}
