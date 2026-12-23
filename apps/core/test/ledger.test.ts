import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CoreError } from '../src/errors';
import { postSale, postSellerLeavesRefund } from '../src/money/earnings';
import { verifyChain, verifyLedger, runNightlyLedgerCheck } from '../src/money/check';
import { balanceOfAccount, platformAcct, postTx, userAcct } from '../src/money/ledger';
import { balancesOf, expireMonthly, grantMana, refundSpend, spendMana, splitSpend } from '../src/money/mana';
import { events } from '../src/db/schema';
import { eq } from 'drizzle-orm';
import { makeMoneyWorld, type MoneyWorld } from './moneySetup';

let w: MoneyWorld;
beforeAll(async () => void (w = await makeMoneyWorld()));
afterAll(async () => void (await w.close()));

const grant = (userId: string, bucket: 'monthly' | 'gem', tenths: number, key: string) => grantMana(w.db, w.ctx(), { userId, bucket, tenths, reason: bucket === 'monthly' ? 'monthly_grant' : 'gem_purchase', key });
const spend = (userId: string, tenths: number, key: string, purpose: 'making' | 'storage' | 'work_purchase' = 'making', upTo = false) =>
  spendMana(w.db, w.ctx(), { userId, tenths, purpose, reason: purpose === 'work_purchase' ? 'work_purchase' : 'making', key, upTo });
const expectCode = async (p: Promise<unknown>, code: string) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e, code).toBeInstanceOf(CoreError);
  expect((e as CoreError).code).toBe(code);
};
const ok = async () => {
  const r = await verifyLedger(w.db, true);
  expect(r.problems).toEqual([]);
  expect(r.ok).toBe(true);
};

describe('buckets and spend order', () => {
  it('monthly is spent first, then gem; each step is one all-or-nothing transaction', async () => {
    const u = await w.user('l-order');
    await grant(u, 'monthly', 880, 'g1-order');
    await grant(u, 'gem', 500, 'g2-order');
    const a = await spend(u, 300, 'order-1');
    expect([a.fromMonthly, a.fromGem]).toEqual([300, 0]);
    const b = await spend(u, 700, 'order-2'); // 580 monthly left, then 120 from gem
    expect([b.fromMonthly, b.fromGem]).toEqual([580, 120]);
    expect(await balancesOf(w.db, u)).toMatchObject({ monthly: 0, gem: 380 });
    await ok();
  });
  it('a spend that cannot be covered writes nothing and leaves the balances alone (MANA_SHORT)', async () => {
    const u = await w.user('l-short');
    await grant(u, 'monthly', 50, 'g-short');
    await expectCode(spend(u, 51, 'short-1'), 'MANA_SHORT');
    expect(await balancesOf(w.db, u)).toMatchObject({ monthly: 50, gem: 0 });
    // the same key may be tried again after top-up: the failed try left no record
    await grant(u, 'gem', 1, 'g-short2');
    expect((await spend(u, 51, 'short-1')).fromGem).toBe(1);
    await ok();
  });
  it('MONTHLY_MANA_BUYS_WORKS=off: a work purchase can only use gem mana', () => {
    expect(splitSpend({ monthly: 500, gem: 80 }, 80, 'work_purchase', false)).toMatchObject({ monthly: 0, gem: 80, short: 0 });
    expect(splitSpend({ monthly: 500, gem: 30 }, 80, 'work_purchase', false)).toMatchObject({ monthly: 0, gem: 30, short: 50 });
    expect(splitSpend({ monthly: 500, gem: 80 }, 80, 'work_purchase', true)).toMatchObject({ monthly: 80, gem: 0, short: 0 });
    expect(splitSpend({ monthly: 500, gem: 80 }, 80, 'making', false)).toMatchObject({ monthly: 80, gem: 0, short: 0 }); // the switch is for buying works only
  });
  it('amounts must be positive whole tenths', async () => {
    const u = await w.user('l-amt');
    await expectCode(spend(u, 0, 'amt-1'), 'BAD_REQUEST');
    await expectCode(spend(u, -3, 'amt-2'), 'BAD_REQUEST');
    await expectCode(spend(u, 1.5, 'amt-3'), 'BAD_REQUEST');
    await expectCode(grant(u, 'gem', 0, 'amt-4'), 'BAD_REQUEST');
  });
  it('expiry: the monthly bucket goes to zero at renewal; gems stay', async () => {
    const u = await w.user('l-expire');
    await grant(u, 'monthly', 400, 'es-g1');
    await grant(u, 'gem', 100, 'es-g2');
    expect(await expireMonthly(w.db, w.ctx(), { userId: u, key: 'e-x1' })).toBe(400);
    expect(await expireMonthly(w.db, w.ctx(), { userId: u, key: 'e-x1' })).toBe(400); // replay answers the same
    expect(await expireMonthly(w.db, w.ctx(), { userId: u, key: 'e-x2' })).toBe(0); // nothing left
    expect(await balancesOf(w.db, u)).toMatchObject({ monthly: 0, gem: 100 });
    await ok();
  });
});

describe('idempotency', () => {
  it('the same key never posts twice: a replay returns the first result', async () => {
    const u = await w.user('i-replay');
    await grant(u, 'gem', 1000, 'i-g');
    const a = await spend(u, 100, 'i-1');
    const b = await spend(u, 100, 'i-1');
    expect(a.replayed).toBe(false);
    expect(b.replayed).toBe(true);
    expect(b.txId).toBe(a.txId);
    expect((await balancesOf(w.db, u)).gem).toBe(900);
    const g2 = await grant(u, 'gem', 1000, 'i-g');
    expect(g2.replayed).toBe(true);
    expect((await balancesOf(w.db, u)).gem).toBe(900);
  });
  it('the same key with a different request is an error, not a silent success', async () => {
    const u = await w.user('i-conflict');
    await grant(u, 'gem', 1000, 'ic-g');
    await spend(u, 100, 'ic-1');
    await expectCode(spend(u, 200, 'ic-1'), 'IDEMPOTENCY_CONFLICT');
    await expectCode(grant(u, 'gem', 999, 'ic-g'), 'IDEMPOTENCY_CONFLICT');
  });
  it('a refund goes back to the buckets the spend came from, once', async () => {
    const u = await w.user('i-refund');
    await grant(u, 'monthly', 30, 'ir-g1');
    await grant(u, 'gem', 100, 'ir-g2');
    const s = await spend(u, 80, 'ir-s');
    expect([s.fromMonthly, s.fromGem]).toEqual([30, 50]);
    const r1 = await refundSpend(w.db, w.ctx(), { userId: u, fromMonthly: 30, fromGem: 50, reason: 'making_refund', key: 'ir-r' });
    const r2 = await refundSpend(w.db, w.ctx(), { userId: u, fromMonthly: 30, fromGem: 50, reason: 'making_refund', key: 'ir-r' });
    expect(r2.replayed).toBe(true);
    expect(r2.txId).toBe(r1.txId);
    expect(await balancesOf(w.db, u)).toMatchObject({ monthly: 30, gem: 100 });
    await ok();
  });
});

describe('double spend (concurrency)', () => {
  it('two spends of the whole balance at once: exactly one succeeds, the balance is 0, never negative', async () => {
    const u = await w.user('c-double');
    await grant(u, 'gem', 100, 'c-g');
    const rs = await Promise.allSettled([spend(u, 100, 'c-a'), spend(u, 100, 'c-b')]);
    expect(rs.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rej = rs.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect((rej.reason as CoreError).code).toBe('MANA_SHORT');
    expect(await balancesOf(w.db, u)).toMatchObject({ monthly: 0, gem: 0 });
    await ok();
  });
  it('twenty parallel spends of 1 mana against 7: exactly seven succeed', async () => {
    const u = await w.user('c-many');
    await grant(u, 'monthly', 70, 'cm-g');
    const rs = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => spend(u, 10, `cm-${i}`)));
    expect(rs.filter((r) => r.status === 'fulfilled')).toHaveLength(7);
    expect((await balancesOf(w.db, u)).monthly).toBe(0);
    await ok();
  });
  it('the same key sent twice at once spends once', async () => {
    const u = await w.user('c-same');
    await grant(u, 'gem', 500, 'cs-g');
    const rs = await Promise.all([spend(u, 100, 'cs-k'), spend(u, 100, 'cs-k'), spend(u, 100, 'cs-k')]);
    expect(new Set(rs.map((r) => r.txId)).size).toBe(1);
    expect(rs.filter((r) => !r.replayed)).toHaveLength(1);
    expect((await balancesOf(w.db, u)).gem).toBe(400);
    await ok();
  });
  it('two users spending at once do not disturb each other', async () => {
    const [a, b] = [await w.user('c-ua'), await w.user('c-ub')];
    await grant(a, 'gem', 100, 'cu-ga');
    await grant(b, 'gem', 100, 'cu-gb');
    await Promise.all([spend(a, 100, 'cu-a'), spend(b, 40, 'cu-b')]);
    expect(await balancesOf(w.db, a)).toMatchObject({ monthly: 0, gem: 0 });
    expect(await balancesOf(w.db, b)).toMatchObject({ monthly: 0, gem: 60 });
    await ok();
  });
});

describe('append-only and the hash chain', () => {
  it('UPDATE, DELETE and TRUNCATE on the ledger are refused by the database', async () => {
    const u = await w.user('a-only');
    await grant(u, 'gem', 10, 'ao-g');
    await expect(w.sql.query(`UPDATE ledger_entries SET delta = 99`)).rejects.toThrow(/append-only/);
    await expect(w.sql.query(`DELETE FROM ledger_entries`)).rejects.toThrow(/append-only/);
    await expect(w.sql.query(`UPDATE ledger_txs SET reason = 'refund'`)).rejects.toThrow(/append-only/);
    await expect(w.sql.query(`DELETE FROM ledger_txs`)).rejects.toThrow(/append-only/);
    await expect(w.sql.query(`TRUNCATE ledger_entries`)).rejects.toThrow(/append-only/);
  });
  it('an account can never go below zero at the database either (user accounts), the platform issuer may', async () => {
    const u = await w.user('a-neg');
    await grant(u, 'gem', 10, 'an-g');
    await expect(w.sql.query(`UPDATE accounts SET balance = -1 WHERE user_id = $1 AND type = 'mana_gem'`, [u])).rejects.toThrow();
    expect(await balanceOfAccount(w.db, platformAcct('platform_mana_issuer'))).toBeLessThan(0);
  });
  it('tampering (a forged entry made with the guard switched off) is found by the check', async () => {
    const forged = await makeMoneyWorld();
    try {
      const u = await forged.user('t-user');
      await grantMana(forged.db, forged.ctx(), { userId: u, bucket: 'gem', tenths: 100, reason: 'gem_purchase', key: 't-g' });
      expect((await verifyLedger(forged.db, true)).ok).toBe(true);
      await forged.sql.exec(`ALTER TABLE ledger_entries DISABLE TRIGGER ledger_entries_append_only`);
      await forged.sql.exec(`UPDATE ledger_entries SET delta = delta + 5, balance_after = balance_after + 5 WHERE delta > 0`);
      const r = await verifyLedger(forged.db, true);
      expect(r.ok).toBe(false);
      expect(r.problems.map((p) => p.kind)).toEqual(expect.arrayContaining(['hash_mismatch']));
      // the nightly job reports it: an ERROR log line (alert filter) and an events row
      const lines: { obj: object; msg: string }[] = [];
      const nightly = await runNightlyLedgerCheck(forged.db, { test: true, now: forged.clock(), log: { error: (obj, msg) => lines.push({ obj, msg }) } });
      expect(nightly.ok).toBe(false);
      expect(lines.map((l) => l.msg)).toEqual(['ledger.check_failed']);
      expect((await forged.db.select().from(events).where(eq(events.type, 'ledger.check_failed'))).length).toBe(1);
    } finally {
      await forged.close();
    }
  });
  it('verifyChain finds a gap, a broken link, a wrong balance and a stale account', () => {
    const row = (seq: number, prevHash: string, hash: string, delta = 5, balanceAfter = 5 * seq) => ({ seq, delta, balanceAfter, prevHash, hash, txKey: 'k', reason: 'making', unit: 'mana_tenths', createdAt: new Date(0) });
    const kinds = verifyChain('acc', [row(2, 'x', 'y')], { balance: 0, seq: 0, lastHash: '' }).map((p) => p.kind);
    expect(kinds).toEqual(expect.arrayContaining(['seq_gap', 'link_broken', 'hash_mismatch', 'account_mismatch']));
  });
  it('a wrong test flag is a problem (a real database must hold no test money)', async () => {
    expect((await verifyLedger(w.db, false)).problems.some((p) => p.kind === 'test_flag')).toBe(true);
    expect((await verifyLedger(w.db, true)).problems).toEqual([]);
  });
  it('the nightly check writes an event: ledger.check when fine', async () => {
    const r = await runNightlyLedgerCheck(w.db, { test: true, now: w.clock() });
    expect(r.ok).toBe(true);
    const ev = await w.db.select().from(events).where(eq(events.type, 'ledger.check'));
    expect(ev.length).toBeGreaterThan(0);
    expect(ev[0].data).toMatchObject({ ok: true });
  });
});

describe('ledger shape rules', () => {
  it('a transaction that does not sum to zero per unit is refused', async () => {
    const u = await w.user('s-sum');
    await expect(
      postTx(w.db, { key: 's-bad', fingerprint: 'x', reason: 'test_grant', userId: u, test: true, now: w.clock(), accounts: [userAcct(u, 'mana_gem'), platformAcct('platform_mana_issuer')], plan: () => [{ account: userAcct(u, 'mana_gem'), delta: 5 }, { account: platformAcct('platform_mana_issuer'), delta: -4 }] }),
    ).rejects.toThrow(/sum to zero/);
  });
  it('mana and yen never mix in one account type, and a platform account has no user', async () => {
    const u = await w.user('s-types');
    await expect(w.sql.query(`INSERT INTO accounts (id, user_id, type, unit, test) VALUES (gen_random_uuid(), $1, 'mana_gem', 'yen_hundredths', true)`, [u])).rejects.toThrow();
    await expect(w.sql.query(`INSERT INTO accounts (id, user_id, type, unit, test) VALUES (gen_random_uuid(), $1, 'platform_mana_sink', 'mana_tenths', true)`, [u])).rejects.toThrow();
    await expect(w.sql.query(`INSERT INTO accounts (id, user_id, type, unit, allow_negative, test) VALUES (gen_random_uuid(), $1, 'mana_gem', 'mana_tenths', true, true)`, [u])).rejects.toThrow();
  });
  it('the ledger never moves mana between users: every mana transaction touches the platform', async () => {
    const r = await w.sql.query<{ tx_id: string }>(`
      SELECT e.tx_id FROM ledger_entries e JOIN accounts a ON a.id = e.account_id
      WHERE e.unit = 'mana_tenths' GROUP BY e.tx_id HAVING bool_and(a.user_id IS NOT NULL)`);
    expect(r.rows).toEqual([]);
  });
});

describe('earnings: sale, seller leaves', () => {
  it('a sale: buyer -8.0 mana, seller +7.36 yen, platform +0.64 yen; each unit sums to zero; the check passes', async () => {
    const [buyer, seller] = [await w.user('e-buyer'), await w.user('e-seller')];
    await grant(buyer, 'monthly', 50, 'sl-g1');
    await grant(buyer, 'gem', 100, 'sl-g2');
    const s = await postSale(w.db, w.ctx(), { buyerId: buyer, sellerId: seller, workId: '00000000-0000-4000-8000-000000000001', priceYen: 8, key: 'sale-1' });
    expect([s.fromMonthly, s.fromGem]).toEqual([50, 30]); // monthly first
    expect(await balanceOfAccount(w.db, userAcct(seller, 'earnings'))).toBe(736);
    expect(await balanceOfAccount(w.db, platformAcct('platform_yen_fee'))).toBe(64);
    expect(await balanceOfAccount(w.db, platformAcct('platform_yen_clearing'))).toBe(-800);
    expect(await balanceOfAccount(w.db, platformAcct('platform_mana_sink'))).toBeGreaterThanOrEqual(80);
    const replay = await postSale(w.db, w.ctx(), { buyerId: buyer, sellerId: seller, workId: '00000000-0000-4000-8000-000000000001', priceYen: 8, key: 'sale-1' });
    expect(replay.replayed).toBe(true);
    expect(await balanceOfAccount(w.db, userAcct(seller, 'earnings'))).toBe(736);
    await ok();
  });
  it('the buyer cannot pay more than he has; the seller is credited nothing then', async () => {
    const [buyer, seller] = [await w.user('e-poor'), await w.user('e-seller2')];
    await grant(buyer, 'gem', 79, 'ep-g');
    await expectCode(postSale(w.db, w.ctx(), { buyerId: buyer, sellerId: seller, workId: '00000000-0000-4000-8000-000000000002', priceYen: 8, key: 'sale-poor' }), 'MANA_SHORT');
    expect(await balanceOfAccount(w.db, userAcct(seller, 'earnings'))).toBe(0);
    await ok();
  });
  it('monthly mana cannot buy a work when MONTHLY_MANA_BUYS_WORKS=off', async () => {
    const off = await makeMoneyWorld({ env: { MONTHLY_MANA_BUYS_WORKS: 'off' } });
    try {
      const [buyer, seller] = [await off.user('o-buyer'), await off.user('o-seller')];
      await grantMana(off.db, off.ctx(), { userId: buyer, bucket: 'monthly', tenths: 880, reason: 'monthly_grant', key: 'o-g1' });
      await expectCode(postSale(off.db, off.ctx(), { buyerId: buyer, sellerId: seller, workId: '00000000-0000-4000-8000-000000000003', priceYen: 8, key: 'o-s1' }), 'MANA_SHORT');
      await grantMana(off.db, off.ctx(), { userId: buyer, bucket: 'gem', tenths: 80, reason: 'gem_purchase', key: 'o-g2' });
      const s = await postSale(off.db, off.ctx(), { buyerId: buyer, sellerId: seller, workId: '00000000-0000-4000-8000-000000000003', priceYen: 8, key: 'o-s2' });
      expect([s.fromMonthly, s.fromGem]).toEqual([0, 80]);
      expect((await verifyLedger(off.db, true)).problems).toEqual([]);
    } finally {
      await off.close();
    }
  });
  it('seller leaves: the buyer gets the full 8.0 mana back, the seller loses 7.36, the platform reverses 0.64; the check passes', async () => {
    const [buyer, seller] = [await w.user('l-buyer'), await w.user('l-seller')];
    await grant(buyer, 'monthly', 20, 'l-g1');
    await grant(buyer, 'gem', 100, 'l-g2');
    const s = await postSale(w.db, w.ctx(), { buyerId: buyer, sellerId: seller, workId: '00000000-0000-4000-8000-000000000004', priceYen: 8, key: 'l-sale' });
    const feeBefore = await balanceOfAccount(w.db, platformAcct('platform_yen_fee'));
    const after = await balancesOf(w.db, buyer);
    expect(after).toMatchObject({ monthly: 0, gem: 40 });
    const r = await postSellerLeavesRefund(w.db, w.ctx(), { purchaseId: '00000000-0000-4000-8000-0000000000a4', buyerId: buyer, sellerId: seller, fromMonthly: s.fromMonthly, fromGem: s.fromGem, priceYen: 8 });
    expect(r.replayed).toBe(false);
    expect(await balancesOf(w.db, buyer)).toMatchObject({ monthly: 20, gem: 100 });
    expect(await balanceOfAccount(w.db, userAcct(seller, 'earnings'))).toBe(0);
    expect(await balanceOfAccount(w.db, platformAcct('platform_yen_fee'))).toBe(feeBefore - 64);
    await ok();
  });
  it('seller leaves with too little unpaid earnings: the ledger refuses (NOT_ENOUGH_BALANCE), the planner decides who is refunded', async () => {
    const [buyer, seller] = [await w.user('l2-buyer'), await w.user('l2-seller')];
    await grant(buyer, 'gem', 100, 'l2-g');
    const s = await postSale(w.db, w.ctx(), { buyerId: buyer, sellerId: seller, workId: '00000000-0000-4000-8000-000000000005', priceYen: 8, key: 'l2-sale' });
    // pretend 5 yen of it was paid out before: the earnings balance cannot cover the 7.36 reversal
    await w.db.transaction(async (tx) => {
      await postTx(tx, { key: 'l2-payout', fingerprint: 'p', reason: 'payout', userId: seller, test: true, now: w.clock(), accounts: [userAcct(seller, 'earnings'), platformAcct('platform_yen_clearing')], plan: () => [{ account: userAcct(seller, 'earnings'), delta: -500 }, { account: platformAcct('platform_yen_clearing'), delta: 500 }] });
    });
    await expectCode(postSellerLeavesRefund(w.db, w.ctx(), { purchaseId: '00000000-0000-4000-8000-0000000000a5', buyerId: buyer, sellerId: seller, fromMonthly: s.fromMonthly, fromGem: s.fromGem, priceYen: 8 }), 'NOT_ENOUGH_BALANCE');
    expect((await balancesOf(w.db, buyer)).gem).toBe(20); // nothing was refunded
    await ok();
  });
});

describe('property-style: random operations keep every invariant', () => {
  // small seeded generator so a failure is repeatable
  const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  it.each([1, 2, 3])('seed %i: 60 random grants, spends, refunds and sales; the check is clean and nothing is negative', async (seed) => {
    const r = rng(seed);
    const world = await makeMoneyWorld();
    try {
      const us = [await world.user(`p-a${seed}`), await world.user(`p-b${seed}`), await world.user(`p-c${seed}`)];
      const spent: { u: string; m: number; g: number; key: string; refunded: boolean }[] = [];
      for (let i = 0; i < 60; i++) {
        const u = us[Math.floor(r() * 3)];
        const op = Math.floor(r() * 6);
        const amt = 1 + Math.floor(r() * 120);
        try {
          if (op === 0) await grantMana(world.db, world.ctx(), { userId: u, bucket: 'monthly', tenths: amt, reason: 'monthly_grant', key: `p${seed}-${i}` });
          else if (op === 1) await grantMana(world.db, world.ctx(), { userId: u, bucket: 'gem', tenths: amt, reason: 'gem_purchase', key: `p${seed}-${i}` });
          else if (op === 2 || op === 3) {
            const s = await spendMana(world.db, world.ctx(), { userId: u, tenths: amt, purpose: 'making', reason: 'making', key: `p${seed}-${i}` });
            spent.push({ u, m: s.fromMonthly, g: s.fromGem, key: `p${seed}-${i}`, refunded: false });
          } else if (op === 4) {
            const f = spent.find((x) => !x.refunded);
            if (f) {
              await refundSpend(world.db, world.ctx(), { userId: f.u, fromMonthly: f.m, fromGem: f.g, reason: 'making_refund', key: `rf-${f.key}` });
              f.refunded = true;
            }
          } else await postSale(world.db, world.ctx(), { buyerId: u, sellerId: us[(us.indexOf(u) + 1) % 3], workId: '00000000-0000-4000-8000-0000000000ff', priceYen: 8, key: `p${seed}-${i}` });
        } catch (e) {
          if (!(e instanceof CoreError) || e.code !== 'MANA_SHORT') throw e; // a refused spend is allowed; anything else is a bug
        }
        if (i % 15 === 14) expect((await verifyLedger(world.db, true)).problems).toEqual([]);
      }
      const rep = await verifyLedger(world.db, true);
      expect(rep.problems).toEqual([]);
      for (const u of us) {
        const b = await balancesOf(world.db, u);
        expect(b.monthly).toBeGreaterThanOrEqual(0);
        expect(b.gem).toBeGreaterThanOrEqual(0);
      }
    } finally {
      await world.close();
    }
  });
});
