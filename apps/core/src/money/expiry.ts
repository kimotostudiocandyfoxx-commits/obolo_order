import { and, asc, eq, gt, lte, sql } from 'drizzle-orm';
import type { Bucket } from '@obolo/core-types';
import { manaLots } from '../db/schema-money';
import { daysLeft, warnLevel, WARN_DAYS, type LotRow } from './lots';
import { lockUserMoney, platformAcct, postTx, type Q } from './ledger';
import { bucketAcct, monthsOf, type MoneyCtx } from './mana';

/**
 * The expiry sweep (stage 6A-2). Idempotent: a lot is swept once per amount (key `expire:<lot>:<expired so far>`), and an expired lot can never be spent before it ran
 * (spending ignores lots with expires_at <= now). One `expire` ledger row per lot: bucket -> sink. It runs lazily when a member's balance / price / history is read,
 * and as an operator action (admin API `POST /v1/admin/mana/sweep`, job `dist/money/sweepCli.js`). Nothing schedules it yet: the owner can add a Cloud Scheduler entry later.
 */
export async function sweepLot(q: Q, c: MoneyCtx, lotId: string): Promise<number> {
  return q.transaction(async (tx) => {
    const [pre] = await tx.select({ userId: manaLots.userId }).from(manaLots).where(eq(manaLots.id, lotId)).limit(1);
    if (!pre) return 0;
    await lockUserMoney(tx, pre.userId, c.test, c.now);
    const [lot] = await tx.select().from(manaLots).where(eq(manaLots.id, lotId)).for('update').limit(1);
    if (!lot || lot.remainingTenths <= 0 || lot.expiresAt > c.now) return 0;
    const amt = lot.remainingTenths;
    const acct = bucketAcct(lot.userId, lot.bucket as Bucket);
    await postTx(tx, {
      key: `expire:${lot.id}:${lot.expiredTenths}`,
      fingerprint: `expire:${lot.id}:${amt}`,
      reason: 'expire',
      userId: lot.userId,
      refType: 'mana_lot',
      refId: lot.id,
      meta: { lotId: lot.id, bucket: lot.bucket, source: lot.source, tenths: amt, expiresAt: lot.expiresAt.toISOString() },
      test: c.test,
      now: c.now,
      accounts: [acct, platformAcct('platform_mana_sink')],
      plan: () => [{ account: acct, delta: -amt }, { account: platformAcct('platform_mana_sink'), delta: amt }],
    });
    await tx.update(manaLots).set({ remainingTenths: 0, expiredTenths: lot.expiredTenths + amt }).where(eq(manaLots.id, lot.id));
    return amt;
  });
}

/** sweeps one member's expired lots (lazy, on reads); returns the tenths that expired */
export async function sweepUser(q: Q, c: MoneyCtx, userId: string): Promise<number> {
  const due = await q.select({ id: manaLots.id }).from(manaLots).where(and(eq(manaLots.userId, userId), gt(manaLots.remainingTenths, 0), lte(manaLots.expiresAt, c.now))).orderBy(asc(manaLots.expiresAt));
  let n = 0;
  for (const l of due) n += await sweepLot(q, c, l.id);
  return n;
}

/** the operator's sweep over everybody (at most `limit` lots per call); returns how many lots and tenths expired */
export async function sweepAll(q: Q, c: MoneyCtx, limit = 500): Promise<{ lots: number; tenths: number; more: boolean }> {
  const due = await q.select({ id: manaLots.id }).from(manaLots).where(and(gt(manaLots.remainingTenths, 0), lte(manaLots.expiresAt, c.now))).orderBy(asc(manaLots.expiresAt)).limit(limit + 1);
  let lots = 0;
  let tenths = 0;
  for (const l of due.slice(0, limit)) {
    const t = await sweepLot(q, c, l.id);
    if (t > 0) { lots++; tenths += t; }
  }
  return { lots, tenths, more: due.length > limit };
}

export interface ExpiryItem { at: number; tenths: number; days: number; warn: number | null }
export interface ExpiryInfo { months: number; warnDays: number[]; now: number; /** the next few dates (each = all lots that end on that Japan day) */ soon: ExpiryItem[]; /** how many dates there are in all */ dates: number; /** mana that ends within the biggest warning window */ warnTenths: number; warn: number | null }

const JST = 9 * 3_600_000;
const dayKey = (d: Date): number => Math.floor((d.getTime() + JST) / 86_400_000);
/** the member's lots that will expire, grouped by the Japan day they end on, soonest first */
export function expiryGroups(lots: readonly LotRow[], now: Date): ExpiryItem[] {
  const by = new Map<number, ExpiryItem>();
  for (const l of lots) {
    if (l.remainingTenths <= 0 || l.expiresAt <= now) continue;
    const k = dayKey(l.expiresAt);
    const days = daysLeft(l.expiresAt, now);
    const g = by.get(k);
    if (g) g.tenths += l.remainingTenths;
    else by.set(k, { at: l.expiresAt.getTime(), tenths: l.remainingTenths, days, warn: warnLevel(days) });
  }
  return [...by.values()].sort((a, b) => a.at - b.at);
}
export async function expiryOfUser(q: Q, c: MoneyCtx, userId: string, o: { soon?: number } = {}): Promise<{ info: ExpiryInfo; all: ExpiryItem[] }> {
  const lots = await q.select().from(manaLots).where(and(eq(manaLots.userId, userId), gt(manaLots.remainingTenths, 0), gt(manaLots.expiresAt, c.now)));
  const all = expiryGroups(lots, c.now);
  const near = all.filter((g) => g.warn !== null);
  return { all, info: { months: monthsOf(c), warnDays: [...WARN_DAYS], now: c.now.getTime(), soon: all.slice(0, o.soon ?? 3), dates: all.length, warnTenths: near.reduce((a, g) => a + g.tenths, 0), warn: near[0]?.warn ?? null } };
}

/** operator totals (counts and sums only) */
export async function expiryTotals(q: Q, now: Date): Promise<{ expiredTenths: number; expiringIn30dTenths: number }> {
  const [r] = await q.select({
    expired: sql<number>`coalesce(sum(${manaLots.expiredTenths}), 0)::bigint`,
    soon: sql<number>`coalesce(sum(${manaLots.remainingTenths}) filter (where ${manaLots.expiresAt} > ${now.toISOString()}::timestamptz and ${manaLots.expiresAt} <= ${new Date(now.getTime() + 30 * 86_400_000).toISOString()}::timestamptz), 0)::bigint`,
  }).from(manaLots);
  return { expiredTenths: Number(r?.expired ?? 0), expiringIn30dTenths: Number(r?.soon ?? 0) };
}
