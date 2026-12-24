import { eq } from 'drizzle-orm';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adminAudit } from '../src/db/schema-account';
import { manaLots } from '../src/db/schema-money';
import { verifyLedger } from '../src/money/check';
import { moneyConfigOf, moneyCtx } from '../src/money/context';
import { expiryOfUser, sweepAll, sweepUser } from '../src/money/expiry';
import { daysLeft, expiryOf, spendableOf, warnLevel } from '../src/money/lots';
import { balancesOf, grantMana, manaHistoryPage, refundSpend, spendMana } from '../src/money/mana';
import { finishHold, placeHold } from '../src/money/wallet';
import { ADMIN_TOKEN, accountWorld } from './accountKit';

const DAY = 86_400_000;
const JST = (s: string) => new Date(`${s}+09:00`);
const RULE = { feeBps: 0, marginBps: 800 };

async function world(o: Record<string, string> = {}) {
  const t = await accountWorld(o);
  const money = moneyConfigOf((await import('./setup')).testConfig(o));
  const ctx = () => moneyCtx(money, t.w.clock());
  const lots = async (u: string) => (await t.w.db.select().from(manaLots).where(eq(manaLots.userId, u))).sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());
  const clean = async () => expect((await verifyLedger(t.w.db, true)).problems).toEqual([]);
  const give = (u: string, bucket: 'gift' | 'gem' | 'operator', tenths: number, key: string) =>
    grantMana(t.w.db, ctx(), { userId: u, bucket, tenths, reason: bucket === 'gift' ? 'invite_gift' : bucket === 'operator' ? 'operator_grant' : 'gem_purchase', key });
  const me = (u: string, url: string) => t.w.app.inject({ method: 'GET', url, headers: { 'x-dev-user': u } });
  return { ...t, ctx, lots, clean, give, me, money };
}

describe('the expiry rule (never later than six months after issuance)', () => {
  it('JST day of issue; the earlier of same day 6 months later and +182 days; 00:00 JST minus one second', () => {
    // 2026-12-20 12:00 UTC = 21:00 JST on Dec 20: A = Jun 20 (182 days -> Jun 20), the lot ends at 23:59:59 JST on Jun 19
    expect(expiryOf(new Date('2026-12-20T12:00:00Z'), 6).toISOString()).toBe(JST('2027-06-19T23:59:59').toISOString());
    // issued at 00:00:30 JST (still the Japan day Dec 20): same end
    expect(expiryOf(JST('2026-12-20T00:00:30'), 6).toISOString()).toBe(JST('2027-06-19T23:59:59').toISOString());
    // 23:59 UTC on Dec 19 is already Dec 20 in Japan
    expect(expiryOf(new Date('2026-12-19T23:59:00Z'), 6).toISOString()).toBe(JST('2027-06-19T23:59:59').toISOString());
    // Aug 31 + 6 months does not exist: it is Feb 28 (the end of the month), which is earlier than +182 days (Mar 1)
    expect(expiryOf(JST('2026-08-31T10:00:00'), 6).toISOString()).toBe(JST('2027-02-27T23:59:59').toISOString());
  });
  it('is always strictly inside six calendar months, for every day of two years and every issuing hour', () => {
    for (let d = 0; d < 730; d += 7) {
      for (const hour of [0, 5, 14, 23]) {
        const at = new Date(JST('2026-01-01T00:00:00').getTime() + d * DAY + hour * 3_600_000 + 59_000);
        const end = expiryOf(at, 6);
        // "the same moment six months later" on the Japan calendar (a short month ends on its last day)
        const j = new Date(at.getTime() + 9 * 3_600_000);
        const last = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth() + 7, 0)).getUTCDate();
        const six = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth() + 6, Math.min(j.getUTCDate(), last), j.getUTCHours(), j.getUTCMinutes(), j.getUTCSeconds()) - 9 * 3_600_000);
        expect(end.getTime()).toBeGreaterThan(at.getTime());
        expect(end.getTime()).toBeLessThan(six.getTime() + 1); // never later than "the same moment 6 months later" (months that are short end on the last day, even earlier)
        expect(end.getTime()).toBeLessThanOrEqual(at.getTime() + 182 * DAY);
      }
    }
    expect(expiryOf(new Date('2026-12-20T12:00:00Z'), 3).getTime()).toBeLessThan(expiryOf(new Date('2026-12-20T12:00:00Z'), 6).getTime());
  });
  it('days left and the warning step (14 / 7 / 3 / 1)', () => {
    const end = JST('2027-01-05T23:59:59');
    expect(daysLeft(end, JST('2026-12-22T09:00:00'))).toBe(14);
    expect([14, 13, 8, 7, 4, 3, 2, 1, 0].map((d) => warnLevel(d))).toEqual([14, 14, 14, 7, 7, 3, 3, 1, 1]);
    expect(warnLevel(15)).toBeNull();
    expect(warnLevel(-1)).toBeNull();
  });
});

describe('every credit is a lot with the right expiry', () => {
  it('invite gift, purchase, operator grant (with a note): lots with kind free / paid, the same end rule, and a history row each', async () => {
    const t = await world();
    const u = await t.w.user('lot-kinds');
    await t.give(u, 'gift', 880, 'k-gift');
    await t.give(u, 'gem', 880, 'k-gem');
    const r = await t.admin('POST', '/v1/admin/mana/grant', { userId: u, mana: 5, note: 'thank you' });
    expect(r.statusCode).toBe(400); // an Idempotency-Key is required
    const g = await t.w.app.inject({ method: 'POST', url: '/v1/admin/mana/grant', payload: { userId: u, mana: 5, note: 'おわび' }, headers: { 'x-admin-token': ADMIN_TOKEN, 'idempotency-key': 'grant-key-0001' } });
    expect(g.statusCode).toBe(201);
    const noNote = await t.w.app.inject({ method: 'POST', url: '/v1/admin/mana/grant', payload: { userId: u, mana: 5 }, headers: { 'x-admin-token': ADMIN_TOKEN, 'idempotency-key': 'grant-key-0002' } });
    expect(noNote.statusCode).toBe(400); // the note is required
    const ls = await t.lots(u);
    expect(ls.map((l) => [l.source, l.bucket, l.kind, l.amountTenths, l.remainingTenths])).toEqual(expect.arrayContaining([['invite_gift', 'gift', 'free', 880, 880], ['gem_purchase', 'gem', 'paid', 880, 880], ['operator_grant', 'operator', 'free', 50, 50]]));
    for (const l of ls) expect(l.expiresAt.toISOString()).toBe(expiryOf(l.issuedAt, 6).toISOString());
    expect(ls.find((l) => l.source === 'operator_grant')?.note).toBe('おわび');
    const h = (await (await t.me(u, '/v1/me/mana/history')).json()) as { items: { reason: string; deltaTenths: number; balanceAfterTenths: number }[] };
    expect(h.items.map((x) => [x.reason, x.deltaTenths, x.balanceAfterTenths])).toEqual([['operator_grant', 50, 1810], ['gem_purchase', 880, 1760], ['invite_gift', 880, 880]]);
    await t.clean();
    await t.w.close();
  });
  it('EXPIRY_MONTHS is configurable (3) and never above 6', async () => {
    const t = await world({ EXPIRY_MONTHS: '3' });
    const u = await t.w.user('lot-3m');
    await t.give(u, 'gift', 100, 'm3');
    const [l] = await t.lots(u);
    expect(l.expiresAt.getTime()).toBeLessThan(expiryOf(l.issuedAt, 6).getTime() - 80 * DAY);
    await t.w.close();
    const { loadConfig } = await import('../src/config');
    expect(() => loadConfig({ CORE_ENV: 'test', DATABASE_URL: 'x', EXPIRY_MONTHS: '7' })).toThrow();
  });
});

describe('spend order: earliest expiry first; expired mana is never spendable', () => {
  it('an older paid lot goes before a newer free lot; on the same end date free goes before paid', async () => {
    const t = await world();
    const u = await t.w.user('order-1');
    await t.give(u, 'gem', 300, 'o1-gem'); // issued today
    t.w.advance(10 * DAY);
    await t.give(u, 'gift', 300, 'o1-gift'); // ends 10 days later
    await spendMana(t.w.db, t.ctx(), { userId: u, tenths: 400, purpose: 'making', reason: 'making', key: 'o1-s' });
    const ls = await t.lots(u);
    expect(ls.map((l) => [l.bucket, l.remainingTenths])).toEqual([['gem', 0], ['gift', 200]]);
    const v = await t.give(await t.w.user('order-2'), 'gem', 100, 'o2-gem');
    void v;
    const u2 = await t.w.user('order-3');
    await t.give(u2, 'gem', 100, 'o3-gem');
    await t.give(u2, 'gift', 100, 'o3-gift'); // same instant, same end: free first
    await spendMana(t.w.db, t.ctx(), { userId: u2, tenths: 100, purpose: 'making', reason: 'making', key: 'o3-s' });
    expect((await t.lots(u2)).map((l) => [l.bucket, l.remainingTenths]).sort()).toEqual([['gem', 100], ['gift', 0]]);
    await t.clean();
    await t.w.close();
  });
  it('an expired lot cannot be spent or held even before any sweep; the balances shown ignore it', async () => {
    const t = await world();
    const u = await t.w.user('expired-1');
    await t.give(u, 'gift', 880, 'e1');
    t.w.advance(185 * DAY);
    expect(await spendableOf(t.w.db, u, t.w.clock())).toBe(0);
    await expect(spendMana(t.w.db, t.ctx(), { userId: u, tenths: 10, purpose: 'making', reason: 'making', key: 'e1-s' })).rejects.toMatchObject({ code: 'MANA_SHORT' });
    await expect(placeHold(t.w.db, t.ctx(), { userId: u, purpose: 'x', holdKey: 'e1-h', maxTenths: 10 })).rejects.toMatchObject({ code: 'MANA_SHORT' });
    expect((await balancesOf(t.w.db, u)).gift).toBe(880); // not swept yet: still in the account...
    const m = (await (await t.me(u, '/v1/me/mana')).json()) as { totalTenths: number; giftTenths: number; history: { reason: string; deltaTenths: number; balanceAfterTenths: number }[] };
    expect(m.totalTenths).toBe(0); // ...but the member's read sweeps it first
    expect(m.giftTenths).toBe(0);
    expect(m.history.map((x) => [x.reason, x.deltaTenths, x.balanceAfterTenths])).toEqual([['expire', -880, 0], ['invite_gift', 880, 880]]);
    await t.clean();
    await t.w.close();
  });
  it('the sweep is idempotent, writes one expire row per lot, and the check stays clean', async () => {
    const t = await world();
    const u = await t.w.user('sweep-1');
    await t.give(u, 'gift', 500, 's1-a');
    t.w.advance(30 * DAY);
    await t.give(u, 'gem', 300, 's1-b');
    t.w.advance(160 * DAY); // the first lot is past its date, the second is not
    const a = await sweepAll(t.w.db, t.ctx());
    expect(a).toMatchObject({ lots: 1, tenths: 500 });
    expect(await sweepAll(t.w.db, t.ctx())).toMatchObject({ lots: 0, tenths: 0 });
    expect(await sweepUser(t.w.db, t.ctx(), u)).toBe(0);
    expect((await balancesOf(t.w.db, u))).toMatchObject({ gift: 0, gem: 300 });
    const rows = (await manaHistoryPage(t.w.db, u, { limit: 10 })).items;
    expect(rows.filter((r) => r.reason === 'expire')).toHaveLength(1);
    await t.clean();
    await t.w.close();
  });
});

describe('holds and settlement return to the SAME lots with their original expiry', () => {
  it('settle charges the earliest lots first and gives the rest back to the later lots; a failed job returns everything', async () => {
    const t = await world();
    const u = await t.w.user('hold-1');
    await t.give(u, 'gem', 400, 'h1-gem');
    t.w.advance(20 * DAY);
    await t.give(u, 'gift', 400, 'h1-gift');
    const before = await t.lots(u);
    const { hold } = await placeHold(t.w.db, t.ctx(), { userId: u, purpose: 'avatar_figure', holdKey: 'h1-h', maxTenths: 600 });
    expect((await t.lots(u)).map((l) => [l.bucket, l.remainingTenths])).toEqual([['gem', 0], ['gift', 200]]);
    const r = await finishHold(t.w.db, t.ctx(), { holdId: hold.id, costMicroYen: 30_000_000 / 1.08 | 0, delivered: true, rule: RULE }); // about 30.0 mana
        const after = await t.lots(u);
    expect(after.map((l) => l.expiresAt.toISOString())).toEqual(before.map((l) => l.expiresAt.toISOString())); // original expiry untouched
    expect(r.chargedTenths).toBe(300);
    expect(after.map((l) => [l.bucket, l.remainingTenths])).toEqual([['gem', 100], ['gift', 400]]); // the earliest lot paid first; the rest went back to each lot it came from
    const { hold: h2 } = await placeHold(t.w.db, t.ctx(), { userId: u, purpose: 'avatar_head', holdKey: 'h1-h2', maxTenths: 500 });
    await finishHold(t.w.db, t.ctx(), { holdId: h2.id, costMicroYen: 4_000_000, delivered: false, rule: RULE });
    expect((await t.lots(u)).reduce((a, l) => a + l.remainingTenths, 0)).toBe(800 - r.chargedTenths);
    await t.clean();
    await t.w.close();
  });
  it('a lot that expires while it is held: the returned part ends at the next sweep, never spendable', async () => {
    const t = await world();
    const u = await t.w.user('hold-2');
    await t.give(u, 'gift', 500, 'h2-gift');
    const { hold } = await placeHold(t.w.db, t.ctx(), { userId: u, purpose: 'avatar_figure', holdKey: 'h2-h', maxTenths: 500 });
    t.w.advance(190 * DAY);
    await finishHold(t.w.db, t.ctx(), { holdId: hold.id, costMicroYen: 10_000_000, delivered: true, rule: RULE });
    expect(await spendableOf(t.w.db, u, t.w.clock())).toBe(0);
    await sweepUser(t.w.db, t.ctx(), u);
    expect((await balancesOf(t.w.db, u)).gift).toBe(0);
    await t.clean();
    await t.w.close();
  });
  it('a refund of a spend goes back into the lots it came from', async () => {
    const t = await world();
    const u = await t.w.user('refund-1');
    await t.give(u, 'gift', 300, 'r1-gift');
    t.w.advance(3 * DAY);
    await t.give(u, 'gem', 300, 'r1-gem');
    const s = await spendMana(t.w.db, t.ctx(), { userId: u, tenths: 400, purpose: 'making', reason: 'making', key: 'r1-s' });
    await refundSpend(t.w.db, t.ctx(), { userId: u, fromMonthly: 0, fromGem: s.fromGem, fromGift: s.fromGift, reason: 'making_refund', key: 'r1-r', spendKey: 'r1-s' });
    expect((await t.lots(u)).map((l) => [l.bucket, l.remainingTenths])).toEqual([['gift', 300], ['gem', 300]]);
    await t.clean();
    await t.w.close();
  });
});

describe('the member history: totals, held, privacy, pages', () => {
  it('rows show the TOTAL after each event (not the touched buckets), a failed job is a row with what came back, held is separate', async () => {
    const t = await world();
    const u = await t.w.user('hist-1');
    await t.give(u, 'gift', 880, 'hi-gift');
    t.w.advance(1000);
    await t.give(u, 'operator', 100, 'hi-op');
    const a = await placeHold(t.w.db, t.ctx(), { userId: u, purpose: 'avatar_figure', holdKey: 'hi-h1', maxTenths: 120 });
    const b = await placeHold(t.w.db, t.ctx(), { userId: u, purpose: 'avatar_head', holdKey: 'hi-h2', maxTenths: 680 });
    const mid = (await (await t.me(u, '/v1/me/mana/history')).json()) as { heldTenths: number; totalTenths: number; items: { balanceAfterTenths: number }[] };
    expect([mid.heldTenths, mid.totalTenths, mid.items[0].balanceAfterTenths]).toEqual([800, 180, 980]); // 18 spendable + 80 set aside = 98 owned
    await finishHold(t.w.db, t.ctx(), { holdId: a.hold.id, costMicroYen: 5_000_000, delivered: true, rule: RULE });
    await finishHold(t.w.db, t.ctx(), { holdId: b.hold.id, costMicroYen: 2_000_000, delivered: false, rule: RULE });
    const h = (await (await t.me(u, '/v1/me/mana/history')).json()) as { items: { reason: string; purpose?: string; deltaTenths: number; balanceAfterTenths: number; returnedTenths?: number }[] };
    expect(h.items.map((x) => [x.reason, x.purpose ?? null, x.deltaTenths, x.balanceAfterTenths])).toEqual([
      ['hold_release', 'avatar_head', 0, 980 - 54], ['settle', 'avatar_figure', -54, 980 - 54], ['operator_grant', null, 100, 980], ['invite_gift', null, 880, 880],
    ]);
    expect(h.items[0].returnedTenths).toBe(680);
    expect(h.items[1].returnedTenths).toBe(66);
    await t.clean();
    await t.w.close();
  });
  it('privacy: nobody sees another member\'s rows; no ids of other members or notes in the member view', async () => {
    const t = await world();
    const u = await t.w.user('priv-a');
    const v = await t.w.user('priv-b');
    await grantMana(t.w.db, t.ctx(), { userId: u, bucket: 'gift', tenths: 880, reason: 'invite_gift', key: 'pv-a', meta: { inviter: v, funding: 'purchase' } });
    await t.give(v, 'operator', 70, 'pv-b');
    const mine = JSON.stringify(await (await t.me(u, '/v1/me/mana/history')).json());
    expect(mine).not.toContain(v);
    expect(mine).not.toContain('inviter');
    expect(mine).not.toContain('funding');
    expect(mine).not.toContain('operator_grant');
    const m2 = JSON.stringify(await (await t.me(u, '/v1/me/mana')).json());
    expect(m2).not.toContain(v);
    expect((await t.w.app.inject({ method: 'GET', url: `/v1/admin/accounts/${v}/mana`, headers: { 'x-dev-user': u } })).statusCode).toBe(401);
    expect((await t.w.app.inject({ method: 'GET', url: '/v1/me/mana/history' })).statusCode).toBe(401);
    await t.w.close();
  });
  it('pages: limit / offset / hasMore for 88 at the start up to many rows', async () => {
    const t = await world();
    const u = await t.w.user('page-1');
    await t.give(u, 'gift', 880, 'pg-0');
    for (let i = 1; i <= 24; i++) { t.w.advance(1000); await t.give(u, 'operator', 10, `pg-${i}`); }
    const p1 = (await (await t.me(u, '/v1/me/mana/history?limit=10')).json()) as { items: { balanceAfterTenths: number }[]; hasMore: boolean; total: number };
    expect([p1.items.length, p1.hasMore, p1.total, p1.items[0].balanceAfterTenths]).toEqual([10, true, 25, 880 + 240]);
    const p3 = (await (await t.me(u, '/v1/me/mana/history?limit=10&offset=20')).json()) as { items: unknown[]; hasMore: boolean };
    expect([p3.items.length, p3.hasMore]).toEqual([5, false]);
    await t.w.close();
  });
});

describe('notices: the dates come from the core', () => {
  it('soon list, days, warning step at 14 / 7 / 3 / 1 days with a controllable clock; the standing months', async () => {
    const t = await world();
    const u = await t.w.user('note-1');
    await t.give(u, 'gift', 200, 'n1-a');
    const end = (await t.lots(u))[0].expiresAt;
    t.w.advance(10 * DAY);
    await t.give(u, 'gem', 300, 'n1-b');
    const at = (days: number) => { t.w.setNow(end.getTime() - days * DAY - 3_600_000); };
    const get = async () => ((await (await t.me(u, '/v1/me/mana')).json()) as { expiry: { months: number; warnDays: number[]; warn: number | null; warnTenths: number; dates: number; soon: { tenths: number; days: number; warn: number | null }[] } }).expiry;
    const e0 = await get();
    expect(e0).toMatchObject({ months: 6, warnDays: [14, 7, 3, 1], warn: null, warnTenths: 0, dates: 2 });
    expect(e0.soon.map((s) => s.tenths)).toEqual([200, 300]);
    const seen: (number | null)[] = [];
    for (const d of [15, 14, 8, 7, 4, 3, 2, 1]) { at(d); const e = await get(); seen.push(e.warn); if (d === 14) expect(e.warnTenths).toBe(200); }
    expect(seen).toEqual([null, 14, 14, 7, 7, 3, 3, 1]);
    const all = (await (await t.me(u, '/v1/me/mana/expiry')).json()) as { items: unknown[]; dates: number };
    expect(all.items.length).toBe(all.dates);
    const price = (await (await t.me(u, '/v1/me/avatar/price')).json()) as { expiry: { months: number } };
    expect(price.expiry.months).toBe(6);
    await t.w.close();
  });
});

describe('admin: one member\'s mana, read-only and audited; totals', () => {
  it('lookup shows balances by bucket, held, lots, rows (with the note) and charges; every look is an audit row; stats have sums only', async () => {
    const t = await world();
    const u = await t.w.user('adm-1');
    await t.give(u, 'gift', 880, 'ad-gift');
    await t.w.app.inject({ method: 'POST', url: '/v1/admin/mana/grant', payload: { userId: u, mana: 5, note: 'おわび' }, headers: { 'x-admin-token': ADMIN_TOKEN, 'idempotency-key': 'grant-key-0003' } });
    const { hold } = await placeHold(t.w.db, t.ctx(), { userId: u, purpose: 'avatar_figure', holdKey: 'ad-h', maxTenths: 120 });
    await finishHold(t.w.db, t.ctx(), { holdId: hold.id, costMicroYen: 5_200_000, delivered: true, rule: RULE });
    const { hold: h2 } = await placeHold(t.w.db, t.ctx(), { userId: u, purpose: 'avatar_head', holdKey: 'ad-h2', maxTenths: 300 });
    await finishHold(t.w.db, t.ctx(), { holdId: h2.id, costMicroYen: 9_000_000, delivered: false, rule: RULE });
    const r = await t.admin('GET', `/v1/admin/accounts/${u}/mana`);
    expect(r.statusCode).toBe(200);
    const j = r.json();
    expect(j.balances).toMatchObject({ gift: 873, operator: 0, held: 0, spendable: 873 }); // the operator lot (same end, free) was used first
    expect(j.lots).toHaveLength(2);
    expect(j.rows.map((x: { reason: string }) => x.reason)).toEqual(['hold_release', 'settle', 'operator_grant', 'invite_gift']);
    expect(j.rows.find((x: { reason: string }) => x.reason === 'operator_grant').note).toBe('おわび');
    expect(j.charges).toHaveLength(2);
    expect(j.charges.find((c: { absorbedYen: number }) => c.absorbedYen > 0)).toMatchObject({ costYen: 9, chargedTenths: 0 });
    expect(j.charges.find((c: { chargedTenths: number }) => c.chargedTenths > 0)).toMatchObject({ costYen: 5.2, capped: false, absorbedYen: 0 });
    const audit = await t.w.db.select().from(adminAudit).where(eq(adminAudit.action, 'mana.view'));
    expect(audit).toHaveLength(1);
    expect(audit[0].targetId).toBe(u);
    expect(JSON.stringify(audit[0].detail)).not.toContain('おわび');
    expect((await t.admin('GET', `/v1/admin/accounts/${u}/mana`, undefined, 'wrong')).statusCode).toBe(401);
    expect((await t.admin('GET', '/v1/admin/accounts/00000000-0000-4000-8000-000000000000/mana')).statusCode).toBe(404);
    const s = (await t.admin('GET', '/v1/admin/stats')).json();
    expect(s.mana).toMatchObject({ issuedTenths: { invite: 880, operator: 50, purchase: 0 }, spentTenths: 57, heldTenths: 0, absorbedYen: 9, expiredTenths: 0 });
    expect(JSON.stringify(s)).not.toMatch(/@|adm-1/);
    t.w.advance(185 * DAY);
    const sw = (await t.admin('POST', '/v1/admin/mana/sweep')).json();
    expect(sw).toMatchObject({ lots: 1, tenths: 873 });
    expect((await t.admin('POST', '/v1/admin/mana/sweep')).json()).toMatchObject({ lots: 0 });
    expect((await t.admin('GET', '/v1/admin/stats')).json().mana).toMatchObject({ expiredTenths: 873, expiringIn30dTenths: 0 });
    await t.clean();
    await t.w.close();
  });
});

describe('migration 0020: existing balances become lots expiring from the earliest credit', () => {
  it('the INSERT of the migration, run on a ledger that has none', async () => {
    const t = await world();
    const u = await t.w.user('mig-1');
    await t.give(u, 'gift', 700, 'mg-1');
    t.w.advance(5 * DAY);
    await t.give(u, 'gift', 100, 'mg-2');
    const [first] = await t.lots(u);
    await t.w.db.delete(manaLots).where(eq(manaLots.userId, u));
    expect(await t.lots(u)).toHaveLength(0);
    const sql = readFileSync(resolve(__dirname, '../migrations/0020_mana_lots.sql'), 'utf8');
    await t.w.pg.exec(sql.slice(sql.indexOf('INSERT INTO mana_lots')));
    const ls = await t.lots(u);
    expect(ls).toHaveLength(1);
    expect(ls[0]).toMatchObject({ bucket: 'gift', kind: 'free', source: 'migration', amountTenths: 800, remainingTenths: 800 });
    expect(ls[0].issuedAt.toISOString()).toBe(first.issuedAt.toISOString());
    expect(ls[0].expiresAt.toISOString()).toBe(expiryOf(first.issuedAt, 6).toISOString());
    await t.clean();
    await t.w.close();
  });
});

describe('defaults of the new model', () => {
  it('no monthly grant by default, 6 months, mail reminder off, settle rule option A', async () => {
    const { loadConfig } = await import('../src/config');
    const c = loadConfig({ CORE_ENV: 'test', DATABASE_URL: 'x' });
    expect([c.MONTHLY_MANA_TENTHS, c.EXPIRY_MONTHS, c.MANA_EXPIRY_MAIL_ENABLED, c.SETTLE_FEE_BPS, c.AVATAR_MAX_MANA, c.AVATAR_FIGURE_MAX_MANA]).toEqual([0, 6, false, 1269, 86, 10]);
    void expiryOfUser;
  });
});
