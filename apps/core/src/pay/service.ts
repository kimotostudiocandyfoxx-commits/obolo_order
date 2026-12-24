import { randomUUID } from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { invites, users } from '../db/schema';
import { orders, paymentEvents } from '../db/schema-money';
import { CoreError } from '../errors';
import { uuidv7 } from '../ids';
import { createPurchasedInvite, deriveInviteCode, fundInvite, voidInvite } from '../auth/invites';
import { lockUserMoney, platformAcct, postTx, userAcct } from '../money/ledger';
import { clawBackLots } from '../money/lots';
import { grantMana } from '../money/mana';
import { PayError, type PayEvent, type PayProvider } from './types';

/**
 * Payments for the ¥88 mana gem (stage 6A). Flow: POST checkout -> an `orders` row (created) + a provider session -> the buyer pays on the provider's page ->
 * the provider's signed webhook -> the order becomes `paid` EXACTLY ONCE -> an invite gem is turned on (the code the buyer hands to a friend) or a top-up gem is credited to
 * the buyer's own bucket. Every webhook delivery is recorded by the provider's event id and processed once. The amount, currency and live/sandbox mode are checked before
 * anything is credited. Refunds go through the provider first, then the ledger (the gift is clawed back as far as it is still there). No card data ever touches the core.
 */
export type PayCfg = Pick<CoreConfig, 'CORE_ENV' | 'PAY_ENABLED' | 'PAY_GEM_YEN' | 'PAY_GEM_MANA' | 'TAX_RATE_BPS' | 'PAY_RETURN_BASE' | 'AUTH_PEPPER' | 'INVOICE_REGISTRATION_NO' | 'INVOICE_SELLER_NAME'> & Partial<Pick<CoreConfig, 'EXPIRY_MONTHS'>>;
export interface PayDeps { db: Db; cfg: PayCfg; clock: () => Date; provider: PayProvider; log?: (l: Record<string, unknown>) => void }
export type OrderRow = typeof orders.$inferSelect;
export type OrderKind = 'invite_gem' | 'topup_gem';

/** tax inside a tax-inclusive price: net = floor(price / (1 + rate)), tax = the rest (88 yen at 10% = 80 + 8) */
export const taxOf = (amountYen: number, rateBps: number): { net: number; tax: number } => {
  const net = Math.floor((amountYen * 10_000) / (10_000 + rateBps));
  return { net, tax: amountYen - net };
};

const ctxOf = (d: PayDeps, now: Date) => ({ test: d.cfg.CORE_ENV === 'test', now, monthlyBuysWorks: true, expiryMonths: d.cfg.EXPIRY_MONTHS ?? 6 });
const pepper = (d: PayDeps): string => {
  if (!d.cfg.AUTH_PEPPER) throw new CoreError('FEATURE_DISABLED', 'Payments are not open yet');
  return d.cfg.AUTH_PEPPER;
};

export async function createGemOrder(d: PayDeps, userId: string, o: { kind: OrderKind; idemKey: string }): Promise<{ order: OrderRow; replayed: boolean }> {
  if (!d.cfg.PAY_ENABLED) throw new CoreError('FEATURE_DISABLED', 'Payments are not open yet');
  const now = d.clock();
  const [u] = await d.db.select({ status: users.status }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u || u.status !== 'active') throw new CoreError('UNAUTHENTICATED', 'Login required');
  const amountYen = d.cfg.PAY_GEM_YEN;
  const manaTenths = Math.round(d.cfg.PAY_GEM_MANA * 10);
  const { tax } = taxOf(amountYen, d.cfg.TAX_RATE_BPS);
  const id = randomUUID();
  const [made] = await d.db
    .insert(orders)
    .values({ id, userId, provider: d.provider.name, kind: o.kind, amountYen, manaTenths, taxRateBps: d.cfg.TAX_RATE_BPS, taxYen: tax, idempotencyKey: o.idemKey, livemode: d.provider.livemode, test: d.cfg.CORE_ENV === 'test', createdAt: now, updatedAt: now })
    .onConflictDoNothing()
    .returning();
  if (!made) {
    const [again] = await d.db.select().from(orders).where(and(eq(orders.userId, userId), eq(orders.idempotencyKey, o.idemKey))).limit(1);
    if (!again || again.kind !== o.kind) throw new CoreError('IDEMPOTENCY_CONFLICT', 'This idempotency key was used for a different order');
    return { order: again, replayed: true };
  }
  if (o.kind === 'invite_gem') await createPurchasedInvite(d.db, { pepper: pepper(d), orderId: id, inviterId: userId, manaTenths, now, test: d.cfg.CORE_ENV === 'test' });
  try {
    const s = await d.provider.createSession({ orderId: id, amountYen, description: o.kind === 'invite_gem' ? `マナジェム ${d.cfg.PAY_GEM_MANA}マナ（招待ギフト）` : `マナジェム ${d.cfg.PAY_GEM_MANA}マナ`, returnUrl: `${d.cfg.PAY_RETURN_BASE.replace(/\/$/, '')}/pay/return?o=${id}`, idempotencyKey: `order:${id}` });
    const [row] = await d.db.update(orders).set({ providerSessionId: s.sessionId, checkoutUrl: s.url, status: 'created', updatedAt: d.clock() }).where(eq(orders.id, id)).returning();
    return { order: row, replayed: false };
  } catch (e) {
    await d.db.update(orders).set({ status: 'failed', failureCode: e instanceof PayError ? e.code : 'provider_error', updatedAt: d.clock() }).where(eq(orders.id, id));
    throw new CoreError('UPSTREAM_UNAVAILABLE', 'The payment service is not available right now');
  }
}

export type EventOutcome = 'paid' | 'awaiting' | 'failed' | 'expired' | 'refunded' | 'duplicate' | 'unknown_order' | 'amount_mismatch' | 'livemode_mismatch' | 'noop';

/** the one place an order changes state because of the provider. Idempotent on the provider's event id AND on the order's state. */
export async function applyPayEvent(d: PayDeps, ev: PayEvent): Promise<EventOutcome> {
  const now = d.clock();
  const test = d.cfg.CORE_ENV === 'test';
  return d.db.transaction(async (tx) => {
    const q = tx as unknown as Db;
    const seen = await q.insert(paymentEvents).values({ id: uuidv7(now.getTime()), provider: d.provider.name, eventId: ev.id, type: ev.type, outcome: 'received', test, receivedAt: now }).onConflictDoNothing().returning({ id: paymentEvents.id });
    if (seen.length === 0) return 'duplicate';
    const logRow = seen[0].id;
    const done = async (outcome: EventOutcome, orderId?: string): Promise<EventOutcome> => {
      await q.update(paymentEvents).set({ outcome, orderId: orderId ?? null }).where(eq(paymentEvents.id, logRow));
      return outcome;
    };
    const [found] = ev.orderId && /^[0-9a-f-]{36}$/i.test(ev.orderId)
      ? await q.select().from(orders).where(eq(orders.id, ev.orderId)).for('update').limit(1)
      : ev.sessionId ? await q.select().from(orders).where(and(eq(orders.provider, d.provider.name), eq(orders.providerSessionId, ev.sessionId))).for('update').limit(1) : [];
    if (!found) { d.log?.({ msg: 'pay event for unknown order', type: ev.type }); return done('unknown_order'); }
    let o = found;
    if (ev.livemode !== undefined && ev.livemode !== o.livemode) { d.log?.({ msg: 'pay event livemode mismatch', orderId: o.id }); return done('livemode_mismatch', o.id); }

    if (ev.type === 'captured') {
      if (o.status === 'paid' || o.status === 'refunded') return done('noop', o.id);
      if (ev.amountYen !== o.amountYen || (ev.currency ?? 'JPY') !== 'JPY') { d.log?.({ msg: 'pay event amount mismatch', orderId: o.id, got: ev.amountYen, want: o.amountYen }); return done('amount_mismatch', o.id); }
      const seqRes = (await q.execute(sql`SELECT nextval('receipt_seq')::text AS n`)) as unknown as { rows: Array<{ n: string }> };
      const seq = seqRes.rows[0];
      const receiptNo = `OB${now.toISOString().slice(0, 7).replace('-', '')}-${seq.n.padStart(6, '0')}`;
      [o] = await q.update(orders).set({ status: 'paid', paidAt: now, providerPaymentId: ev.paymentId ?? o.providerPaymentId, receiptNo, updatedAt: now }).where(eq(orders.id, o.id)).returning();
      if (o.kind === 'invite_gem') await fundInvite(q, o.id, now);
      else await grantMana(q, ctxOf(d, now), { userId: o.userId, bucket: 'gem', tenths: o.manaTenths, reason: 'gem_purchase', key: `order:${o.id}`, refType: 'order', refId: o.id, meta: { amountYen: o.amountYen, receiptNo } });
      return done('paid', o.id);
    }
    if (ev.type === 'authorized') {
      if (o.status === 'created') await q.update(orders).set({ status: 'awaiting', updatedAt: now }).where(eq(orders.id, o.id));
      return done('awaiting', o.id);
    }
    if (ev.type === 'refunded') {
      if (o.status === 'refunded') return done('noop', o.id);
      if (o.status !== 'paid') return done('noop', o.id);
      await applyRefund(d, q, o, o.amountYen, now);
      return done('refunded', o.id);
    }
    // expired | failed | cancelled: never credits; a paid order is never undone by these
    if (o.status === 'paid' || o.status === 'refunded') return done('noop', o.id);
    await q.update(orders).set({ status: ev.type === 'expired' ? 'expired' : 'failed', failureCode: ev.type, updatedAt: now }).where(eq(orders.id, o.id));
    if (o.kind === 'invite_gem') await voidInvite(q, o.id, now);
    return done(ev.type === 'expired' ? 'expired' : 'failed', o.id);
  });
}

/** local side of a refund: mark the order, stop an unused invite, take the gift / gem back as far as it is still there */
async function applyRefund(d: PayDeps, q: Db, o: OrderRow, amountYen: number, now: Date): Promise<{ clawedBackTenths: number; inviteVoided: boolean }> {
  await q.update(orders).set({ status: 'refunded', refundedAt: now, refundedYen: amountYen, updatedAt: now }).where(eq(orders.id, o.id));
  let inviteVoided = false;
  let target: { userId: string; bucket: 'gift' | 'gem' } | null = null;
  if (o.kind === 'invite_gem') {
    inviteVoided = await voidInvite(q, o.id, now);
    if (!inviteVoided) {
      const [inv] = await q.select({ usedBy: invites.usedBy }).from(invites).where(eq(invites.orderId, o.id)).limit(1);
      if (inv?.usedBy) target = { userId: inv.usedBy, bucket: 'gift' };
    }
  } else target = { userId: o.userId, bucket: 'gem' };
  let clawed = 0;
  if (target) {
    const acct = userAcct(target.userId, target.bucket === 'gift' ? 'mana_gift' : 'mana_gem');
    const issuer = platformAcct('platform_mana_issuer');
    await q.transaction(async (tx) => {
      await lockUserMoney(tx, target!.userId, d.cfg.CORE_ENV === 'test', now);
      const r = await postTx(tx, {
        key: `order-refund:${o.id}`, fingerprint: `order-refund:${o.id}:${amountYen}`, reason: 'order_refund', userId: target!.userId, refType: 'order', refId: o.id, test: d.cfg.CORE_ENV === 'test', now, accounts: [acct, issuer],
        plan: (bal) => {
          clawed = Math.min(bal(acct), o.manaTenths);
          return clawed > 0 ? [{ account: acct, delta: -clawed }, { account: issuer, delta: clawed }] : [];
        },
      }).catch((e: unknown) => {
        if (!(e instanceof Error && e.message === 'ledger: nothing to post')) throw e;
        return null;
      });
      // the lots follow the ledger: the order's own lot first, then the bucket's other lots, the latest expiry first (the mana that would have lasted longest)
      if (r && !r.replayed && clawed > 0) await clawBackLots(tx, target!.userId, target!.bucket, clawed, o.id);
    });
  }
  return { clawedBackTenths: clawed, inviteVoided };
}

/**
 * Operator refund of a PAID order (full amount). Goes to the provider first (idempotent key), then the ledger. A gem whose invite was already used is refused unless
 * `allowUsed` (the mana the new member still has is then taken back; what they already spent stays the operator's cost): that is a policy for the owner's lawyer.
 */
export async function refundOrder(d: PayDeps, orderId: string, o: { reason: string; allowUsed?: boolean }): Promise<{ order: OrderRow; clawedBackTenths: number; inviteVoided: boolean }> {
  const [o0] = await d.db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o0) throw new CoreError('NOT_FOUND', 'Order not found');
  if (o0.status === 'refunded') return { order: o0, clawedBackTenths: 0, inviteVoided: false };
  if (o0.status !== 'paid' || !o0.providerPaymentId) throw new CoreError('STATE_CONFLICT', 'Only a paid order can be refunded');
  if (o0.kind === 'invite_gem' && !o.allowUsed) {
    const [inv] = await d.db.select({ usedAt: invites.usedAt }).from(invites).where(eq(invites.orderId, orderId)).limit(1);
    if (inv?.usedAt) throw new CoreError('STATE_CONFLICT', 'The gift was already used', undefined, { field: 'order', reason: 'gem_already_used' });
  }
  try {
    await d.provider.refund({ paymentId: o0.providerPaymentId, amountYen: o0.amountYen, idempotencyKey: `refund:${orderId}`, reason: o.reason });
  } catch {
    throw new CoreError('UPSTREAM_UNAVAILABLE', 'The payment service did not accept the refund; nothing changed');
  }
  const now = d.clock();
  return d.db.transaction(async (tx) => {
    const q = tx as unknown as Db;
    const [locked] = await q.select().from(orders).where(eq(orders.id, orderId)).for('update').limit(1);
    if (locked.status === 'refunded') return { order: locked, clawedBackTenths: 0, inviteVoided: false };
    const r = await applyRefund(d, q, locked, locked.amountYen, now);
    const [order] = await q.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    return { order, ...r };
  });
}

/** the buyer is back on our page and the webhook may be late: ask the provider and apply the same state change (idempotent) */
export async function syncOrder(d: PayDeps, order: OrderRow): Promise<OrderRow> {
  if (!order.providerSessionId || !['created', 'awaiting'].includes(order.status)) return order;
  const s = await d.provider.fetchSession(order.providerSessionId);
  if (!s) return order;
  const base = { orderId: order.id, sessionId: order.providerSessionId, ...(s.paymentId ? { paymentId: s.paymentId } : {}), ...(s.amountYen !== undefined ? { amountYen: s.amountYen } : {}), ...(s.currency ? { currency: s.currency } : {}) };
  if (s.status === 'completed' && s.paymentStatus === 'captured') await applyPayEvent(d, { id: `sync:${order.id}:captured`, type: 'captured', ...base });
  else if (s.paymentStatus === 'authorized') await applyPayEvent(d, { id: `sync:${order.id}:authorized`, type: 'authorized', ...base });
  else if (s.status === 'cancelled' || s.status === 'expired') await applyPayEvent(d, { id: `sync:${order.id}:${s.status}`, type: s.status === 'expired' ? 'expired' : 'cancelled', ...base });
  const [fresh] = await d.db.select().from(orders).where(eq(orders.id, order.id)).limit(1);
  return fresh ?? order;
}

export async function orderOf(d: Pick<PayDeps, 'db'>, userId: string, id: string): Promise<OrderRow> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new CoreError('NOT_FOUND', 'Order not found');
  const [o] = await d.db.select().from(orders).where(and(eq(orders.id, id), eq(orders.userId, userId))).limit(1);
  if (!o) throw new CoreError('NOT_FOUND', 'Order not found');
  return o;
}
export async function ordersOf(d: Pick<PayDeps, 'db'>, userId: string, limit = 50): Promise<OrderRow[]> {
  return d.db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt)).limit(limit);
}

export interface OrderDto {
  id: string;
  kind: OrderKind;
  status: OrderRow['status'];
  amountYen: number;
  manaTenths: number;
  checkoutUrl: string | null;
  createdAt: number;
  paidAt: number | null;
  receiptNo: string | null;
  /** for a PAID invite gem only: the code to hand to the friend (derived, never stored in clear) */
  inviteCode?: string;
  livemode: boolean;
}
export function orderDto(d: Pick<PayDeps, 'cfg'>, o: OrderRow): OrderDto {
  return {
    id: o.id, kind: o.kind as OrderKind, status: o.status, amountYen: o.amountYen, manaTenths: o.manaTenths, checkoutUrl: o.status === 'created' || o.status === 'awaiting' ? o.checkoutUrl : null,
    createdAt: o.createdAt.getTime(), paidAt: o.paidAt ? o.paidAt.getTime() : null, receiptNo: o.receiptNo, livemode: o.livemode,
    ...(o.kind === 'invite_gem' && o.status === 'paid' && d.cfg.AUTH_PEPPER ? { inviteCode: deriveInviteCode(d.cfg.AUTH_PEPPER, o.id) } : {}),
  };
}

/** receipt data for a paid (or refunded) order. It is a QUALIFIED INVOICE only when INVOICE_REGISTRATION_NO is set (see docs: invoice registration is the owner's step). */
export function receiptOf(d: Pick<PayDeps, 'cfg'>, o: OrderRow) {
  if (!o.receiptNo || !o.paidAt) throw new CoreError('STATE_CONFLICT', 'No receipt for an unpaid order');
  const { net, tax } = taxOf(o.amountYen, o.taxRateBps);
  return {
    receiptNo: o.receiptNo,
    issuedAt: o.paidAt.toISOString(),
    seller: { name: d.cfg.INVOICE_SELLER_NAME, registrationNo: d.cfg.INVOICE_REGISTRATION_NO ?? null },
    qualifiedInvoice: !!d.cfg.INVOICE_REGISTRATION_NO,
    items: [{ description: `マナジェム ${o.manaTenths / 10}マナ`, amountYen: o.amountYen, taxRateBps: o.taxRateBps, netYen: net, taxYen: tax }],
    totalYen: o.amountYen,
    refundedYen: o.refundedYen,
    status: o.status,
  };
}
