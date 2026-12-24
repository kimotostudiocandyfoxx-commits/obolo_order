import { and, asc, eq, gt, sql } from 'drizzle-orm';
import type { Bucket } from '@obolo/core-types';
import { manaLots } from '../db/schema-money';
import { uuidv7 } from '../ids';
import type { Q } from './ledger';

/**
 * LOTS (stage 6A-2, owner design 2026-12-24; the exemption conditions are TO BE CONFIRMED BY THE LAWYER, so the rule is conservative and configurable).
 *
 * Every credit of mana (invite gift, purchase, operator grant, refund that has no lot to go back to) is a LOT: `issued_at` and `expires_at`. The ledger accounts
 * (the buckets) stay the money truth; the lots split each bucket by expiry:  accounts.balance = sum(lot.remaining)  per user and bucket (verified by the ledger check).
 * Spend order = earliest expiry first across ALL lots; on a tie free mana (operator, gift) before paid (gem), then the old bucket order, then the credit time.
 * An expired lot is never spendable, even before the sweep has run (every spending query below filters on expires_at).
 */
export const WARN_DAYS = [14, 7, 3, 1] as const;
export type LotRow = typeof manaLots.$inferSelect;

const JST_MS = 9 * 3_600_000;
const DAY_MS = 86_400_000;

/**
 * THE EXPIRY RULE. `months` is EXPIRY_MONTHS (1..6, default 6). Take the Japan calendar day of issuance D.
 *   A = the same calendar day `months` later (a day that does not exist, e.g. Aug 31 + 6 months, becomes the last day of that month);
 *   B = D + floor(months x 30.4) days  (6 months = 182 days);
 *   the lot ends at 00:00 JST of min(A, B), minus one second, i.e. at 23:59:59 JST of the day before.
 * Because issuance happens on day D at 00:00 JST or later, this is never later than six calendar months after issuance (usually a day or more earlier).
 */
export function expiryOf(issuedAt: Date, months: number): Date {
  const j = new Date(issuedAt.getTime() + JST_MS);
  const y = j.getUTCFullYear();
  const m = j.getUTCMonth();
  const d = j.getUTCDate();
  const total = m + months;
  const y2 = y + Math.floor(total / 12);
  const m2 = ((total % 12) + 12) % 12;
  const last = new Date(Date.UTC(y2, m2 + 1, 0)).getUTCDate();
  const a = Date.UTC(y2, m2, Math.min(d, last));
  const b = Date.UTC(y, m, d) + Math.floor(months * 30.4) * DAY_MS;
  return new Date(Math.min(a, b) - JST_MS - 1000);
}

/** days from today (Japan calendar) to the day the lot's mana is gone: 0 = it goes at the end of today */
export function daysLeft(expiresAt: Date, now: Date): number {
  const day = (t: Date) => Math.floor((t.getTime() + JST_MS) / DAY_MS);
  return day(expiresAt) - day(now);
}
/** the warning step a lot is in (14, 7, 3 or 1 days before), null while it is further away */
export function warnLevel(days: number): number | null {
  if (days < 0) return null;
  for (const w of [...WARN_DAYS].reverse()) if (days <= w) return w;
  return null;
}

export const kindOf = (b: Bucket): 'free' | 'paid' => (b === 'gem' ? 'paid' : 'free');
const RANK: Record<Bucket, number> = { operator: 0, monthly: 1, gift: 2, gem: 3 };
const spendCmp = (a: LotRow, b: LotRow): number =>
  a.expiresAt.getTime() - b.expiresAt.getTime() || (a.kind === b.kind ? 0 : a.kind === 'free' ? -1 : 1) || RANK[a.bucket as Bucket] - RANK[b.bucket as Bucket] || a.issuedAt.getTime() - b.issuedAt.getTime() || (a.id < b.id ? -1 : 1);

export async function createLot(q: Q, o: { userId: string; bucket: Bucket; source: string; tenths: number; issuedAt: Date; months: number; test: boolean; txId?: string; refType?: string; refId?: string; note?: string }): Promise<LotRow> {
  const [lot] = await q
    .insert(manaLots)
    .values({
      id: uuidv7(o.issuedAt.getTime()), userId: o.userId, bucket: o.bucket, kind: kindOf(o.bucket), source: o.source, issuedAt: o.issuedAt, expiresAt: expiryOf(o.issuedAt, o.months),
      amountTenths: o.tenths, remainingTenths: o.tenths, txId: o.txId ?? null, refType: o.refType ?? null, refId: o.refId ?? null, note: o.note ?? null, test: o.test, createdAt: o.issuedAt,
    })
    .returning();
  return lot;
}

/** the lots that can be spent now: not expired, something left, in spend order */
export async function spendableLots(q: Q, userId: string, now: Date, o: { excludeBuckets?: Bucket[] } = {}): Promise<LotRow[]> {
  const rows = await q.select().from(manaLots).where(and(eq(manaLots.userId, userId), gt(manaLots.remainingTenths, 0), gt(manaLots.expiresAt, now))).orderBy(asc(manaLots.expiresAt));
  return rows.filter((l) => !o.excludeBuckets?.includes(l.bucket as Bucket)).sort(spendCmp);
}
export const spendableTotal = (lots: readonly LotRow[]): number => lots.reduce((a, l) => a + l.remainingTenths, 0);
export async function spendableOf(q: Q, userId: string, now: Date): Promise<number> {
  const [r] = await q.select({ n: sql<number>`coalesce(sum(${manaLots.remainingTenths}), 0)::int` }).from(manaLots).where(and(eq(manaLots.userId, userId), gt(manaLots.expiresAt, now)));
  return r?.n ?? 0;
}

export interface LotTake { id: string; bucket: Bucket; t: number }
export interface LotSplit { perLot: LotTake[]; perBucket: Record<Bucket, number>; short: number }
const zero = (): Record<Bucket, number> => ({ operator: 0, monthly: 0, gift: 0, gem: 0 });
/** how `tenths` is taken from the lots (already in spend order); `short` is what they could not cover */
export function splitFromLots(lots: readonly LotRow[], tenths: number): LotSplit {
  const perLot: LotTake[] = [];
  const perBucket = zero();
  let left = tenths;
  for (const l of lots) {
    if (left <= 0) break;
    const t = Math.min(l.remainingTenths, left);
    if (t <= 0) continue;
    perLot.push({ id: l.id, bucket: l.bucket as Bucket, t });
    perBucket[l.bucket as Bucket] += t;
    left -= t;
  }
  return { perLot, perBucket, short: left };
}

export async function takeFromLots(q: Q, take: readonly LotTake[]): Promise<void> {
  for (const x of take) await q.update(manaLots).set({ remainingTenths: sql`${manaLots.remainingTenths} - ${x.t}` }).where(eq(manaLots.id, x.id));
}
/** gives mana back to the lots it came from (original expiry kept; a lot that has expired meanwhile is swept at the next sweep) */
export async function returnToLots(q: Q, back: readonly { id: string; t: number }[]): Promise<void> {
  for (const x of back) if (x.t > 0) await q.update(manaLots).set({ remainingTenths: sql`${manaLots.remainingTenths} + ${x.t}` }).where(eq(manaLots.id, x.id));
}

/** the lots follow a clawback (a refunded order): the order's own lot first, then the bucket's other lots, latest expiry first */
export async function clawBackLots(q: Q, userId: string, bucket: Bucket, tenths: number, orderId: string): Promise<void> {
  const rows = await q.select().from(manaLots).where(and(eq(manaLots.userId, userId), eq(manaLots.bucket, bucket), gt(manaLots.remainingTenths, 0)));
  rows.sort((a, b) => (a.refId === orderId ? -1 : 0) - (b.refId === orderId ? -1 : 0) || b.expiresAt.getTime() - a.expiresAt.getTime());
  let left = tenths;
  for (const l of rows) {
    if (left <= 0) break;
    const t = Math.min(l.remainingTenths, left);
    await q.update(manaLots).set({ remainingTenths: l.remainingTenths - t }).where(eq(manaLots.id, l.id));
    left -= t;
  }
}
