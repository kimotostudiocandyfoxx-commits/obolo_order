import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../config';
import { Database } from '../db/db';
import { LedgerService } from '../wallet/ledger.service';
import { PouchService } from './pouch.service';

/**
 * The ポーチ (client 2026-12-13) on a real Postgres with every migration applied: buying a work for sale takes 8 yen of the
 * buyer's pouch, gives the maker 8 yen of 売上 (Ledger B, paid by OBOLO), and the right to play it — once; never your
 * own, never a free one, never past the pouch, the junior-high month cap, or without the first yes; nothing at all under
 * 13, and a junior-high member sells only after a guardian's yes. 売上 are private. Skipped
 * without a database:
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/obolo npx vitest run src/pouch/pouch.pg.test.ts
 */
const URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!URL)('ポーチ (Postgres)', () => {
  let db: Database;
  let pouch: PouchService;
  const ledger = new LedgerService();
  const q = async <T = Record<string, unknown>>(s: ReturnType<typeof sql>) => ((await db.write.execute(s)) as unknown as { rows: T[] }).rows;
  const user = async (name: string, birthYear = 2006) => {
    const id = (await q<{ id: string }>(sql`INSERT INTO users (email, handle, display_name, onboarding_json) VALUES (${`${name}@pouch.test`}, ${`pouch_${name}`}, ${name}, ${JSON.stringify({ birthYear })}::jsonb) RETURNING id`))[0].id;
    await q(sql`INSERT INTO wallets (user_id) VALUES (${id}) ON CONFLICT DO NOTHING`);
    return id;
  };
  const charge = async (userId: string, yen: number) =>
    db.write.transaction((tx) => ledger.applyMana(tx, { userId, delta: yen, reason: 'demo_grant', idempotencyKey: `pouch-test-seed:${userId}:${yen}:${Math.random()}` }));
  const work = async (by: string, title: string, price: number, visibility = 'public') => {
    const id = (await q<{ id: string }>(sql`INSERT INTO planet_posts (user_id, planet, kind, url, title) VALUES (${by}, 'mars', 'film', 'https://x/f.mp4', ${title}) RETURNING id`))[0].id;
    await q(sql`INSERT INTO planet_work_meta (kind, work_id, user_id, planet, visibility, check_state, price_jpy) VALUES ('planet_post', ${id}, ${by}, 'mars', ${visibility}, 'ok', ${price})`);
    return id;
  };
  const wipe = async () => {
    const mine = sql`(SELECT id FROM users WHERE email LIKE '%@pouch.test')`;
    await db.write.execute(sql`DELETE FROM work_purchases WHERE buyer_id IN ${mine} OR maker_id IN ${mine}`);
    for (const t of ['pouch_state', 'earnings_ledger', 'mana_ledger', 'planet_work_meta', 'planet_posts', 'wallets']) await db.write.execute(sql`DELETE FROM ${sql.raw(t)} WHERE user_id IN ${mine}`);
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@pouch.test'`);
  };
  const code = async (p: Promise<unknown>) => {
    try {
      await p;
      return 'ok';
    } catch (e) {
      return (e as { response?: { error?: { code?: string } } }).response?.error?.code ?? (e instanceof Error ? e.message : String(e));
    }
  };
  let buyer = '';
  let maker = '';
  let kid = '';
  let child = '';
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    db = new Database({ DATABASE_URL: URL!, DB_POOL_MAX: 4 } as AppConfig);
    pouch = new PouchService(db, ledger, { POUCH: 'on', POUCH_FEE_BPS: 0 } as AppConfig);
    await wipe();
    buyer = await user('buyer');
    maker = await user('maker');
    kid = await user('kid', new Date().getFullYear() - 14);
    child = await user('child', new Date().getFullYear() - 11);
    ids.paid = await work(maker, 'ゆうやけの映画', 8);
    ids.paid2 = await work(maker, '二本目', 8);
    ids.free = await work(maker, 'ただの映画', 0);
    ids.mine = await work(buyer, '自分の', 8);
    ids.dachi = await work(maker, 'ダチだけ', 8, 'dachi');
    await charge(buyer, 88);
  });
  afterAll(async () => {
    await wipe();
    await db.close();
  });

  it('asks once, then one tap: 8 yen out of the pouch, 8 yen of 売上 to the maker, owned for good', async () => {
    expect(await code(pouch.buy(buyer, 'planet_post', ids.paid))).toBe('POUCH_CONFIRM');
    const r = await pouch.buy(buyer, 'planet_post', ids.paid, { confirm: true });
    expect(r).toEqual({ yen: 80, owned: true, repeat: false });
    // the second time: nothing taken
    expect(await pouch.buy(buyer, 'planet_post', ids.paid)).toEqual({ yen: 80, owned: true, repeat: true });
    // the yes is remembered: one tap for the next work
    expect((await pouch.buy(buyer, 'planet_post', ids.paid2)).yen).toBe(72);
    const [m] = await q<{ e: string }>(sql`SELECT earnings_balance_jpy::text AS e FROM wallets WHERE user_id = ${maker}`);
    expect(Number(m.e)).toBe(16);
    const rows = await q<{ source: string; delta_jpy: string }>(sql`SELECT source, delta_jpy::text FROM earnings_ledger WHERE user_id = ${maker} ORDER BY created_at`);
    expect(rows.map((x) => [x.source, Number(x.delta_jpy)])).toEqual([
      ['work_sale', 8],
      ['work_sale', 8],
    ]);
    const spent = await q<{ reason: string; delta: number }>(sql`SELECT reason, delta FROM mana_ledger WHERE user_id = ${buyer} AND reason = 'work_purchase'`);
    expect(spent.map((x) => x.delta)).toEqual([-8, -8]);
    expect((await pouch.owned(buyer, 'planet_post', [ids.paid, ids.free, ids.mine])).sort()).toEqual([ids.paid, ids.mine].sort());
  });

  it('never your own, never a free or dachi-only one', async () => {
    expect(await code(pouch.buy(buyer, 'planet_post', ids.mine))).toBe('POUCH_OWN');
    expect(await code(pouch.buy(buyer, 'planet_post', ids.free))).toBe('POUCH_NOT_FOR_SALE');
    expect(await code(pouch.buy(buyer, 'planet_post', ids.dachi))).toBe('NO_WORK');
  });

  it('not past the pouch; junior high, not past the month cap', async () => {
    const poor = await user('poor');
    await q(sql`INSERT INTO pouch_state (user_id, buy_confirmed_at) VALUES (${poor}, now())`);
    expect(await code(pouch.buy(poor, 'planet_post', ids.paid))).toBe('POUCH_SHORT');
    await charge(kid, 2000);
    await q(sql`INSERT INTO pouch_state (user_id, buy_confirmed_at) VALUES (${kid}, now())`);
    // client 2026-12-13: 888 yen in the member's own cycle over works AND making — 880 of mana already used for making
    await db.write.transaction((tx) => ledger.applyMana(tx, { userId: kid, delta: -880, reason: 'generation', idempotencyKey: `pouch-test-make:${kid}` }));
    const kv = await pouch.view(kid);
    expect(kv.monthLeftYen).toBe(8);
    // the cycle runs from the account's first day (no Eclipse): it ends within a month from now
    expect(new Date(kv.cycleEndsAt).getTime() - Date.now()).toBeLessThanOrEqual(31 * 86400_000);
    expect((await pouch.buy(kid, 'planet_post', ids.paid)).yen).toBe(1112);
    expect(await code(pouch.buy(kid, 'planet_post', ids.paid2))).toBe('POUCH_MONTH_CAP');
  });

  it("the maker's 売上 page is private and per work: sold and earned, this month and all time", async () => {
    const s = await pouch.sales(maker);
    const ours = s.works.filter((w) => w.workId === ids.paid || w.workId === ids.paid2);
    const paid = ours.find((w) => w.workId === ids.paid)!;
    expect(paid.title).toBe('ゆうやけの映画');
    expect(paid.sold).toBe(2);
    expect(paid.yen).toBe(16);
    expect(paid.monthSold).toBe(2);
    expect(ours.find((w) => w.workId === ids.paid2)!.sold).toBe(1);
    // the buyer's pouch view carries no one else's numbers
    const v = await pouch.view(buyer);
    expect(v.sales).toBe(0);
    expect(v.history.find((h) => h.kind === 'buy')?.yen).toBe(-8);
  });

  it('a maker can put only their own public work on sale', async () => {
    expect(await pouch.setPrice(maker, 'planet_post', ids.free, true)).toEqual({ price: 8 });
    expect(await code(pouch.setPrice(buyer, 'planet_post', ids.free, false))).toBe('NO_WORK');
    expect(await code(pouch.setPrice(maker, 'planet_post', ids.dachi, true))).toBe('POUCH_NOT_PUBLIC');
    expect(await pouch.setPrice(maker, 'planet_post', ids.free, false)).toEqual({ price: 0 });
  });

  it('under 13: no market — never buys, never sells, works for sale are 予告 only and never fly in on a trip', async () => {
    await charge(child, 88);
    expect((await pouch.view(child)).market).toBe('none');
    expect((await pouch.view(child)).canSell).toBe(false);
    expect(await code(pouch.buy(child, 'planet_post', ids.paid, { confirm: true }))).toBe('POUCH_NO_MARKET');
    const mine = await work(child, 'こどもの映画', 0);
    expect(await code(pouch.setPrice(child, 'planet_post', mine, true))).toBe('POUCH_NO_MARKET');
    const works: { id: string; kind: 'planet_post'; price?: number; owned?: boolean; noBuy?: boolean }[] = [
      { id: ids.paid, kind: 'planet_post' },
      { id: ids.free, kind: 'planet_post' },
    ];
    await pouch.decorate(child, works);
    expect(works[0]).toMatchObject({ price: 8, noBuy: true });
    expect(works[1]).toEqual({ id: ids.free, kind: 'planet_post' });
    const [lane] = await pouch.tripFilter(child, [works]);
    expect(lane.map((w) => w.id)).toEqual([ids.free]);
    // older members keep works for sale in their lanes
    const theirs: { id: string; kind: 'planet_post'; price?: number }[] = [{ id: ids.paid2, kind: 'planet_post' }];
    await pouch.decorate(buyer, theirs);
    expect((await pouch.tripFilter(buyer, [theirs]))[0]).toHaveLength(1);
  });

  it("junior high: buys within the cap, but sells only after a guardian's yes", async () => {
    const v = await pouch.view(kid);
    expect(v.market).toBe('junior');
    expect(v.guardianConsent).toBe(false);
    expect(v.canSell).toBe(false);
    const mine = await work(kid, '中学生の映画', 0);
    expect(await code(pouch.setPrice(kid, 'planet_post', mine, true))).toBe('POUCH_NEED_CONSENT');
    // making it free again needs no yes
    expect(await pouch.setPrice(kid, 'planet_post', mine, false)).toEqual({ price: 0 });
    await q(sql`UPDATE pouch_state SET guardian_consent_at = now() WHERE user_id = ${kid}`);
    expect((await pouch.view(kid)).canSell).toBe(true);
    expect(await pouch.setPrice(kid, 'planet_post', mine, true)).toEqual({ price: 8 });
    // the older market: no cap, may sell
    const b = await pouch.view(buyer);
    expect(b.market).toBe('open');
    expect(b.monthLeftYen).toBeNull();
    expect(b.canSell).toBe(true);
  });

  it('off for this member: nothing for sale shows, nothing can be bought', async () => {
    const off = new PouchService(db, ledger, { POUCH: 'off', POUCH_FEE_BPS: 0 } as AppConfig);
    expect(await code(off.buy(buyer, 'planet_post', ids.paid2))).toBe('POUCH_OFF');
    const works = [{ id: ids.paid, kind: 'planet_post' as const }];
    await off.decorate(buyer, works);
    expect(works[0]).toEqual({ id: ids.paid, kind: 'planet_post' });
    await pouch.decorate(buyer, works);
    expect(works[0]).toMatchObject({ price: 8, owned: true });
  });
});
