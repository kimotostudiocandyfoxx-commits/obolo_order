import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { costEvents } from '../src/db/schema-money';
import { verifyLedger } from '../src/money/check';
import { balancesOf } from '../src/money/mana';
import { yenToMicro } from '../src/money/formulas';
import { makeMoneyWorld, type MoneyWorld } from './moneySetup';

let w: MoneyWorld;
beforeAll(async () => void (w = await makeMoneyWorld({ env: { CORE_SERVICE_TOKEN: 'service-token-for-tests-0123456789' } })));
afterAll(async () => void (await w.close()));
const SVC = { 'x-service-token': 'service-token-for-tests-0123456789' };
const topup = (u: string, bucket: 'monthly' | 'gem', tenths: number) => w.req('POST', '/v1/test/mana', u, { bucket, tenths });
const start = (u: string, key: string, model = 'image.quality', units = 1) => w.req('POST', '/v1/making', u, { model, units }, { 'idempotency-key': key });
const bal = async (u: string) => (await w.req('GET', '/v1/me/mana', u)).json();

describe('quote', () => {
  it('quotes from the model-cost table with the rule (4 yen -> 4.5 mana; 0.2 yen -> 0.3 mana)', async () => {
    const u = await w.user('mk-quote');
    expect((await w.req('POST', '/v1/making/quote', u, { model: 'image.quality' })).json()).toEqual({ model: 'image.quality', units: 1, priceTenths: 45 });
    expect((await w.req('POST', '/v1/making/quote', u, { model: 'image.fast' })).json().priceTenths).toBe(3);
    expect((await w.req('POST', '/v1/making/quote', u, { model: 'image.fast', units: 10 })).json().priceTenths).toBe(23); // 2 yen
  });
  it('unknown model and bad units are refused; a quote needs a login', async () => {
    const u = await w.user('mk-quote2');
    expect((await w.req('POST', '/v1/making/quote', u, { model: 'nope' })).statusCode).toBe(400);
    expect((await w.req('POST', '/v1/making/quote', u, { model: 'image.fast', units: 0 })).statusCode).toBe(400);
    expect((await w.req('POST', '/v1/making/quote', undefined, { model: 'image.fast' })).statusCode).toBe(401);
  });
});

describe('charge, complete, refund', () => {
  it('charges up front monthly first, the same Idempotency-Key never charges twice', async () => {
    const u = await w.user('mk-charge');
    await topup(u, 'monthly', 20);
    await topup(u, 'gem', 100);
    const a = await start(u, 'mk-charge-1');
    expect(a.statusCode).toBe(201);
    expect(a.json()).toMatchObject({ model: 'image.quality', priceTenths: 45, state: 'charged' });
    const again = await start(u, 'mk-charge-1');
    expect(again.statusCode).toBe(200);
    expect(again.json().id).toBe(a.json().id);
    const b = await bal(u);
    expect([b.monthlyTenths, b.gemTenths]).toEqual([0, 75]); // 20 monthly + 25 gem
  });
  it('the same key for a different making is a conflict; a missing key is a 400', async () => {
    const u = await w.user('mk-key');
    await topup(u, 'gem', 500);
    await start(u, 'mk-key-0001');
    expect((await start(u, 'mk-key-0001', 'image.fast')).json().code).toBe('IDEMPOTENCY_CONFLICT');
    expect((await w.req('POST', '/v1/making', u, { model: 'image.fast', units: 1 })).statusCode).toBe(400);
    expect((await w.req('POST', '/v1/making', u, { model: 'image.fast', units: 1 }, { 'idempotency-key': 'short' })).statusCode).toBe(400);
  });
  it('not enough mana: 402 MANA_SHORT, nothing charged, no job left behind', async () => {
    const u = await w.user('mk-short');
    await topup(u, 'gem', 44);
    const r = await start(u, 'mk-short-001');
    expect(r.statusCode).toBe(402);
    expect(r.json().code).toBe('MANA_SHORT');
    expect((await bal(u)).gemTenths).toBe(44);
    await topup(u, 'gem', 1);
    expect((await start(u, 'mk-short-001')).statusCode).toBe(201); // the same key works once the mana is there
  });
  it('complete: the job is done, the cost is recorded once for the 8% audit; calling again changes nothing', async () => {
    const u = await w.user('mk-done');
    await topup(u, 'gem', 100);
    const job = (await start(u, 'mk-done-001')).json();
    const c1 = await w.req('POST', `/internal/making/${job.id}/complete`, undefined, { actualCostMicroYen: yenToMicro(3.5) }, SVC);
    expect(c1.json().state).toBe('done');
    await w.req('POST', `/internal/making/${job.id}/complete`, undefined, {}, SVC);
    const ev = await w.db.select().from(costEvents).where(eq(costEvents.jobId, job.id));
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ costMicroYen: 3_500_000, priceTenths: 45, feeBps: 360, marginBps: 800 });
    expect((await bal(u)).gemTenths).toBe(55);
  });
  it('fail: the mana returns to the same buckets, once; a finished job cannot be refunded; a refunded one cannot complete', async () => {
    const u = await w.user('mk-fail');
    await topup(u, 'monthly', 30);
    await topup(u, 'gem', 100);
    const job = (await start(u, 'mk-fail-001')).json();
    expect(((await bal(u)).monthlyTenths)).toBe(0);
    const f1 = await w.req('POST', `/internal/making/${job.id}/fail`, undefined, {}, SVC);
    expect(f1.json().state).toBe('refunded');
    await w.req('POST', `/internal/making/${job.id}/fail`, undefined, {}, SVC);
    const b = await bal(u);
    expect([b.monthlyTenths, b.gemTenths]).toEqual([30, 100]);
    expect((await w.req('POST', `/internal/making/${job.id}/complete`, undefined, {}, SVC)).json().code).toBe('STATE_CONFLICT');
    const job2 = (await start(u, 'mk-fail-002', 'image.fast')).json();
    await w.req('POST', `/internal/making/${job2.id}/complete`, undefined, {}, SVC);
    expect((await w.req('POST', `/internal/making/${job2.id}/fail`, undefined, {}, SVC)).json().code).toBe('STATE_CONFLICT');
    expect((await w.req('GET', `/v1/making/${job.id}`, u)).json().state).toBe('refunded');
    expect((await w.req('GET', `/v1/making/${job.id}`, await w.user('mk-other'))).statusCode).toBe(404);
  });
  it('double spend: two makings at once against a balance for one', async () => {
    const u = await w.user('mk-race');
    await topup(u, 'gem', 50);
    const rs = await Promise.all([start(u, 'mk-race-001'), start(u, 'mk-race-002')]);
    expect(rs.map((r) => r.statusCode).sort()).toEqual([201, 402]);
    expect((await bal(u)).gemTenths).toBe(5);
  });
  it('the ledger is clean after all of it', async () => {
    expect((await verifyLedger(w.db, true)).problems).toEqual([]);
  });
});

describe('the internal routes', () => {
  it('need the service token; without a configured token they do not exist', async () => {
    const u = await w.user('mk-svc');
    await topup(u, 'gem', 100);
    const job = (await start(u, 'mk-svc-0001')).json();
    expect((await w.req('POST', `/internal/making/${job.id}/complete`, undefined, {})).statusCode).toBe(401);
    expect((await w.req('POST', `/internal/making/${job.id}/complete`, undefined, {}, { 'x-service-token': 'wrong-token-wrong-token' })).statusCode).toBe(401);
    const none = await makeMoneyWorld();
    try {
      expect((await none.req('POST', `/internal/making/${job.id}/fail`, undefined, {}, SVC)).statusCode).toBe(404);
    } finally {
      await none.close();
    }
  });
});
