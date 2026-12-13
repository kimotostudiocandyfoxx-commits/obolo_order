import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  birthYearOf,
  capAnchorOf,
  capCycle,
  findManaGem,
  findOrderPass,
  isMinorPayer,
  MANA_BALANCE_MAX,
  MINOR_MONTHLY_PAY_MAX_JPY,
  MONTHLY_GRANT_MANA,
  monthlyPayCapOf,
  PAY_WORDS,
  payMonth,
  type PayCheckoutBody,
  type PayKind,
  type PaymentState,
  type PaymentView,
  type PayProvider,
} from '@obolo/shared';
import { and, eq, gt, gte, inArray, or, sql } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { payments, users, wallets } from '../db/schema';
import { LedgerService } from '../wallet/ledger.service';
import { OrderPassService } from './order-pass.service';

export type PaymentRow = typeof payments.$inferSelect;

/** what one checkout sells: a gem (its mana fixed now) or a pass (its months) */
export interface PayItem {
  kind: Extract<PayKind, 'gem' | 'pass'>;
  product: string;
  amountJpy: number;
  mana: number;
  months: number;
}

/** an open checkout counts toward the under-18 cap this long (Stripe one-time sessions expire after it) */
export const OPEN_HOLD_MS = 31 * 60_000;

/** the gem or pass a checkout body names (404 for an unknown one) */
export function payItemOf(b: PayCheckoutBody): PayItem {
  if (b.kind === 'gem') {
    const g = findManaGem(b.id);
    if (!g) throw apiError(HttpStatus.NOT_FOUND, 'UNKNOWN_GEM', 'No such mana gem');
    return { kind: 'gem', product: g.id, amountJpy: g.priceJpy, mana: g.mana, months: 0 };
  }
  const p = findOrderPass(b.id);
  if (!p) throw apiError(HttpStatus.NOT_FOUND, 'UNKNOWN_PASS', 'No such order pass');
  return { kind: 'pass', product: p.id, amountJpy: p.priceJpy, mana: 0, months: p.months };
}

/**
 * Client 2026-11-29 (more ways to pay): the payments record shared by Stripe and KOMOJU — the limits checked before a
 * checkout opens (under-18 monthly cap + the guardian check, the mana ceiling), and the one settlement that grants a
 * paid gem / pass exactly once (the row is locked; `paid` is set in the same transaction as the grant, and the ledger's
 * idempotency keys stand behind it).
 */
@Injectable()
export class PayService {
  private readonly log = new Logger('Pay');

  constructor(
    private readonly db: Database,
    private readonly ledger: LedgerService,
    private readonly passes: OrderPassService,
  ) {}

  /** client 2026-12-13: this member's own monthly cycle (their mana refill day), not the calendar month */
  async cycle(userId: string, now = new Date()): Promise<{ start: Date; end: Date }> {
    const [u] = await this.db.write.select({ currentPeriodEnd: users.currentPeriodEnd, createdAt: users.createdAt }).from(users).where(eq(users.id, userId));
    return capCycle(u ? capAnchorOf(u) : now, now);
  }

  /** what this member already paid (or has waiting / just opened) in their own monthly cycle (client 2026-12-13) */
  async monthSpent(userId: string, now = new Date()): Promise<number> {
    const { start } = await this.cycle(userId, now);
    const [r] = await this.db.write
      .select({ sum: sql<number>`coalesce(sum(${payments.amountJpy}), 0)::int` })
      .from(payments)
      .where(
        and(
          eq(payments.userId, userId),
          gte(payments.createdAt, start),
          or(inArray(payments.status, ['paid', 'awaiting']), and(eq(payments.status, 'open'), gt(payments.createdAt, new Date(now.getTime() - OPEN_HOLD_MS)))),
        ),
      );
    return Number(r?.sum ?? 0);
  }

  /** under 18 (birth year): what can still be paid this month; null = no cap (client 2026-12-13: 888 junior high, 8,888 high school) */
  async monthLeft(u: { id: string; onboardingJson: unknown }, now = new Date()): Promise<number | null> {
    const cap = monthlyPayCapOf(birthYearOf(u.onboardingJson), now);
    if (cap === null) return null;
    return Math.max(0, cap - (await this.monthSpent(u.id, now)));
  }

  async balance(userId: string): Promise<number> {
    const [w] = await this.db.write.select({ bal: wallets.manaBalance }).from(wallets).where(eq(wallets.userId, userId));
    return w?.bal ?? 0;
  }

  /**
   * Before any checkout opens (every provider, every kind — the subscription too): the mana ceiling for what it adds,
   * and for under 18 the guardian check (428) and the monthly cap (409), with plain words.
   */
  async assertCanPay(userId: string, amountJpy: number, manaAdded: number, now = new Date()): Promise<void> {
    const [u] = await this.db.write.select({ id: users.id, onboardingJson: users.onboardingJson, payGuardianAt: users.payGuardianAt }).from(users).where(eq(users.id, userId));
    if (!u) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'User not found');
    if (manaAdded > 0 && (await this.balance(userId)) + manaAdded > MANA_BALANCE_MAX) throw apiError(HttpStatus.CONFLICT, 'MANA_CEILING', PAY_WORDS.ceiling);
    if (!isMinorPayer(birthYearOf(u.onboardingJson), now)) return;
    if (!u.payGuardianAt) throw apiError(HttpStatus.PRECONDITION_REQUIRED, 'GUARDIAN_CONSENT_REQUIRED', PAY_WORDS.guardianNeeded);
    const cap = monthlyPayCapOf(birthYearOf(u.onboardingJson), now) ?? MINOR_MONTHLY_PAY_MAX_JPY;
    if ((await this.monthSpent(userId, now)) + amountJpy > cap) throw apiError(HttpStatus.CONFLICT, 'MINOR_MONTHLY_CAP', cap < MINOR_MONTHLY_PAY_MAX_JPY ? PAY_WORDS.juniorCap : PAY_WORDS.minorCap);
  }

  /** 「保護者の人の同意を得ています」: kept once (the first time) */
  async guardian(userId: string, now = new Date()): Promise<void> {
    await this.db.write
      .update(users)
      .set({ payGuardianAt: sql`coalesce(${users.payGuardianAt}, ${now.toISOString()}::timestamptz)`, updatedAt: now })
      .where(eq(users.id, userId));
  }

  /** a checkout opened: its row (the id can be chosen first, e.g. KOMOJU's external_order_num) */
  async open(v: { id?: string; userId: string; provider: PayProvider | 'demo'; ref: string } & (PayItem | (Omit<PayItem, 'kind'> & { kind: 'invite_gift' })), now = new Date()): Promise<PaymentRow> {
    const [row] = await this.db.write
      .insert(payments)
      .values({ ...v, payMonth: payMonth(now), status: 'open', createdAt: now, updatedAt: now })
      .onConflictDoNothing({ target: [payments.provider, payments.ref] })
      .returning();
    if (row) return row;
    const [had] = await this.db.write.select().from(payments).where(and(eq(payments.provider, v.provider), eq(payments.ref, v.ref)));
    return had;
  }

  async setRef(id: string, ref: string): Promise<void> {
    await this.db.write.update(payments).set({ ref, updatedAt: new Date() }).where(eq(payments.id, id));
  }

  async byRef(provider: PayProvider | 'demo', ref: string): Promise<PaymentRow | undefined> {
    const [row] = await this.db.write.select().from(payments).where(and(eq(payments.provider, provider), eq(payments.ref, ref)));
    return row;
  }

  async byId(id: string): Promise<PaymentRow | undefined> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return undefined;
    const [row] = await this.db.write.select().from(payments).where(eq(payments.id, id));
    return row;
  }

  /** the provider said "chosen, not paid yet" (konbini slip / bank transfer instructions): still counts for the cap */
  async awaiting(id: string): Promise<void> {
    await this.db.write.update(payments).set({ status: 'awaiting', updatedAt: new Date() }).where(and(eq(payments.id, id), eq(payments.status, 'open')));
  }

  /** failed / expired: never granted (a paid row stays paid) */
  async fail(id: string, status: Extract<PaymentState, 'failed' | 'expired'>): Promise<void> {
    await this.db.write.update(payments).set({ status, updatedAt: new Date() }).where(and(eq(payments.id, id), inArray(payments.status, ['open', 'awaiting'])));
  }

  /**
   * Paid: the grant, once. Returns the row as it is after (already paid → unchanged, nothing granted again; failed /
   * refunded rows are not revived — a late "paid" for an expired KOMOJU session still grants, as the money was taken).
   */
  async settle(id: string, now = new Date()): Promise<PaymentRow | undefined> {
    return this.db.write.transaction(async (tx) => {
      const [p] = await tx.select().from(payments).where(eq(payments.id, id)).for('update');
      if (!p || p.status === 'paid' || p.status === 'refunded') return p;
      let extra: Partial<PaymentRow> = {};
      if (p.kind === 'gem') {
        // Stripe's key is the one the gem checkout always used (gem:<session id>), so an old confirm cannot add it twice
        const key = p.provider === 'stripe' ? `gem:${p.ref}` : `gem:${p.provider}:${p.id}`;
        const row = await this.ledger.applyMana(tx, { userId: p.userId, delta: p.mana, reason: 'purchase', idempotencyKey: key, refType: 'mana_gem', refId: p.ref });
        this.log.log(`gem ${p.userId} ${p.product} +${row.delta} ${p.provider}:${p.ref}`);
      } else if (p.kind === 'pass') {
        extra = await this.passes.apply(tx, p, now);
      }
      const [after] = await tx
        .update(payments)
        .set({ ...extra, status: 'paid', paidAt: now, payMonth: payMonth(now), updatedAt: now })
        .where(eq(payments.id, id))
        .returning();
      return after;
    });
  }

  /** refunded at the provider: the row is marked and the gem's mana taken back as far as it is still there */
  async refund(id: string): Promise<void> {
    await this.db.write.transaction(async (tx) => {
      const [p] = await tx.select().from(payments).where(eq(payments.id, id)).for('update');
      if (!p || p.status === 'refunded') return;
      const wasPaid = p.status === 'paid';
      await tx.update(payments).set({ status: 'refunded', updatedAt: new Date() }).where(eq(payments.id, id));
      if (!wasPaid || p.kind !== 'gem' || p.mana <= 0) return;
      const [w] = await tx.select({ bal: wallets.manaBalance }).from(wallets).where(eq(wallets.userId, p.userId)).for('update');
      const back = Math.min(p.mana, w?.bal ?? 0);
      if (back > 0) await this.ledger.applyMana(tx, { userId: p.userId, delta: -back, reason: 'admin_adjust', idempotencyKey: `payrefund:${p.id}`, refType: 'payment_refund', refId: p.id });
      this.log.warn(`refund ${p.provider}:${p.ref} ${p.kind} ${p.product} (mana back ${back})`);
    });
  }

  /** a paid subscription invoice: counts toward the under-18 cap (once per invoice) */
  async recordInvoice(userId: string, invoiceId: string, amountJpy: number, at: Date): Promise<void> {
    await this.db.write
      .insert(payments)
      .values({ userId, provider: 'stripe', ref: invoiceId, kind: 'subscription', product: 'order', amountJpy, status: 'paid', payMonth: payMonth(at), paidAt: at, createdAt: at, updatedAt: at })
      .onConflictDoNothing({ target: [payments.provider, payments.ref] });
  }

  async view(p: PaymentRow): Promise<PaymentView> {
    const [u] = await this.db.write.select({ orderUntil: users.orderUntil }).from(users).where(eq(users.id, p.userId));
    const paid = p.status === 'paid';
    return {
      id: p.id,
      provider: p.provider as PaymentView['provider'],
      kind: p.kind as PayKind,
      product: p.product,
      amountJpy: p.amountJpy,
      status: p.status as PaymentState,
      manaAdded: paid ? (p.kind === 'gem' ? p.mana : p.kind === 'pass' ? Math.min(1, p.passGranted) * MONTHLY_GRANT_MANA : 0) : 0,
      orderUntil: p.kind === 'pass' ? (u?.orderUntil?.toISOString() ?? null) : null,
      manaBalance: await this.balance(p.userId),
    };
  }
}
