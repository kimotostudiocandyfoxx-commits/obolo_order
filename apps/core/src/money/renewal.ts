import { and, desc, eq } from 'drizzle-orm';
import { renewals, storageDays } from '../db/schema-money';
import { CoreError } from '../errors';
import { moneyCtx, type MoneyConfig } from './context';
import { jstDay } from './formulas';
import { lockUserMoney, type Q } from './ledger';
import { expireMonthly, grantMana } from './mana';
import { closeStoragePeriod, settleStorageDebt } from './storage';

export interface RenewalInput {
  userId: string;
  /** the new period the payment buys */
  periodStart: Date;
  periodEnd: Date;
  provider: 'test' | 'stripe' | 'komoju';
  providerRef?: string;
  now: Date;
  /** defaults to MONTHLY_MANA_TENTHS (88.0 mana) */
  grantTenths?: number;
}
export interface RenewalResult {
  replayed: boolean;
  /** the storage fee of the period that just closed, and how much of it was paid */
  storageFeeTenths: number;
  storagePaidTenths: number;
  /** unpaid storage debt left after the new grant */
  storageDebtTenths: number;
  expiredTenths: number;
  grantedTenths: number;
}

/**
 * THE function the later payment code calls on each paid renewal of the 88-yen month (DECISIONS #7): in ONE transaction, per user, idempotent on
 * (user, period start):
 *   1. the storage fee of the period that just closed is deducted FIRST (monthly mana, then gem), before any new mana is spendable;
 *   2. the rest of the monthly bucket is reset to zero (`expiry_reset`, no carry-over; gems are untouched);
 *   3. the new monthly grant is written (+88.0 mana);
 *   4. a fee that the old buckets could not cover is taken from what is available now; what is still missing stays a recorded debt with the 30-day
 *      grace start (new works pause, posted works stay, nothing is deleted).
 */
export async function renewSubscription(q: Q, m: MoneyConfig, o: RenewalInput): Promise<RenewalResult> {
  if (!(o.periodEnd > o.periodStart)) throw new CoreError('BAD_REQUEST', 'Bad period');
  return q.transaction(async (tx) => {
    await lockUserMoney(tx, o.userId, m.test, o.now);
    const [dup] = await tx.select().from(renewals).where(and(eq(renewals.userId, o.userId), eq(renewals.periodStart, o.periodStart))).limit(1);
    if (dup) {
      const debt = await settleStorageDebt(tx, m, o.userId, o.now);
      return { replayed: true, storageFeeTenths: dup.storageFeeTenths, storagePaidTenths: Math.max(0, dup.storageFeeTenths - debt), storageDebtTenths: debt, expiredTenths: dup.expiredTenths, grantedTenths: dup.grantedTenths };
    }
    const [prev] = await tx.select().from(renewals).where(eq(renewals.userId, o.userId)).orderBy(desc(renewals.periodStart)).limit(1);
    const endDay = jstDay(o.periodStart);
    let startDay: string | null = prev ? jstDay(prev.periodStart) : null;
    if (!startDay) {
      const [first] = await tx.select({ d: storageDays.day }).from(storageDays).where(eq(storageDays.userId, o.userId)).orderBy(storageDays.day).limit(1);
      startDay = first?.d ?? null;
    }
    const key = `renewal:${o.userId}:${o.periodStart.toISOString()}`;
    const bill = startDay && startDay < endDay ? await closeStoragePeriod(tx, m, { userId: o.userId, start: startDay, end: endDay, now: o.now }) : { feeTenths: 0, paidTenths: 0 };
    const ctx = moneyCtx(m, o.now);
    const expired = await expireMonthly(tx, ctx, { userId: o.userId, key: `${key}:expire` });
    const grant = o.grantTenths ?? m.monthlyGrantTenths;
    if (grant > 0) await grantMana(tx, ctx, { userId: o.userId, bucket: 'monthly', tenths: grant, reason: 'monthly_grant', key: `${key}:grant`, refType: 'renewal', refId: key });
    const debt = await settleStorageDebt(tx, m, o.userId, o.now);
    await tx.insert(renewals).values({
      userId: o.userId, periodStart: o.periodStart, periodEnd: o.periodEnd, provider: o.provider, providerRef: o.providerRef ?? null,
      grantedTenths: grant, expiredTenths: expired, storageFeeTenths: bill.feeTenths, test: m.test, createdAt: o.now,
    });
    return { replayed: false, storageFeeTenths: bill.feeTenths, storagePaidTenths: bill.paidTenths, storageDebtTenths: debt, expiredTenths: expired, grantedTenths: grant };
  });
}

export async function latestRenewal(q: Q, userId: string) {
  const [r] = await q.select().from(renewals).where(eq(renewals.userId, userId)).orderBy(desc(renewals.periodStart)).limit(1);
  return r;
}
