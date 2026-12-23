import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { CoreError } from '../src/errors';
import { verifyLedger } from '../src/money/check';
import { balancesOf, grantMana, manaHistory, totalOf, type Balances } from '../src/money/mana';
import { splitCharge, placeHold, finishHold, heldTotal, releaseStaleHolds, openHolds } from '../src/money/wallet';
import { manaCharges, manaHolds } from '../src/db/schema-money';
import { makeMoneyWorld, type MoneyWorld } from './moneySetup';

let w: MoneyWorld;
beforeAll(async () => void (w = await makeMoneyWorld()));
afterAll(async () => void (await w.close()));
const RULE = { feeBps: 0, marginBps: 800 };
const grant = (userId: string, bucket: 'monthly' | 'gem' | 'gift' | 'operator', tenths: number, key: string) =>
  grantMana(w.db, w.ctx(), { userId, bucket, tenths, reason: bucket === 'gift' ? 'invite_gift' : bucket === 'operator' ? 'operator_grant' : bucket === 'monthly' ? 'monthly_grant' : 'gem_purchase', key });
const hold = (userId: string, max: number, key: string, purpose = 'bati_talk') => placeHold(w.db, w.ctx(), { userId, purpose, holdKey: key, maxTenths: max });
const fin = (holdId: string, costYen: number, delivered = true) => finishHold(w.db, w.ctx(), { holdId, costMicroYen: Math.round(costYen * 1e6), delivered, rule: RULE });
const bal = async (u: string): Promise<Balances> => balancesOf(w.db, u);
const code = async (p: Promise<unknown>) => ((await p.then(() => null, (e: unknown) => e)) as CoreError | null)?.code;
const clean = async () => expect((await verifyLedger(w.db, true)).problems).toEqual([]);

describe('four buckets, one spend order', () => {
  it('operator first, then monthly, then gift, then gem', async () => {
    const u = await w.user('w-order');
    await grant(u, 'gem', 100, 'o-gem');
    await grant(u, 'gift', 100, 'o-gift');
    await grant(u, 'operator', 100, 'o-op');
    const { hold: h } = await hold(u, 250, 'o-h1');
    expect(h.taken).toEqual({ operator: 100, monthly: 0, gift: 100, gem: 50 });
    expect(await bal(u)).toMatchObject({ operator: 0, gift: 0, gem: 50 });
    await clean();
  });
  it('splitCharge takes the charge from the free buckets first and gives the rest back to the buckets it came from', () => {
    expect(splitCharge({ operator: 100, monthly: 0, gift: 100, gem: 50 }, 130)).toEqual({ pay: { operator: 100, monthly: 0, gift: 30, gem: 0 }, back: { operator: 0, monthly: 0, gift: 70, gem: 50 } });
  });
});

describe('hold -> settle at actual cost x 1.08, capped', () => {
  it('reserves the maximum, charges actual x 1.08 (in tenths, rounded up), returns the rest; the audit row has the yen', async () => {
    const u = await w.user('w-settle');
    await grant(u, 'gift', 880, 'ws-gift');
    const { hold: h } = await hold(u, 800, 'ws-h');
    expect(await bal(u)).toMatchObject({ gift: 80 });
    expect(await heldTotal(w.db, u)).toBe(800);
    const r = await fin(h.id, 5.2); // 5.2 yen x 1.08 = 5.616 -> 5.7 mana
    expect([r.chargedTenths, r.capped, r.absorbedMicroYen]).toEqual([57, false, 0]);
    expect(await bal(u)).toMatchObject({ gift: 880 - 57 });
    expect(await heldTotal(w.db, u)).toBe(0);
    const [c] = await w.db.select().from(manaCharges).where(eq(manaCharges.holdId, h.id));
    expect(c).toMatchObject({ costMicroYen: 5_200_000, chargedTenths: 57, uncappedTenths: 57, feeBps: 0, marginBps: 800, capped: false, purpose: 'bati_talk' });
    await clean();
  });
  it('the charge never exceeds the maximum: the operator absorbs the rest and it is recorded', async () => {
    const u = await w.user('w-cap');
    await grant(u, 'gem', 1000, 'wc-gem');
    const { hold: h } = await hold(u, 120, 'wc-h'); // 12.0 mana = 11.11 yen of cost
    const r = await fin(h.id, 20);
    expect([r.chargedTenths, r.uncappedTenths, r.capped]).toEqual([120, 216, true]);
    expect(r.absorbedMicroYen).toBeGreaterThan(8_800_000);
    expect(await bal(u)).toMatchObject({ gem: 880 });
    await clean();
  });
  it('a failed job: the whole hold goes back, the provider cost is recorded as absorbed', async () => {
    const u = await w.user('w-fail');
    await grant(u, 'operator', 300, 'wf-op');
    await grant(u, 'gem', 300, 'wf-gem');
    const { hold: h } = await hold(u, 400, 'wf-h');
    const r = await fin(h.id, 3, false);
    expect([r.chargedTenths, r.absorbedMicroYen]).toEqual([0, 3_000_000]);
    expect(await bal(u)).toMatchObject({ operator: 300, gem: 300 });
    expect((await w.db.select().from(manaHolds).where(eq(manaHolds.id, h.id)))[0].state).toBe('released');
    await clean();
  });
  it('tiny costs are exact: 0.04 yen of chat is 0.1 mana, zero cost is free', async () => {
    const u = await w.user('w-tiny');
    await grant(u, 'gem', 100, 'wt-gem');
    const a = await hold(u, 20, 'wt-a');
    expect((await fin(a.hold.id, 0.04)).chargedTenths).toBe(1);
    const b = await hold(u, 20, 'wt-b');
    expect((await fin(b.hold.id, 0)).chargedTenths).toBe(0);
    expect(await bal(u)).toMatchObject({ gem: 99 });
    await clean();
  });
  it('idempotent: the same hold key places one hold; finishing twice charges once', async () => {
    const u = await w.user('w-idem');
    await grant(u, 'gem', 500, 'wi-gem');
    const a = await hold(u, 100, 'wi-h');
    const b = await hold(u, 100, 'wi-h');
    expect([a.replayed, b.replayed, a.hold.id === b.hold.id]).toEqual([false, true, true]);
    expect(await bal(u)).toMatchObject({ gem: 400 });
    await fin(a.hold.id, 2);
    const again = await fin(a.hold.id, 2);
    expect(again.replayed).toBe(true);
    expect(await bal(u)).toMatchObject({ gem: 500 - 22 });
    expect(await code(hold(u, 99, 'wi-h'))).toBe('IDEMPOTENCY_CONFLICT');
    await clean();
  });
  it('never negative: a hold the buckets cannot cover is refused and writes nothing; holds reserve, so a second hold cannot spend the same mana', async () => {
    const u = await w.user('w-short');
    await grant(u, 'gem', 150, 'wsh-gem');
    await hold(u, 100, 'wsh-1');
    expect(await code(hold(u, 100, 'wsh-2'))).toBe('MANA_SHORT');
    expect(await bal(u)).toMatchObject({ gem: 50 });
    expect(await openHolds(w.db, u)).toHaveLength(1);
    await clean();
  });
  it('two holds at once for the whole balance: exactly one wins', async () => {
    const u = await w.user('w-race');
    await grant(u, 'gem', 100, 'wr-gem');
    const rs = await Promise.allSettled([hold(u, 100, 'wr-a'), hold(u, 100, 'wr-b')]);
    expect(rs.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(totalOf(await bal(u))).toBe(0);
    await clean();
  });
  it('a hold nobody finished is given back in full after the deadline', async () => {
    const u = await w.user('w-stale');
    await grant(u, 'gem', 100, 'wst-gem');
    await hold(u, 100, 'wst-h', 'avatar_figure');
    expect(await releaseStaleHolds(w.db, w.ctx(), { rule: RULE, olderThan: new Date(w.clock().getTime() - 3600_000) })).toBe(0);
    w.advance(2 * 3600_000);
    expect(await releaseStaleHolds(w.db, w.ctx(), { rule: RULE, olderThan: new Date(w.clock().getTime() - 3600_000), userId: u })).toBe(1);
    expect(await bal(u)).toMatchObject({ gem: 100 });
    await clean();
  });
  it('history: a hold is not shown, a settle shows what was CHARGED with its purpose', async () => {
    const u = await w.user('w-hist');
    await grant(u, 'gift', 880, 'wh-gift');
    const { hold: h } = await hold(u, 800, 'wh-h', 'avatar_figure');
    w.advance(60_000);
    await fin(h.id, 5);
    const rows = await manaHistory(w.db, u, 10);
    expect(rows.map((r) => [r.reason, r.delta, r.purpose])).toEqual([['settle', -54, 'avatar_figure'], ['invite_gift', 880, undefined]]);
  });
});
