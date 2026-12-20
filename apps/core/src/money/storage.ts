import { and, asc, desc, eq, lt, notExists, sql } from 'drizzle-orm';
import { headAssets, media } from '../db/schema';
import { storageBills, storageDays } from '../db/schema-money';
import { CoreError } from '../errors';
import { uuidv7 } from '../ids';
import { addDays, byteDaysOf, jstDay, storageFeeTenths } from './formulas';
import type { MoneyConfig } from './context';
import { moneyCtx } from './context';
import type { Q } from './ledger';
import { spendMana } from './mana';

/** billable bytes of one user now: every ready media row he owns, except head files (head, chibi and plaza-generated files are not counted, DECISIONS #6) */
const notHead = notExists(sql`(select 1 from ${headAssets} where ${headAssets.mediaId} = ${media.id})`);

export async function billableBytes(q: Q, userId: string): Promise<number> {
  const [r] = await q.select({ n: sql<string>`coalesce(sum(${media.bytes}), 0)::text` }).from(media).where(and(eq(media.ownerId, userId), eq(media.state, 'ready'), notHead));
  return Number(r?.n ?? 0);
}

/**
 * The daily snapshot (called once a night by a scheduler that does not exist yet; this is the function only). Writes one row per user who has
 * billable bytes, plus a 0 row for a user whose last snapshot was above 0 and who now has nothing (so deleting works lowers the fee from that
 * day). Safe to run twice for the same day. Returns the number of rows written.
 */
export async function snapshotStorageDay(q: Q, m: Pick<MoneyConfig, 'test'>, day: string): Promise<number> {
  return q.transaction(async (tx) => {
    const sums = await tx
      .select({ userId: media.ownerId, n: sql<string>`sum(${media.bytes})::text` })
      .from(media)
      .where(and(eq(media.state, 'ready'), notHead))
      .groupBy(media.ownerId);
    const rows = new Map<string, number>(sums.map((s) => [s.userId, Number(s.n)]));
    // users whose latest earlier snapshot is above 0 but who have nothing now
    const last = (await tx.execute(sql`
      SELECT DISTINCT ON (user_id) user_id, bytes::text AS bytes FROM storage_days WHERE day < ${day}::date ORDER BY user_id, day DESC`)) as unknown as { rows: { user_id: string; bytes: string }[] };
    for (const r of last.rows) if (Number(r.bytes) > 0 && !rows.has(r.user_id)) rows.set(r.user_id, 0);
    for (const [userId, bytes] of rows) {
      await tx
        .insert(storageDays)
        .values({ userId, day, bytes, test: m.test })
        .onConflictDoUpdate({ target: [storageDays.userId, storageDays.day], set: { bytes } });
    }
    return rows.size;
  });
}

async function snapshotsOf(q: Q, userId: string, start: string, end: string): Promise<{ map: Map<string, number>; carryIn: number }> {
  const rows = await q.select().from(storageDays).where(and(eq(storageDays.userId, userId), sql`${storageDays.day} >= ${start}::date`, lt(storageDays.day, end)));
  const [prev] = await q.select().from(storageDays).where(and(eq(storageDays.userId, userId), lt(storageDays.day, start))).orderBy(desc(storageDays.day)).limit(1);
  return { map: new Map(rows.map((r) => [r.day, r.bytes])), carryIn: prev?.bytes ?? 0 };
}

export interface BillResult {
  billId: string | null;
  feeTenths: number;
  paidTenths: number;
  avgBytes: number;
  days: number;
}

/**
 * Closes one period [start, end) (JST days) for a user: the average of the daily snapshots x the unit price, rounded up once, becomes a bill, and
 * the bill is paid from the user's mana (monthly first, then gem) as far as it goes. What cannot be paid stays on the bill as a debt with the
 * grace start recorded. Nothing is ever deleted here. One bill per (user, period start): running it again returns the first.
 */
export async function closeStoragePeriod(q: Q, m: MoneyConfig, o: { userId: string; start: string; end: string; now: Date }): Promise<BillResult> {
  return q.transaction(async (tx) => {
    const [dup] = await tx.select().from(storageBills).where(and(eq(storageBills.userId, o.userId), sql`${storageBills.periodStart} = ${o.start}::date`)).limit(1);
    if (dup) return { billId: dup.id, feeTenths: dup.feeTenths, paidTenths: dup.paidTenths, avgBytes: dup.avgBytes, days: dup.days };
    if (o.end <= o.start) return { billId: null, feeTenths: 0, paidTenths: 0, avgBytes: 0, days: 0 };
    const { map, carryIn } = await snapshotsOf(tx, o.userId, o.start, o.end);
    const { byteDays, days } = byteDaysOf(map, o.start, o.end, carryIn);
    const fee = storageFeeTenths(byteDays, days, m.storage);
    if (fee === 0) return { billId: null, feeTenths: 0, paidTenths: 0, avgBytes: 0, days };
    const id = uuidv7(o.now.getTime());
    const avg = Math.round(byteDays / days);
    await tx.insert(storageBills).values({ id, userId: o.userId, periodStart: o.start, periodEnd: o.end, days, avgBytes: avg, feeTenths: fee, paidTenths: 0, test: m.test, createdAt: o.now });
    const paid = await payBill(tx, m, o.userId, id, fee, 0, o.now);
    return { billId: id, feeTenths: fee, paidTenths: paid, avgBytes: avg, days };
  });
}

async function payBill(q: Q, m: MoneyConfig, userId: string, billId: string, fee: number, alreadyPaid: number, now: Date): Promise<number> {
  const owed = fee - alreadyPaid;
  if (owed <= 0) return alreadyPaid;
  const r = await spendMana(q, moneyCtx(m, now), { userId, tenths: owed, purpose: 'storage', reason: 'storage', key: `storage:${billId}:${alreadyPaid}`, refType: 'storage_bill', refId: billId, upTo: true });
  const paid = alreadyPaid + r.paid;
  await q
    .update(storageBills)
    .set({ paidTenths: paid, ...(paid < fee ? { graceStartedAt: sql`coalesce(${storageBills.graceStartedAt}, ${now.toISOString()}::timestamptz)` } : {}) })
    .where(eq(storageBills.id, billId));
  return paid;
}

/** pays open bills (oldest first) from whatever mana is available now; returns the debt left */
export async function settleStorageDebt(q: Q, m: MoneyConfig, userId: string, now: Date): Promise<number> {
  return q.transaction(async (tx) => {
    const open = await tx.select().from(storageBills).where(and(eq(storageBills.userId, userId), sql`${storageBills.paidTenths} < ${storageBills.feeTenths}`)).orderBy(asc(storageBills.periodStart));
    let debt = 0;
    for (const b of open) {
      const paid = await payBill(tx, m, userId, b.id, b.feeTenths, b.paidTenths, now);
      debt += b.feeTenths - paid;
    }
    return debt;
  });
}

export interface StorageStanding {
  debtTenths: number;
  state: 'ok' | 'grace' | 'grace_over';
  graceEndsAt: Date | null;
}
export async function storageStanding(q: Q, m: Pick<MoneyConfig, 'graceDays'>, userId: string, now: Date): Promise<StorageStanding> {
  const open = await q.select().from(storageBills).where(and(eq(storageBills.userId, userId), sql`${storageBills.paidTenths} < ${storageBills.feeTenths}`));
  if (open.length === 0) return { debtTenths: 0, state: 'ok', graceEndsAt: null };
  const debt = open.reduce((s, b) => s + b.feeTenths - b.paidTenths, 0);
  const started = Math.min(...open.map((b) => (b.graceStartedAt ?? b.createdAt).getTime()));
  const ends = new Date(started + m.graceDays * 86_400_000);
  return { debtTenths: debt, state: now < ends ? 'grace' : 'grace_over', graceEndsAt: ends };
}

/** while a storage bill is unpaid the user cannot make new works or upload; posted works stay (DECISIONS #7) */
export async function assertMayMake(q: Q, m: Pick<MoneyConfig, 'graceDays'>, userId: string, now: Date): Promise<void> {
  const s = await storageStanding(q, m, userId, now);
  if (s.debtTenths > 0) throw new CoreError('MANA_SHORT', 'The storage fee is unpaid: new works are paused until it is paid');
}

/** the month's fee so far if today's use lasted to the end of the period (display only) */
export async function estimateMonthTenths(q: Q, m: MoneyConfig, o: { userId: string; periodStart: string; periodEnd: string; now: Date; liveBytes: number }): Promise<number> {
  const today = jstDay(o.now);
  const { map, carryIn } = await snapshotsOf(q, o.userId, o.periodStart, o.periodEnd);
  map.set(today, o.liveBytes);
  let carry = carryIn;
  let sum = 0;
  let n = 0;
  for (let d = o.periodStart; d < o.periodEnd; d = addDays(d, 1)) {
    if (d > today) carry = o.liveBytes;
    else if (map.has(d)) carry = map.get(d)!;
    sum += carry;
    n++;
  }
  return storageFeeTenths(sum, n, m.storage);
}
