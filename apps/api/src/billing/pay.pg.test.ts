import { HttpException } from '@nestjs/common';
import { MANA_BALANCE_MAX, MONTHLY_GRANT_MANA } from '@obolo/shared';
import { sql } from 'drizzle-orm';
import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config';
import { Database } from '../db/db';
import { runMigrations } from '../db/migrate';
import { activeMember } from '../users/tester';
import { LedgerService } from '../wallet/ledger.service';
import { BillingService } from './billing.service';
import { KomojuService } from './komoju.service';
import { oneTimeMethods } from './methods';
import { OrderPassService } from './order-pass.service';
import { PayService } from './pay.service';

// Stripe mocked: the webhook's event is whatever the test hands constructEvent
const constructEvent = vi.hoisted(() => vi.fn());
vi.mock('stripe', () => {
  class StripeError extends Error {}
  class Stripe {
    static errors = { StripeError };
    checkout = { sessions: { create: vi.fn(), retrieve: vi.fn() } };
    customers = { create: vi.fn() };
    webhooks = { constructEvent };
  }
  return { default: Stripe };
});

/**
 * Client 2026-11-29 (more ways to pay): Order passes, async Stripe methods, KOMOJU, the under-18 cap and the ceiling.
 *   TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/obolo_pay_test npx vitest run src/billing/pay.pg.test.ts
 */
const URL = process.env.TEST_DATABASE_URL;
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof HttpException ? (e.getResponse() as { error: { code: string } }).error.code : String(e);
  }
};

describe('more ways to pay (always run)', () => {
  it('one-time Stripe methods: bank transfer as jp_bank_transfer, konbini only from ¥120, empty = dynamic', () => {
    const list = 'card,paypay,konbini,customer_balance';
    expect(oneTimeMethods(list, 88).allowed_payment_method_types).toEqual(['card', 'paypay', 'customer_balance']);
    expect(oneTimeMethods(list, 176).allowed_payment_method_types).toContain('konbini');
    expect(oneTimeMethods(list, 176).payment_method_options).toMatchObject({ customer_balance: { funding_type: 'bank_transfer', bank_transfer: { type: 'jp_bank_transfer' } } });
    expect(oneTimeMethods('', 888)).toEqual({});
  });

  it('KOMOJU signature: HMAC-SHA256 of the raw body, hex; anything else refused', () => {
    const k = new KomojuService({ KOMOJU_SECRET_KEY: 'sk', KOMOJU_WEBHOOK_SECRET: 'whsec' } as AppConfig, {} as never);
    const raw = Buffer.from('{"type":"payment.captured"}');
    const sig = createHmac('sha256', 'whsec').update(raw).digest('hex');
    expect(k.verify(raw, sig)).toBe(true);
    expect(k.verify(raw, sig.toUpperCase())).toBe(true);
    expect(k.verify(Buffer.from('{"type":"payment.captured" }'), sig)).toBe(false);
    expect(k.verify(raw, createHmac('sha256', 'other').update(raw).digest('hex'))).toBe(false);
    expect(k.verify(raw, undefined)).toBe(false);
  });
});

describe.skipIf(!URL)('more ways to pay (Postgres)', () => {
  let db: Database;
  let pay: PayService;
  let passes: OrderPassService;
  let billing: BillingService;
  let komoju: KomojuService;
  const ledger = new LedgerService();
  const cfg = { STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x', KOMOJU_SECRET_KEY: 'sk_komoju', KOMOJU_WEBHOOK_SECRET: 'kwh' } as AppConfig;
  const q = async <T = Record<string, unknown>>(s: ReturnType<typeof sql>) => ((await db.write.execute(s)) as unknown as { rows: T[] }).rows;
  const wipe = async () => {
    const mine = sql`(SELECT id FROM users WHERE email LIKE '%@pay.test')`;
    for (const t of ['payments', 'mana_ledger', 'wallets']) await db.write.execute(sql`DELETE FROM ${sql.raw(t)} WHERE user_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@pay.test'`);
  };
  let n = 0;
  const user = async (o: { birthYear?: number; guardian?: boolean; status?: string; ordered?: boolean; periodEnd?: Date; mana?: number } = {}) => {
    n++;
    const json = JSON.stringify({ birthYear: String(o.birthYear ?? 1990) });
    const [u] = await q<{ id: string }>(
      sql`INSERT INTO users (email, handle, display_name, journey_day, onboarding_json, subscription_status, ordered_at, current_period_end, pay_guardian_at)
          VALUES (${`u${n}@pay.test`}, ${`pay_${n}_${Date.now() % 100000}`}, ${'P'}, 12, ${json}::jsonb, ${o.status ?? 'demo'}, ${o.ordered ? new Date('2026-10-01T00:00:00Z').toISOString() : null}, ${o.periodEnd?.toISOString() ?? null}, ${o.guardian ? new Date().toISOString() : null})
          RETURNING id`,
    );
    await db.write.execute(sql`INSERT INTO wallets (user_id, mana_balance) VALUES (${u.id}, ${o.mana ?? 0})`);
    return u.id;
  };
  const balance = async (id: string) => Number((await q<{ b: number }>(sql`SELECT mana_balance AS b FROM wallets WHERE user_id = ${id}`))[0].b);
  const userRow = async (id: string) => {
    const [r] = await q<{ order_until: string | null; subscription_status: string; ordered_at: string | null }>(sql`SELECT order_until, subscription_status, ordered_at FROM users WHERE id = ${id}`);
    const d = (v: string | null) => (v ? new Date(v) : null);
    return { order_until: d(r.order_until), subscription_status: r.subscription_status, ordered_at: d(r.ordered_at) };
  };
  const passItem = (months: number) => ({ kind: 'pass' as const, product: `pass${months}`, amountJpy: 88 * months, mana: 0, months });
  const gemItem = (yen: number) => ({ kind: 'gem' as const, product: `gem${yen}`, amountJpy: yen, mana: yen, months: 0 });
  const session = (id: string, o: Record<string, unknown> = {}) => ({ id, mode: 'payment', status: 'complete', payment_status: 'paid', client_reference_id: 'x', metadata: {}, ...o });
  const webhook = async (type: string, obj: unknown) => {
    constructEvent.mockReturnValueOnce({ type, data: { object: obj } });
    return billing.webhook(Buffer.from('{}'), 'sig');
  };

  beforeAll(async () => {
    db = new Database({ DATABASE_URL: URL!, DB_POOL_MAX: 4 } as AppConfig);
    await runMigrations(db.primaryPool);
    await wipe();
    passes = new OrderPassService(db, ledger);
    pay = new PayService(db, ledger, passes);
    billing = new BillingService(cfg, db, {} as never, ledger, pay);
    komoju = new KomojuService(cfg, pay);
  });
  afterAll(async () => {
    await wipe();
    await db.close();
  });
  beforeEach(() => constructEvent.mockReset());

  it('a pass: 88 mana at purchase, the Order until +months, a 住人 is a member; stacking onto the remaining time', async () => {
    const id = await user();
    const t0 = new Date('2026-12-01T00:00:00Z');
    const p1 = await pay.open({ userId: id, provider: 'demo', ref: `demo:${id}:1`, ...passItem(2) }, t0);
    await pay.settle(p1.id, t0);
    let u = await userRow(id);
    expect(u.order_until?.toISOString()).toBe('2027-02-01T00:00:00.000Z');
    expect(u.subscription_status).toBe('pass');
    expect(u.ordered_at).not.toBeNull();
    expect(await balance(id)).toBe(MONTHLY_GRANT_MANA);
    // settled again: nothing more
    await pay.settle(p1.id, t0);
    expect(await balance(id)).toBe(MONTHLY_GRANT_MANA);
    // a second pass stacks after the first
    const t1 = new Date('2026-12-15T00:00:00Z');
    const p2 = await pay.open({ userId: id, provider: 'demo', ref: `demo:${id}:2`, ...passItem(1) }, t1);
    await pay.settle(p2.id, t1);
    u = await userRow(id);
    expect(u.order_until?.toISOString()).toBe('2027-03-01T00:00:00.000Z');
    expect(await balance(id)).toBe(2 * MONTHLY_GRANT_MANA);
    // the second month of the first pass, on its boundary (and once only)
    expect(await passes.catchUp(id, new Date('2026-12-31T00:00:00Z'))).toBe(0);
    expect(await passes.catchUp(id, new Date('2027-01-01T00:00:00Z'))).toBe(MONTHLY_GRANT_MANA);
    expect(await passes.catchUp(id, new Date('2027-01-02T00:00:00Z'))).toBe(0);
    // the second pass's only month was already given at purchase
    expect(await passes.catchUp(id, new Date('2027-02-15T00:00:00Z'))).toBe(0);
    expect(await balance(id)).toBe(3 * MONTHLY_GRANT_MANA);
    // after the end: a 住人 again (nothing else changes)
    const after = { id, email: 'x', orderedAt: u.ordered_at, subscriptionStatus: u.subscription_status, orderUntil: new Date('2020-01-01T00:00:00Z') };
    expect(activeMember(after, {})).toBe(false);
    expect(activeMember({ ...after, orderUntil: new Date(Date.now() + 86_400_000) }, {})).toBe(true);
  });

  it('a pass stacks onto an active subscription period end, and keeps the subscription status', async () => {
    const end = new Date('2027-01-10T00:00:00Z');
    const id = await user({ status: 'active', ordered: true, periodEnd: end });
    const t0 = new Date('2026-12-20T00:00:00Z');
    const p = await pay.open({ userId: id, provider: 'demo', ref: `demo:${id}`, ...passItem(1) }, t0);
    const after = await pay.settle(p.id, t0);
    expect(after?.passStartsAt?.toISOString()).toBe(end.toISOString());
    const u = await userRow(id);
    expect(u.order_until?.toISOString()).toBe('2027-02-10T00:00:00.000Z');
    expect(u.subscription_status).toBe('active');
  });

  it('Stripe async (konbini / bank transfer): completed unpaid → awaiting, nothing granted; succeeded → once; failed → never', async () => {
    const id = await user({ status: 'active', ordered: true });
    const gem = await pay.open({ userId: id, provider: 'stripe', ref: 'cs_async_1', ...gemItem(888) });
    await webhook('checkout.session.completed', session('cs_async_1', { payment_status: 'unpaid' }));
    expect((await pay.byId(gem.id))?.status).toBe('awaiting');
    expect(await balance(id)).toBe(0);
    await webhook('checkout.session.async_payment_succeeded', session('cs_async_1'));
    await webhook('checkout.session.async_payment_succeeded', session('cs_async_1'));
    // the old gem path (completed, paid) repeating is harmless too
    await webhook('checkout.session.completed', session('cs_async_1', { metadata: { userId: id, gemId: 'gem888', mana: '888' } }));
    expect((await pay.byId(gem.id))?.status).toBe('paid');
    expect(await balance(id)).toBe(888);

    const pass = await pay.open({ userId: id, provider: 'stripe', ref: 'cs_async_2', ...passItem(3) });
    await webhook('checkout.session.completed', session('cs_async_2', { payment_status: 'unpaid' }));
    await webhook('checkout.session.async_payment_failed', session('cs_async_2', { payment_status: 'unpaid' }));
    expect((await pay.byId(pass.id))?.status).toBe('failed');
    expect(await balance(id)).toBe(888);
    expect((await userRow(id)).order_until).toBeNull();
    // a late failure never takes back a paid one
    await webhook('checkout.session.async_payment_failed', session('cs_async_1'));
    expect((await pay.byId(gem.id))?.status).toBe('paid');
  });

  it('KOMOJU webhook: bad signature refused; captured grants once; a short amount is not granted; expired never', async () => {
    const id = await user({ status: 'active', ordered: true });
    const row = await pay.open({ id: '00000000-0000-4000-8000-00000000c001', userId: id, provider: 'komoju', ref: 'komoju_sess_1', ...gemItem(888) });
    const send = (type: string, data: Record<string, unknown>, secret = 'kwh') => {
      const raw = Buffer.from(JSON.stringify({ id: 'ev', type, resource: 'event', data }));
      return komoju.webhook(raw, createHmac('sha256', secret).update(raw).digest('hex'));
    };
    expect(await code(send('payment.captured', { external_order_num: row.id, amount: 888, currency: 'JPY' }, 'wrong'))).toBe('BAD_SIGNATURE');
    expect(await balance(id)).toBe(0);
    await send('payment.captured', { external_order_num: row.id, amount: 88, currency: 'JPY' });
    expect(await balance(id)).toBe(0);
    await send('payment.captured', { external_order_num: row.id, amount: 888, currency: 'JPY', session: 'komoju_sess_1' });
    await send('payment.captured', { external_order_num: row.id, amount: 888, currency: 'JPY' });
    expect(await balance(id)).toBe(888);
    expect((await pay.byId(row.id))?.status).toBe('paid');

    const late = await pay.open({ userId: id, provider: 'komoju', ref: 'komoju_sess_2', ...passItem(2) });
    await send('payment.authorized', { session: 'komoju_sess_2', amount: 176, currency: 'JPY' });
    expect((await pay.byId(late.id))?.status).toBe('awaiting');
    await send('payment.expired', { session: 'komoju_sess_2' });
    expect((await pay.byId(late.id))?.status).toBe('expired');
    expect(await balance(id)).toBe(888);
  });

  it('under 18: the guardian check first, then at most ¥8,888 a month (high school) over every payment', async () => {
    const minor = await user({ birthYear: new Date().getFullYear() - 16, status: 'active', ordered: true });
    expect(await code(pay.assertCanPay(minor, 88, 88))).toBe('GUARDIAN_CONSENT_REQUIRED');
    await pay.guardian(minor);
    expect(await code(pay.assertCanPay(minor, 8888, 8888))).toBe('ok');
    const paid = await pay.open({ userId: minor, provider: 'demo', ref: `demo:${minor}:g`, ...gemItem(8888) });
    await pay.settle(paid.id);
    expect(await code(pay.assertCanPay(minor, 88, 0))).toBe('MINOR_MONTHLY_CAP');
    expect(await pay.monthLeft({ id: minor, onboardingJson: { birthYear: String(new Date().getFullYear() - 16) } })).toBe(0);
    // a subscription invoice counts too
    const minor2 = await user({ birthYear: new Date().getFullYear() - 16, guardian: true });
    await pay.recordInvoice(minor2, `in_${minor2}`, 88, new Date());
    await pay.recordInvoice(minor2, `in_${minor2}`, 88, new Date());
    expect(await pay.monthSpent(minor2)).toBe(88);
    expect(await code(pay.assertCanPay(minor2, 8888, 0))).toBe('MINOR_MONTHLY_CAP');
    expect(await code(pay.assertCanPay(minor2, 888, 0))).toBe('ok');
    // client 2026-12-13: junior high (15 and under) at most ¥888 a month
    const junior = await user({ birthYear: new Date().getFullYear() - 14, guardian: true });
    expect(await code(pay.assertCanPay(junior, 888, 888))).toBe('ok');
    expect(await code(pay.assertCanPay(junior, 8888, 8888))).toBe('MINOR_MONTHLY_CAP');
    await pay.recordInvoice(junior, `in_${junior}`, 88, new Date());
    expect(await pay.monthLeft({ id: junior, onboardingJson: { birthYear: new Date().getFullYear() - 14 } })).toBe(800);
    expect(await code(pay.assertCanPay(junior, 888, 0))).toBe('MINOR_MONTHLY_CAP');
    // an adult: no cap
    const adult = await user();
    await pay.recordInvoice(adult, `in_${adult}`, 8888, new Date());
    expect(await code(pay.assertCanPay(adult, 8888, 0))).toBe('ok');
  });

  it('the ceiling: a purchase past 8,888,888 is refused; monthly grants stop there', async () => {
    const id = await user({ mana: MANA_BALANCE_MAX - 50, status: 'active', ordered: true });
    expect(await code(pay.assertCanPay(id, 88, 88))).toBe('MANA_CEILING');
    expect(await code(pay.assertCanPay(id, 88, 50))).toBe('ok');
    const p = await pay.open({ userId: id, provider: 'demo', ref: `demo:${id}`, ...passItem(2) }, new Date('2026-12-01T00:00:00Z'));
    await pay.settle(p.id, new Date('2026-12-01T00:00:00Z'));
    expect(await balance(id)).toBe(MANA_BALANCE_MAX);
    await passes.catchUp(id, new Date('2027-01-05T00:00:00Z'));
    expect(await balance(id)).toBe(MANA_BALANCE_MAX);
  });
});
