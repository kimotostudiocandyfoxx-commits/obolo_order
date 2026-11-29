import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { hasLiveSubscription, MONTHLY_GRANT_MANA, orderNoticeOf, PAY_WORDS, passMonthsDue, passSpan } from '@obolo/shared';
import { and, eq, gt, isNotNull, lt, sql } from 'drizzle-orm';
import { Database } from '../db/db';
import { payments, users } from '../db/schema';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { PushService } from '../push/push.service';
import { LedgerService, type Tx } from '../wallet/ledger.service';
import { grantUpToCeiling } from './ceiling';

const DAY = 86_400_000;
type PaymentRow = typeof payments.$inferSelect;

/**
 * Client 2026-11-29: Order passes — prepaid months of the Obolo Order (shared pay.ts ORDER_PASSES).
 *  - A paid pass (PayService.settle → apply) extends users.order_until: it starts after the latest of now, the
 *    remaining pass time and an active subscription's paid period (passSpan), and a member with no live subscription
 *    gets subscription_status `pass` (isActiveMember: valid while order_until is ahead).
 *  - Its first month's MONTHLY_GRANT_MANA at purchase; month i on `startsAt + i months` — granted by the run every six
 *    hours and lazily on GET /me (catchUp), one ledger key per pass month (`pass:<payment id>:<i>`), so repeating is
 *    harmless; grants stop at MANA_BALANCE_MAX (grantUpToCeiling), like the subscription's monthly grant.
 *  - ORDER_SOON_DAYS before the end and on the last day, with nothing renewing it, a push 「そろそろ、オーダーの期限だよ」
 *    (once each, KV) and Me.orderNotice for {bati} to say in the app.
 *  - After order_until the member is a 住人 again; nothing they made is touched.
 */
@Injectable()
export class OrderPassService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('OrderPass');
  private timer: ReturnType<typeof setInterval> | null = null;
  private first: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly db: Database,
    private readonly ledger: LedgerService,
    @Optional() private readonly push?: PushService,
    @Optional() @Inject(KV) private readonly kv?: KvStore,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.first = setTimeout(() => void this.run(), 120_000);
    this.timer = setInterval(() => void this.run(), DAY / 4);
  }

  onModuleDestroy() {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  /** inside PayService.settle's transaction: the pass's span, the member's Order until, the first month's mana */
  async apply(tx: Tx, p: PaymentRow, now = new Date()): Promise<Partial<PaymentRow>> {
    const [u] = await tx.select().from(users).where(eq(users.id, p.userId)).for('update');
    if (!u) throw new Error(`user missing for ${p.userId}`);
    const live = hasLiveSubscription(u);
    const subEnd = live ? u.currentPeriodEnd : null;
    const { startsAt, endsAt } = passSpan(p.months, now, u.orderUntil, subEnd);
    await tx
      .update(users)
      .set({ orderUntil: endsAt, orderedAt: u.orderedAt ?? now, subscriptionStatus: live ? u.subscriptionStatus : 'pass', updatedAt: now })
      .where(eq(users.id, u.id));
    await grantUpToCeiling(this.ledger, tx, { userId: p.userId, delta: MONTHLY_GRANT_MANA, reason: 'monthly_grant', idempotencyKey: `pass:${p.id}:0`, refType: 'order_pass', refId: p.id });
    this.log.log(`pass ${p.userId} ${p.product} ${startsAt.toISOString()} → ${endsAt.toISOString()}`);
    return { passStartsAt: startsAt, passEndsAt: endsAt, passGranted: 1 };
  }

  /** the pass months whose day has come, for one member (GET /me and the run) */
  async catchUp(userId: string, now = new Date()): Promise<number> {
    const open = await this.db.write
      .select({ id: payments.id })
      .from(payments)
      .where(and(eq(payments.userId, userId), eq(payments.kind, 'pass'), eq(payments.status, 'paid'), isNotNull(payments.passStartsAt), lt(payments.passGranted, payments.months)));
    let added = 0;
    for (const { id } of open) {
      added += await this.db.write.transaction(async (tx) => {
        const [p] = await tx.select().from(payments).where(eq(payments.id, id)).for('update');
        if (!p?.passStartsAt) return 0;
        const due = passMonthsDue(p.passStartsAt, p.months, now);
        let n = 0;
        for (let i = p.passGranted; i < due; i++) {
          n += await grantUpToCeiling(this.ledger, tx, { userId: p.userId, delta: MONTHLY_GRANT_MANA, reason: 'monthly_grant', idempotencyKey: `pass:${p.id}:${i}`, refType: 'order_pass', refId: p.id });
        }
        if (due > p.passGranted) await tx.update(payments).set({ passGranted: due, updatedAt: now }).where(eq(payments.id, p.id));
        return n;
      });
    }
    return added;
  }

  /** every six hours: the due pass months of everyone, then the notices before a pass ends */
  async run(now = new Date()): Promise<void> {
    try {
      const due = await this.db.read
        .selectDistinct({ userId: payments.userId })
        .from(payments)
        .where(and(eq(payments.kind, 'pass'), eq(payments.status, 'paid'), lt(payments.passGranted, payments.months)))
        .limit(10_000);
      for (const { userId } of due) await this.catchUp(userId, now).catch((e) => this.log.warn(`catchUp ${userId}: ${String(e)}`));
      await this.notify(now);
    } catch (e) {
      this.log.warn(`run: ${String(e)}`);
    }
  }

  /** the push before a pass ends (3 days before, and on the day) — once each per end date */
  async notify(now = new Date()): Promise<number> {
    if (!this.push) return 0;
    const ending = await this.db.read
      .select({ id: users.id, orderedAt: users.orderedAt, subscriptionStatus: users.subscriptionStatus, orderUntil: users.orderUntil })
      .from(users)
      .where(and(isNotNull(users.orderUntil), gt(users.orderUntil, now), lt(users.orderUntil, new Date(now.getTime() + 5 * DAY))))
      .limit(10_000);
    let sent = 0;
    for (const u of ending) {
      if (hasLiveSubscription(u)) continue;
      const what = orderNoticeOf(u.orderUntil, now);
      if (!what) continue;
      const key = `ordernotice:${u.id}:${u.orderUntil!.toISOString()}:${what}`;
      if (this.kv && (await this.kv.get(key))) continue;
      await this.kv?.set(key, '1', 8 * 86_400);
      await this.push.notify(u.id, { title: PAY_WORDS.soon, body: 'オーダーを、のばす？', url: '/settings/order-pass', tag: `order-soon-${u.id}` }).catch(() => undefined);
      sent++;
    }
    return sent;
  }

  /** {bati} said the notice in the app (Me.orderNotice): kept per end date in onboarding_json */
  async told(userId: string, what: 'soon' | 'today'): Promise<void> {
    const [u] = await this.db.write.select({ orderUntil: users.orderUntil }).from(users).where(eq(users.id, userId));
    if (!u?.orderUntil) return;
    const patch = JSON.stringify({ [`pay.told.${what}`]: u.orderUntil.toISOString() });
    await this.db.write
      .update(users)
      .set({ onboardingJson: sql`coalesce(${users.onboardingJson}, '{}'::jsonb) || ${patch}::jsonb` })
      .where(eq(users.id, userId));
  }
}

/** Me.orderNotice: the notice not said yet for this end date, when no subscription renews the Order */
export function orderNoticeForMe(u: { orderedAt: Date | null; subscriptionStatus: string; orderUntil: Date | null; onboardingJson: unknown }, now = new Date()): 'soon' | 'today' | null {
  if (!u.orderUntil || hasLiveSubscription(u)) return null;
  const what = orderNoticeOf(u.orderUntil, now);
  if (!what) return null;
  const told = (u.onboardingJson as Record<string, string> | null)?.[`pay.told.${what}`];
  return told === u.orderUntil.toISOString() ? null : what;
}
