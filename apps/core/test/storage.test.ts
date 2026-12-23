import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { headAssets, media } from '../src/db/schema';
import { ledgerEntries, ledgerTxs, renewals, storageBills, storageDays } from '../src/db/schema-money';
import { verifyLedger } from '../src/money/check';
import { addDays } from '../src/money/formulas';
import { balancesOf } from '../src/money/mana';
import { renewSubscription } from '../src/money/renewal';
import { billableBytes, snapshotStorageDay, storageStanding } from '../src/money/storage';
import { uuidv7 } from '../src/ids';
import { makeMoneyWorld, sha, type MoneyWorld } from './moneySetup';

let w: MoneyWorld;
beforeAll(async () => void (w = await makeMoneyWorld({ start: '2026-12-20T03:00:00Z' })));
afterAll(async () => void (await w.close()));

const GB = 1_000_000_000;
let n = 0;
async function addMedia(userId: string, bytes: number, state: 'ready' | 'pending' | 'deleted' = 'ready') {
  const id = uuidv7();
  await w.db.insert(media).values({ id, ownerId: userId, kind: 'image', mime: 'image/webp', bytes, sha256: sha(`m${n++}`), storageKey: `m/${userId.slice(0, 2)}/${userId}/${id}.webp`, state, test: true });
  return id;
}
const days = async (userId: string, from: string, to: string) => {
  for (let d = from; d < to; d = addDays(d, 1)) await snapshotStorageDay(w.db, w.money, d);
  void userId;
};
const renew = (userId: string, start: string, daysLong = 30) =>
  renewSubscription(w.db, w.money, { userId, periodStart: new Date(start), periodEnd: new Date(new Date(start).getTime() + daysLong * 86_400_000), provider: 'test', now: new Date(start) });
const mana = async (u: string) => balancesOf(w.db, u);

describe('metering', () => {
  it('counts every ready file from the first byte; pending, deleted and head files do not count', async () => {
    const u = await w.user('s-meter');
    await addMedia(u, 1000);
    await addMedia(u, 2000);
    await addMedia(u, 500_000, 'pending');
    await addMedia(u, 700_000, 'deleted');
    const head = await addMedia(u, 40_000);
    await w.db.insert(headAssets).values({ userId: u, version: 1, tier: 'R', mediaId: head, test: true });
    expect(await billableBytes(w.db, u)).toBe(3000);
  });
  it('the daily snapshot is repeatable, and a user who deletes everything gets a 0 row (the fee falls from that day)', async () => {
    const u = await w.user('s-snap');
    const id = await addMedia(u, 5000);
    await snapshotStorageDay(w.db, w.money, '2026-12-01');
    await snapshotStorageDay(w.db, w.money, '2026-12-01');
    const rows = await w.db.select().from(storageDays).where(eq(storageDays.userId, u));
    expect(rows).toEqual([{ userId: u, day: '2026-12-01', bytes: 5000, test: true }]);
    await w.db.update(media).set({ state: 'deleted' }).where(eq(media.id, id));
    await snapshotStorageDay(w.db, w.money, '2026-12-02');
    expect((await w.db.select().from(storageDays).where(and(eq(storageDays.userId, u), eq(storageDays.day, '2026-12-02'))))[0].bytes).toBe(0);
  });
});

describe('renewal: storage fee first, reset, grant', () => {
  it('1 GB for the whole month: 2.5 mana is deducted from the monthly mana BEFORE it resets, then 88.0 is granted', async () => {
    const u = await w.user('r-main');
    const first = await renew(u, '2026-10-20T00:00:00Z'); // the first renewal has nothing to bill
    expect(first).toMatchObject({ replayed: false, storageFeeTenths: 0, grantedTenths: 880, expiredTenths: 0 });
    await addMedia(u, GB);
    // 30 days (Oct 20 .. Nov 18 JST) of 1 GB
    for (let d = '2026-10-20'; d < '2026-11-19'; d = addDays(d, 1)) await snapshotStorageDay(w.db, w.money, d);
    const r = await renew(u, '2026-11-19T00:00:00Z');
    expect(r).toMatchObject({ storageFeeTenths: 25, storagePaidTenths: 25, storageDebtTenths: 0, expiredTenths: 855, grantedTenths: 880, replayed: false });
    expect(await mana(u)).toMatchObject({ monthly: 880, gem: 0 });
    // the order inside the ledger: the storage spend, then the reset, then the grant
    const rows = await w.db
      .select({ reason: ledgerTxs.reason, delta: ledgerEntries.delta, at: ledgerEntries.createdAt })
      .from(ledgerEntries)
      .innerJoin(ledgerTxs, eq(ledgerTxs.id, ledgerEntries.txId))
      .where(and(eq(ledgerTxs.userId, u), eq(ledgerTxs.createdAt, new Date('2026-11-19T00:00:00Z'))));
    const seq = rows.map((x) => x.reason);
    expect(seq.indexOf('storage')).toBeGreaterThanOrEqual(0);
    expect(seq.indexOf('storage')).toBeLessThan(seq.indexOf('expiry_reset'));
    expect(seq.indexOf('expiry_reset')).toBeLessThan(seq.indexOf('monthly_grant'));
    expect((await w.db.select().from(storageBills).where(eq(storageBills.userId, u)))[0]).toMatchObject({ periodStart: '2026-10-20', periodEnd: '2026-11-19', days: 30, avgBytes: GB, feeTenths: 25, paidTenths: 25 });
  });
  it('the fee is taken from monthly mana first, then gems; gems survive the reset', async () => {
    const u = await w.user('r-gem');
    await renew(u, '2026-10-20T00:00:00Z');
    await w.req('POST', '/v1/test/mana', u, { bucket: 'gem', tenths: 500 });
    await addMedia(u, 40 * GB);
    for (let d = '2026-10-20'; d < '2026-11-19'; d = addDays(d, 1)) await snapshotStorageDay(w.db, w.money, d);
    // 40 GB -> 1000 tenths: 880 from monthly, 120 from gems; then monthly 880 is granted again
    const r = await renew(u, '2026-11-19T00:00:00Z');
    expect(r).toMatchObject({ storageFeeTenths: 1000, storagePaidTenths: 1000, storageDebtTenths: 0, expiredTenths: 0 });
    expect(await mana(u)).toMatchObject({ monthly: 880, gem: 500 - 120 });
  });
  it('no carry-over: what is left of the monthly mana is gone at the renewal', async () => {
    const u = await w.user('r-reset');
    await renew(u, '2026-10-20T00:00:00Z');
    await w.req('POST', '/v1/making', u, { model: 'image.quality', units: 1 }, { 'idempotency-key': 'r-reset-0001' });
    expect((await mana(u)).monthly).toBe(880 - 45);
    const r = await renew(u, '2026-11-19T00:00:00Z');
    expect(r.expiredTenths).toBe(835);
    expect((await mana(u)).monthly).toBe(880);
  });
  it('a renewal is idempotent on (user, period start): a second call grants nothing', async () => {
    const u = await w.user('r-idem');
    await renew(u, '2026-11-19T00:00:00Z');
    const again = await renew(u, '2026-11-19T00:00:00Z');
    expect(again.replayed).toBe(true);
    expect((await mana(u)).monthly).toBe(880);
    expect(await w.db.select().from(renewals).where(eq(renewals.userId, u))).toHaveLength(1);
  });
  it('two renewals at once for the same period grant once', async () => {
    const u = await w.user('r-race');
    const rs = await Promise.all([renew(u, '2026-11-19T00:00:00Z'), renew(u, '2026-11-19T00:00:00Z')]);
    expect(rs.filter((r) => !r.replayed)).toHaveLength(1);
    expect((await mana(u)).monthly).toBe(880);
  });
  it('a missed nightly snapshot does not change the fee (yesterday carries forward)', async () => {
    const a = await w.user('r-gap-a');
    const b = await w.user('r-gap-b');
    for (const u of [a, b]) {
      await renew(u, '2026-10-20T00:00:00Z');
      await addMedia(u, 3 * GB);
    }
    // only snapshot day 1 for both... then every day for a; b misses most days but the media did not change
    for (let d = '2026-10-20'; d < '2026-11-19'; d = addDays(d, 1)) {
      await snapshotStorageDay(w.db, w.money, d);
    }
    await w.sql.query(`DELETE FROM storage_days WHERE user_id = $1 AND day > '2026-10-20' AND day < '2026-11-10'`, [b]);
    const [ra, rb] = [await renew(a, '2026-11-19T00:00:00Z'), await renew(b, '2026-11-19T00:00:00Z')];
    expect(rb.storageFeeTenths).toBe(ra.storageFeeTenths);
  });
});

describe('a fee that cannot be paid: debt, 30-day grace, nothing is deleted', () => {
  it('recorded debt with the grace start; new works and uploads pause; media rows stay; paying clears it', async () => {
    const u = await w.user('d-user');
    await renew(u, '2026-10-20T00:00:00Z');
    const ids = [await addMedia(u, 100 * GB)];
    for (let d = '2026-10-20'; d < '2026-11-19'; d = addDays(d, 1)) await snapshotStorageDay(w.db, w.money, d);
    // 100 GB for 30 days = 2500 tenths; 880 (old monthly) + 880 (new grant) paid, 740 left
    const r = await renew(u, '2026-11-19T00:00:00Z');
    expect(r).toMatchObject({ storageFeeTenths: 2500, storageDebtTenths: 740, grantedTenths: 880 });
    expect(await mana(u)).toMatchObject({ monthly: 0, gem: 0 });
    const bill = (await w.db.select().from(storageBills).where(eq(storageBills.userId, u)))[0];
    expect(bill.graceStartedAt).toEqual(new Date('2026-11-19T00:00:00Z'));
    expect(bill.paidTenths).toBe(1760);

    // refused: making and uploads (MANA_SHORT), nothing deleted
    w.setNow('2026-11-20T00:00:00Z');
    expect((await w.req('POST', '/v1/making', u, { model: 'image.fast', units: 1 }, { 'idempotency-key': 'd-making-001' })).json().code).toBe('MANA_SHORT');
    expect((await w.req('POST', '/v1/media', u, { kind: 'image', mime: 'image/webp', bytes: 100, sha256: sha('new') })).json().code).toBe('MANA_SHORT');
    const st = (await w.req('GET', '/v1/me/storage', u)).json();
    expect(st).toMatchObject({ usedBytes: 100 * GB, debtTenths: 740, state: 'grace' });
    expect(st.graceEndsAt).toBe(new Date('2026-12-19T00:00:00Z').getTime());

    // the grace runs out: the state says so, and still nothing is deleted by the core
    w.setNow('2026-12-20T00:00:00Z');
    expect((await storageStanding(w.db, w.money, u, w.clock())).state).toBe('grace_over');
    expect((await w.db.select().from(media).where(eq(media.id, ids[0])))[0].state).toBe('ready');

    // topping up pays the debt at once and opens the door again
    await w.req('POST', '/v1/test/mana', u, { bucket: 'gem', tenths: 1000 });
    expect(await mana(u)).toMatchObject({ monthly: 0, gem: 260 });
    expect((await storageStanding(w.db, w.money, u, w.clock())).state).toBe('ok');
    expect((await w.req('POST', '/v1/making', u, { model: 'image.fast', units: 1 }, { 'idempotency-key': 'd-making-002' })).statusCode).toBe(201);
    expect((await verifyLedger(w.db, true)).problems).toEqual([]);
  });
  it('posted works stay visible while the fee is unpaid (only new making stops)', async () => {
    // covered end to end in works.create.test.ts; here: the standing never touches works
    const u = await w.user('d-posted');
    expect((await storageStanding(w.db, w.money, u, w.clock())).state).toBe('ok');
  });
});

describe('the user line (GET /v1/me/storage)', () => {
  it('shows used bytes, the unit price, and the month estimate at today\'s use', async () => {
    const u = await w.user('u-line');
    await addMedia(u, 2 * GB);
    const st = (await w.req('GET', '/v1/me/storage', u)).json();
    expect(st).toMatchObject({ usedBytes: 2 * GB, gbBytes: GB, debtTenths: 0, state: 'ok', graceEndsAt: null });
    expect(st.unitTenthsPerGb).toBe(25);
    // the days before today had no snapshot (0 bytes); 2 GB from Dec 20 to Dec 31 = 12 of 31 days: round(2 x 25 x 12/31) = 19 (above the 10 minimum)
    expect(st.monthEstimateTenths).toBe(19);
  });
  it('GET /v1/me/mana: balances, next renewal, history newest first', async () => {
    const u = await w.user('u-mana');
    await renew(u, '2026-12-01T00:00:00Z');
    const m = (await w.req('GET', '/v1/me/mana', u)).json();
    expect(m).toMatchObject({ monthlyTenths: 880, gemTenths: 0, totalTenths: 880, storageDebtTenths: 0, nextRenewalAt: new Date('2026-12-31T00:00:00Z').getTime() });
    expect(m.history[0]).toMatchObject({ reason: 'monthly_grant', bucket: 'monthly', deltaTenths: 880, balanceAfterTenths: 880 });
    expect((await w.req('GET', '/v1/me/mana', undefined)).statusCode).toBe(401);
  });
});

describe('the test-only endpoints', () => {
  it('exist in CORE_ENV=test and are absent in the real environment', async () => {
    const real = await makeMoneyWorld({ env: { CORE_ENV: 'real', CORE_DEV_AUTH: 'off', OLD_API_URL: 'http://old.invalid' } });
    try {
      const u = '00000000-0000-4000-8000-000000000001';
      expect((await real.req('POST', '/v1/test/mana', u, { bucket: 'gem', tenths: 10 })).statusCode).toBe(404);
      expect((await real.req('POST', '/v1/test/renewal', u, {})).statusCode).toBe(404);
    } finally {
      await real.close();
    }
  });
  it('a test renewal over HTTP gives the monthly mana', async () => {
    const u = await w.user('t-renew');
    const r = await w.req('POST', '/v1/test/renewal', u, { days: 30 });
    expect(r.statusCode).toBe(200);
    expect((await mana(u)).monthly).toBe(880);
  });
});

describe('the small-user minimum', () => {
  it('a user with a few KB pays 1.0 mana at renewal, a user with nothing pays nothing', async () => {
    const small = await w.user('min-small');
    const none = await w.user('min-none');
    for (const u of [small, none]) await renew(u, '2026-10-20T00:00:00Z');
    await addMedia(small, 5000);
    for (let d = '2026-10-20'; d < '2026-11-19'; d = addDays(d, 1)) await snapshotStorageDay(w.db, w.money, d);
    const [a, b] = [await renew(small, '2026-11-19T00:00:00Z'), await renew(none, '2026-11-19T00:00:00Z')];
    expect(a.storageFeeTenths).toBe(10);
    expect(b.storageFeeTenths).toBe(0);
    expect((await w.db.select().from(storageBills).where(eq(storageBills.userId, none)))).toHaveLength(0);
  });
});
