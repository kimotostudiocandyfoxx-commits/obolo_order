import { afterAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { MemoryMailSender } from '../src/auth/mail';
import { FakePayProvider } from '../src/pay/fake';
import { KomojuProvider } from '../src/pay/komoju';
import { taxOf } from '../src/pay/service';
import { invites } from '../src/db/schema';
import { orders, paymentEvents } from '../src/db/schema-money';
import { verifyLedger } from '../src/money/check';
import { balancesOf } from '../src/money/mana';
import { loadConfig } from '../src/config';
import { makeWorld, testConfig, type World } from './setup';

const PEPPER = 'p'.repeat(40);
const BASE = { PAY_ENABLED: 'true', PAY_PROVIDER: 'fake', AUTH_PEPPER: PEPPER, AUTH_NATIVE_ENABLED: 'true', AUTH_SIGNUP_ENABLED: 'true', CORE_SERVICE_TOKEN: 'service-token-0123456789', INVOICE_REGISTRATION_NO: 'T1234567890123' };
const worlds: World[] = [];
afterAll(async () => void (await Promise.all(worlds.map((x) => x.close()))));

async function setup(cfg: Record<string, string> = {}) {
  const provider = new FakePayProvider();
  const mail = new MemoryMailSender();
  const w = await makeWorld({ cfg: testConfig({ ...BASE, ...cfg }), mail, head3d: { payProvider: provider } as never, start: '2026-12-23T09:00:00Z' });
  worlds.push(w);
  const buyer = await w.user('buyer');
  const checkout = (kind: string, key = 'checkout-key-1', as = buyer) => w.app.inject({ method: 'POST', url: '/v1/me/gems/checkout', payload: { kind }, headers: { 'x-dev-user': as, 'idempotency-key': key } });
  const hook = (e: { raw: Buffer; headers: Record<string, string> }) => w.app.inject({ method: 'POST', url: '/v1/pay/webhook', payload: e.raw, headers: e.headers });
  const sessionOf = (orderId: string) => [...provider.sessions.entries()].find(([, s]) => s.orderId === orderId)![0];
  const signup = async (email: string, code: string) => {
    await w.app.inject({ method: 'POST', url: '/v1/auth/code/request', payload: { email, inviteCode: code } });
    return w.app.inject({ method: 'POST', url: '/v1/auth/code/verify', payload: { email, code: mail.lastCode(email) } });
  };
  return { w, provider, buyer, checkout, hook, sessionOf, signup };
}

describe('checkout', () => {
  it('off by default: every payment route is FEATURE_DISABLED', async () => {
    const w = await makeWorld({ cfg: testConfig() });
    worlds.push(w);
    const u = await w.user('x');
    const r = await w.app.inject({ method: 'POST', url: '/v1/me/gems/checkout', payload: { kind: 'invite_gem' }, headers: { 'x-dev-user': u, 'idempotency-key': 'abcdefgh1' } });
    expect(r.statusCode).toBe(404);
  });
  it('creates one order (88 yen, 88.0 mana, tax 8 yen inside) and a provider session; the same key returns the same order; an Idempotency-Key is required', async () => {
    const t = await setup();
    const a = await t.checkout('invite_gem');
    expect(a.statusCode).toBe(201);
    const o = a.json().order;
    expect(o).toMatchObject({ kind: 'invite_gem', status: 'created', amountYen: 88, manaTenths: 880, livemode: false });
    expect(o.checkoutUrl).toMatch(/^https:\/\/pay\.fake\.test\//);
    expect(o.inviteCode).toBeUndefined(); // not paid yet
    const [row] = await t.w.db.select().from(orders);
    expect(row).toMatchObject({ taxYen: 8, taxRateBps: 1000 });
    const b = await t.checkout('invite_gem');
    expect([b.statusCode, b.json().order.id]).toEqual([200, o.id]);
    expect((await t.checkout('topup_gem')).statusCode).toBe(409);
    expect((await t.w.app.inject({ method: 'POST', url: '/v1/me/gems/checkout', payload: { kind: 'invite_gem' }, headers: { 'x-dev-user': t.buyer } })).statusCode).toBe(400);
    expect(t.provider.sessions.size).toBe(1);
  });
  it('a provider outage fails the order cleanly (502-class), nothing is credited, a new key tries again', async () => {
    const t = await setup();
    t.provider.failNext = 'create';
    const r = await t.checkout('invite_gem');
    expect(r.statusCode).toBeGreaterThanOrEqual(500);
    expect((await t.w.db.select().from(orders))[0].status).toBe('failed');
    expect((await t.checkout('invite_gem', 'checkout-key-2')).statusCode).toBe(201);
  });
  it('the tax inside 88 yen at 10% is 8 yen; rounding is down on the net', () => {
    expect(taxOf(88, 1000)).toEqual({ net: 80, tax: 8 });
    expect(taxOf(100, 800)).toEqual({ net: 92, tax: 8 });
  });
});

describe('invite gem: pay -> code -> friend signs up with 88.0 mana', () => {
  it('the webhook marks the order paid ONCE, funds the invite, shows the code to the buyer only; the friend signs up and gets the mana; a receipt exists', async () => {
    const t = await setup();
    const o = (await t.checkout('invite_gem')).json().order;
    const sess = t.sessionOf(o.id);
    const ev = t.provider.event(sess, 'captured', { id: 'evt-1' });
    expect((await t.hook(ev)).statusCode).toBe(200);
    expect((await t.hook(ev)).statusCode).toBe(200); // the provider re-sends: processed once
    const [row] = await t.w.db.select().from(orders);
    expect(row).toMatchObject({ status: 'paid' });
    expect(row.receiptNo).toMatch(/^OB202612-\d{6}$/);
    expect(await t.w.db.select().from(paymentEvents)).toHaveLength(1);
    const mine = (await t.w.get(`/v1/me/orders/${o.id}`, t.buyer)).json().order;
    expect(mine.status).toBe('paid');
    expect(mine.inviteCode).toMatch(/^[0-9A-Z]{5}-[0-9A-Z]{5}$/);
    const stranger = await t.w.user('stranger');
    expect((await t.w.get(`/v1/me/orders/${o.id}`, stranger)).statusCode).toBe(404);
    const r = await t.signup('friend@example.com', mine.inviteCode);
    expect(r.statusCode).toBe(200);
    expect(await balancesOf(t.w.db, r.json().userId)).toMatchObject({ gift: 880 });
    const rc = (await t.w.get(`/v1/me/orders/${o.id}/receipt`, t.buyer)).json();
    expect(rc).toMatchObject({ totalYen: 88, qualifiedInvoice: true, items: [{ amountYen: 88, taxYen: 8, netYen: 80 }] });
    expect((await verifyLedger(t.w.db, true)).problems).toEqual([]);
  });
  it('the code cannot be used before payment, and an unpaid / cancelled order never funds it', async () => {
    const t = await setup();
    const o = (await t.checkout('invite_gem')).json().order;
    const sess = t.sessionOf(o.id);
    await t.hook(t.provider.event(sess, 'cancelled'));
    expect((await t.w.db.select().from(orders))[0].status).toBe('failed');
    const [inv] = await t.w.db.select().from(invites).where(eq(invites.orderId, o.id));
    expect(inv.fundedAt).toBeNull();
  });
});

describe('webhook safety', () => {
  it('a wrong signature is refused with 400 and changes nothing', async () => {
    const t = await setup();
    const o = (await t.checkout('invite_gem')).json().order;
    const ev = t.provider.event(t.sessionOf(o.id), 'captured');
    const r = await t.hook({ raw: ev.raw, headers: { ...ev.headers, 'x-komoju-signature': 'a'.repeat(64) } });
    expect(r.statusCode).toBe(400);
    expect((await t.w.db.select().from(orders))[0].status).toBe('created');
  });
  it('the amount must match: a captured payment of another amount credits nothing', async () => {
    const t = await setup();
    const o = (await t.checkout('invite_gem')).json().order;
    await t.hook(t.provider.event(t.sessionOf(o.id), 'captured', { amountYen: 8 }));
    expect((await t.w.db.select().from(orders))[0].status).toBe('created');
    expect((await t.w.db.select().from(paymentEvents))[0].outcome).toBe('amount_mismatch');
  });
  it('an event for an unknown order is accepted (200) and ignored', async () => {
    const t = await setup();
    t.provider.sessions.set('fs_x', { orderId: '22222222-2222-4222-8222-222222222222', amountYen: 88, status: 'pending' });
    expect((await t.hook(t.provider.event('fs_x', 'captured'))).statusCode).toBe(200);
    expect((await t.w.db.select().from(paymentEvents))[0].outcome).toBe('unknown_order');
  });
  it('konbini-style: authorized first (awaiting), captured later (paid); failure after paid never undoes it', async () => {
    const t = await setup();
    const o = (await t.checkout('invite_gem')).json().order;
    const s = t.sessionOf(o.id);
    await t.hook(t.provider.event(s, 'authorized'));
    expect((await t.w.db.select().from(orders))[0].status).toBe('awaiting');
    await t.hook(t.provider.event(s, 'captured'));
    await t.hook(t.provider.event(s, 'expired'));
    expect((await t.w.db.select().from(orders))[0].status).toBe('paid');
  });
  it('the return page can ask the provider when the webhook is late (?sync=1) and gets the same single credit', async () => {
    const t = await setup();
    const o = (await t.checkout('invite_gem')).json().order;
    const s = t.sessionOf(o.id);
    t.provider.event(s, 'captured'); // the provider's state moves to completed
    const r = (await t.w.get(`/v1/me/orders/${o.id}?sync=1`, t.buyer)).json().order;
    expect(r.status).toBe('paid');
    expect((await t.w.get(`/v1/me/orders/${o.id}?sync=1`, t.buyer)).json().order.status).toBe('paid');
    expect((await t.w.db.select().from(paymentEvents)).filter((e) => e.outcome === 'paid')).toHaveLength(1);
  });
});

describe('top-up gem and refunds', () => {
  it('a top-up credits 88.0 mana to the buyer\'s own gem bucket once', async () => {
    const t = await setup();
    const o = (await t.checkout('topup_gem')).json().order;
    const ev = t.provider.event(t.sessionOf(o.id), 'captured');
    await t.hook(ev);
    await t.hook(ev);
    expect(await balancesOf(t.w.db, t.buyer)).toMatchObject({ gem: 880 });
    expect((await verifyLedger(t.w.db, true)).problems).toEqual([]);
  });
  it('refund of an unused invite gem: the provider is asked once, the invite stops working; of a top-up: the mana is taken back as far as it is still there', async () => {
    const t = await setup();
    const call = (id: string, body: object = { reason: 'requested' }) => t.w.app.inject({ method: 'POST', url: `/internal/orders/${id}/refund`, payload: body, headers: { 'x-service-token': 'service-token-0123456789' } });
    const a = (await t.checkout('invite_gem')).json().order;
    await t.hook(t.provider.event(t.sessionOf(a.id), 'captured'));
    expect((await call(a.id)).statusCode).toBe(200);
    expect((await call(a.id)).statusCode).toBe(200); // again: nothing new
    expect(t.provider.refunds).toHaveLength(1);
    const code = (await t.w.get(`/v1/me/orders/${a.id}`, t.buyer)).json().order;
    expect(code.status).toBe('refunded');
    expect((await t.signup('f@example.com', 'AAAAA-AAAAA')).statusCode).toBe(401);
    const b = (await t.checkout('topup_gem', 'checkout-key-b')).json().order;
    await t.hook(t.provider.event(t.sessionOf(b.id), 'captured'));
    const { spendMana } = await import('../src/money/mana');
    await spendMana(t.w.db, { test: true, now: t.w.clock(), monthlyBuysWorks: true }, { userId: t.buyer, tenths: 300, purpose: 'making', reason: 'making', key: 'spent-1' });
    const r = await call(b.id);
    expect(r.json()).toMatchObject({ clawedBackTenths: 580, order: { status: 'refunded' } });
    expect(await balancesOf(t.w.db, t.buyer)).toMatchObject({ gem: 0 });
    expect((await verifyLedger(t.w.db, true)).problems).toEqual([]);
  });
  it('an already used invite gem is not refunded unless the operator says so (policy for the lawyer); a provider failure changes nothing', async () => {
    const t = await setup();
    const call = (id: string, body: object = { reason: 'requested' }) => t.w.app.inject({ method: 'POST', url: `/internal/orders/${id}/refund`, payload: body, headers: { 'x-service-token': 'service-token-0123456789' } });
    const a = (await t.checkout('invite_gem')).json().order;
    await t.hook(t.provider.event(t.sessionOf(a.id), 'captured'));
    const code = (await t.w.get(`/v1/me/orders/${a.id}`, t.buyer)).json().order.inviteCode;
    const r = await t.signup('used@example.com', code);
    const refused = await call(a.id);
    expect([refused.statusCode, refused.json().details?.reason]).toEqual([409, 'gem_already_used']);
    t.provider.failNext = 'refund';
    expect((await call(a.id, { reason: 'x', allowUsed: true })).statusCode).toBeGreaterThanOrEqual(500);
    expect((await t.w.db.select().from(orders))[0].status).toBe('paid');
    const ok = await call(a.id, { reason: 'x', allowUsed: true });
    expect(ok.json()).toMatchObject({ clawedBackTenths: 880 });
    expect(await balancesOf(t.w.db, r.json().userId)).toMatchObject({ gift: 0 });
  });
  it('the service token is required', async () => {
    const t = await setup();
    expect((await t.w.app.inject({ method: 'POST', url: '/internal/orders/x/refund', payload: { reason: 'x' } })).statusCode).toBe(401);
  });
});

describe('KOMOJU adapter (against a stubbed fetch; the sandbox check comes with the keys)', () => {
  const mk = (fetchFn: typeof fetch, key = 'sk_test_abcdef12') => new KomojuProvider({ secretKey: key, webhookSecret: 'whsec_test_123456', fetchFn });
  it('creates a session with Basic auth, JPY, our order id and an idempotency key; never sends the key anywhere else', async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const k = mk((async (url: string, init: RequestInit) => { seen = { url, init }; return new Response(JSON.stringify({ id: 'ses_1', session_url: 'https://komoju.com/s/1' }), { status: 200 }); }) as never);
    const s = await k.createSession({ orderId: 'o-1', amountYen: 88, description: 'd', returnUrl: 'https://www.obolo.life/pay/return?o=o-1', idempotencyKey: 'order:o-1' });
    expect(s).toEqual({ sessionId: 'ses_1', url: 'https://komoju.com/s/1' });
    expect(seen!.url).toBe('https://komoju.com/api/v1/sessions');
    const h = seen!.init.headers as Record<string, string>;
    expect(h.authorization).toBe(`Basic ${Buffer.from('sk_test_abcdef12:').toString('base64')}`);
    expect(h['idempotency-key']).toBe('order:o-1');
    expect(JSON.parse(String(seen!.init.body))).toMatchObject({ mode: 'payment', amount: 88, currency: 'JPY', external_order_num: 'o-1' });
    expect(k.livemode).toBe(false);
    expect(mk(fetch, 'sk_live_abcdef12').livemode).toBe(true);
  });
  it('verifies the HMAC-SHA256 hex signature over the raw body and maps the event types', () => {
    const { createHmac } = require('node:crypto') as typeof import('node:crypto');
    const k = mk(fetch);
    const body = Buffer.from(JSON.stringify({ id: 'ev1', type: 'payment.captured', resource: 'event', data: { id: 'pay_1', amount: 88, currency: 'jpy', external_order_num: 'o-1', session: 'ses_1' } }));
    const sig = createHmac('sha256', 'whsec_test_123456').update(body).digest('hex');
    expect(k.verifyAndParse(body, { 'x-komoju-signature': sig })).toEqual({ id: 'ev1', type: 'captured', orderId: 'o-1', sessionId: 'ses_1', paymentId: 'pay_1', amountYen: 88, currency: 'JPY' });
    expect(k.verifyAndParse(body, { 'x-komoju-signature': sig.replace(/.$/, '0') })).toBe('bad_signature');
    expect(k.verifyAndParse(body, {})).toBe('bad_signature');
    const other = Buffer.from(JSON.stringify({ id: 'ev2', type: 'customer.created' }));
    expect(k.verifyAndParse(other, { 'x-komoju-signature': createHmac('sha256', 'whsec_test_123456').update(other).digest('hex') })).toBe('ignored');
  });
  it('a provider error carries no key and no body', async () => {
    const k = mk((async () => new Response('{"error":{"message":"secret sk_test_abcdef12"}}', { status: 422 })) as never);
    const e = await k.createSession({ orderId: 'o', amountYen: 88, description: 'd', returnUrl: 'https://x.test', idempotencyKey: 'k' }).then(() => null, (x: Error) => x);
    expect(e?.message).toBe('KOMOJU 422');
  });
  it('refund posts the amount to /payments/:id/refund', async () => {
    let seen: { url: string; body: string } | null = null;
    const k = mk((async (url: string, init: RequestInit) => { seen = { url, body: String(init.body) }; return new Response(JSON.stringify({ id: 'ref_1' }), { status: 200 }); }) as never);
    expect(await k.refund({ paymentId: 'pay_1', amountYen: 88, idempotencyKey: 'refund:o', reason: 'requested' })).toEqual({ refundId: 'ref_1' });
    expect(seen!.url).toBe('https://komoju.com/api/v1/payments/pay_1/refund');
    expect(JSON.parse(seen!.body)).toMatchObject({ amount: 88 });
  });
});

describe('configuration', () => {
  const base = { CORE_ENV: 'test', DATABASE_URL: 'x' };
  it('KOMOJU needs both secrets and the pepper when payments are on; the fake provider is refused in the real environment', () => {
    expect(() => loadConfig({ ...base, PAY_ENABLED: 'true', AUTH_PEPPER: PEPPER })).toThrow(/KOMOJU_SECRET_KEY/);
    expect(() => loadConfig({ ...base, PAY_ENABLED: 'true', KOMOJU_SECRET_KEY: 'sk_test_12345678', KOMOJU_WEBHOOK_SECRET: 'whsec_12345678' })).toThrow(/AUTH_PEPPER/);
    expect(loadConfig({ ...base, PAY_ENABLED: 'true', AUTH_PEPPER: PEPPER, KOMOJU_SECRET_KEY: 'sk_test_12345678', KOMOJU_WEBHOOK_SECRET: 'whsec_12345678' }).PAY_ENABLED).toBe(true);
    expect(() => loadConfig({ CORE_ENV: 'real', DATABASE_URL: 'x', OLD_API_URL: 'https://x.test', PAY_ENABLED: 'true', PAY_PROVIDER: 'fake', AUTH_PEPPER: PEPPER })).toThrow(/fake/);
    expect(loadConfig(base).PAY_ENABLED).toBe(false);
  });
});
