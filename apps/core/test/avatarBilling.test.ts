import { afterAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { FACE_PHOTO_CONSENT_VERSION } from '@obolo/core-types';
import { FakeMediaBackend } from '../src/media/backend';
import { FakeFigureGenerator } from '../src/figure/fake';
import { FakeHead3dDeriver, FakeHead3dModeller } from '../src/head3d/fake';
import { head3dJobs } from '../src/db/schema';
import { manaCharges, manaHolds } from '../src/db/schema-money';
import { verifyLedger } from '../src/money/check';
import { balancesOf, grantMana, totalOf } from '../src/money/mana';
import { effectiveJobCaps } from '../src/money/avatar';
import { moneyConfigOf } from '../src/money/context';
import { loadConfig } from '../src/config';
import { makeWorld, testConfig, type World } from './setup';

const FLAGS = { PROFILE_WRITE_ENABLED: 'true', FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true', FACE_FIGURE_ENABLED: 'true', FIGURE_TOTAL_CAP_YEN: '1000', HEAD3D_ENABLED: 'true', HEAD3D_TOTAL_CAP_YEN: '2000', AVATAR_BILLING_ENABLED: 'true' };
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]), Buffer.alloc(200, 7)]);
const worlds: World[] = [];
afterAll(async () => void (await Promise.all(worlds.map((x) => x.close()))));
const FACE = () => ({
  displayName: 'みお', birth: { year: 2000, month: 5 }, memberColor: 'mint', robeStyle: 'whitish', avatar: { kind: 'face' },
  faceConsent: { version: '1', guardianPermissionChecked: false, photoConsent: { version: FACE_PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true } }, glassesId: 'round', glassesWear: 'eyes', earsId: 'dog',
});

async function setup(o: { cfg?: Record<string, string>; figure?: FakeFigureGenerator; modeller?: FakeHead3dModeller } = {}) {
  const cfg = testConfig({ ...FLAGS, ...(o.cfg ?? {}) });
  const figure = o.figure ?? new FakeFigureGenerator({ yen: 5.2 });
  const modeller = o.modeller ?? new FakeHead3dModeller({ yen: 60.4 });
  const w = await makeWorld({ cfg, backend: new FakeMediaBackend(), generator: figure, head3d: { head3dModeller: modeller, head3dDeriver: new FakeHead3dDeriver() }, start: '2026-12-23T12:00:00Z' });
  worlds.push(w);
  const ctx = () => ({ test: true, now: w.clock(), monthlyBuysWorks: true });
  const user = async (name: string, giftTenths = 880) => {
    const id = await w.user(name);
    expect((await w.send('PUT', '/v1/me/profile', id, FACE())).statusCode).toBe(200);
    if (giftTenths) await grantMana(w.db, ctx(), { userId: id, bucket: 'gift', tenths: giftTenths, reason: 'invite_gift', key: `gift:${name}` });
    return id;
  };
  const photo = (as: string) => w.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: jpeg(), headers: { 'x-dev-user': as, 'content-type': 'image/jpeg' } });
  // the head starts inside the figure job's last step: wait until nothing is held any more (or 3 s)
  const idle = async () => {
    await w.app.figureIdle();
    for (let i = 0; i < 60; i++) { await w.app.head3dIdle(); const [h] = await w.db.select().from(manaHolds).where(eq(manaHolds.state, 'held')).limit(1); if (!h) return; await new Promise((r) => setTimeout(r, 50)); }
  };
  const bal = async (u: string) => balancesOf(w.db, u);
  const clean = async () => expect((await verifyLedger(w.db, true)).problems).toEqual([]);
  return { w, cfg, figure, modeller, user, photo, idle, bal, clean, ctx };
}

describe('the price card (before the consent card / photo)', () => {
  it('shows the maximum (figure 12.0 + head 68.0 = 80.0 mana), the margin, the balance and whether it is enough', async () => {
    const { w, user } = await setup();
    const u = await user('card');
    const r = await w.get('/v1/me/avatar/price', u);
    expect(r.json()).toMatchObject({ open: true, maxTenths: 800, figureMaxTenths: 120, head3dMaxTenths: 680, marginBps: 800, balanceTenths: 880, enough: true, note: 'じっぴに もとづくよ' });
    expect(r.json().expiry).toMatchObject({ months: 6, warnDays: [14, 7, 3, 1] });
    const poor = await user('poor', 700);
    expect((await w.get('/v1/me/avatar/price', poor)).json()).toMatchObject({ enough: false, balanceTenths: 700 });
  });
  it('with the 3D head switched off only the figure part is shown (about 5-6 yen x 1.08 in practice)', async () => {
    const { w, user } = await setup({ cfg: { HEAD3D_ENABLED: 'false' } });
    const u = await user('card2');
    expect((await w.get('/v1/me/avatar/price', u)).json()).toMatchObject({ maxTenths: 120, head3dMaxTenths: 0 });
  });
  it('billing off: the card says open:false and the avatar stays free (nothing is held)', async () => {
    const { w, user, photo, idle, bal } = await setup({ cfg: { AVATAR_BILLING_ENABLED: 'false' } });
    const u = await user('free', 0);
    expect((await w.get('/v1/me/avatar/price', u)).json()).toMatchObject({ open: false });
    expect((await photo(u)).statusCode).toBe(202);
    await idle();
    expect(totalOf(await bal(u))).toBe(0);
    expect(await w.db.select().from(manaHolds)).toHaveLength(0);
  });
});

describe('charge: hold the maximum, settle each part at actual cost x 1.08', () => {
  it('happy path: figure 5.2 yen -> 5.7 mana, head 60.4 yen -> 65.2 mana; the rest of the 80.0 maximum comes back; the history shows both final charges', async () => {
    const { w, user, photo, idle, bal, clean } = await setup();
    const u = await user('happy');
    expect((await photo(u)).statusCode).toBe(202);
    await idle();
    expect(await bal(u)).toMatchObject({ gift: 880 - 57 - 653 });
    const rows = await w.db.select().from(manaCharges);
    expect(rows.map((r) => [r.purpose, r.chargedTenths, r.capped]).sort()).toEqual([['avatar_figure', 57, false], ['avatar_head', 653, false]]);
    const hist = (await w.get('/v1/me/mana', u)).json();
    expect(hist).toMatchObject({ heldTenths: 0, totalTenths: 170 });
    expect(hist.history.filter((h: { reason: string }) => h.reason === 'settle').map((h: { purpose: string; deltaTenths: number }) => [h.purpose, h.deltaTenths]).sort()).toEqual([['avatar_figure', -57], ['avatar_head', -653]]);
    await clean();
  });
  it('the balance chip never counts held mana: while the job runs the maximum is reserved', async () => {
    const { w, user, photo, idle, cfg } = await setup({ figure: new FakeFigureGenerator({ yen: 5, delayMs: 80 }) });
    const u = await user('held');
    await photo(u);
    const mid = (await w.get('/v1/me/mana', u)).json();
    expect(mid).toMatchObject({ heldTenths: 800, totalTenths: 80 });
    await idle();
    expect((await w.get('/v1/me/mana', u)).json().heldTenths).toBe(0);
    void cfg;
  });
  it('a cost above the cap is charged at the cap only (the operator absorbs the rest, recorded)', async () => {
    const { w, user, photo, idle, bal } = await setup({ figure: new FakeFigureGenerator({ yen: 12.5 }) });
    const u = await user('capped');
    await photo(u);
    await idle();
    const [f] = await w.db.select().from(manaCharges).where(eq(manaCharges.purpose, 'avatar_figure'));
    expect(f).toMatchObject({ chargedTenths: 120, capped: true });
    expect(f.absorbedMicroYen).toBeGreaterThan(1_000_000);
    expect((await bal(u)).gift).toBe(880 - 120 - 653);
  });
  it('the figure fails: everything is given back (figure AND head holds), no charge, no head job', async () => {
    const { w, user, photo, idle, bal, modeller, clean } = await setup({ figure: new FakeFigureGenerator({ fail: true, yen: 0 }) });
    const u = await user('figfail');
    await photo(u);
    await idle();
    expect(await bal(u)).toMatchObject({ gift: 880 });
    expect(modeller.calls).toBe(0);
    expect((await w.db.select().from(manaHolds)).map((h) => h.state)).toEqual(['released', 'released']);
    expect((await w.get('/v1/me/mana', u)).json().history.filter((h: { reason: string }) => h.reason === 'settle')).toHaveLength(0);
    await clean();
  });
  it('partial success: the figure is delivered and charged, the head fails and is given back in full (its provider cost is the operator\'s)', async () => {
    const { w, user, photo, idle, bal, clean } = await setup({ modeller: new FakeHead3dModeller({ fail: true, yen: 12 }) });
    const u = await user('headfail');
    await photo(u);
    await idle();
    expect(await bal(u)).toMatchObject({ gift: 880 - 57 });
    const rows = await w.db.select().from(manaCharges);
    const head = rows.find((r) => r.purpose === 'avatar_head')!;
    expect(head).toMatchObject({ chargedTenths: 0, absorbedMicroYen: 12_000_000 });
    await clean();
  });
  it('insufficient balance: 402 MANA_SHORT BEFORE the photo is read; no job, no hold, no provider call', async () => {
    const { w, user, photo, figure } = await setup();
    const u = await user('broke', 790);
    const r = await photo(u);
    expect(r.statusCode).toBe(402);
    expect(r.json()).toMatchObject({ code: 'MANA_SHORT' });
    expect(figure.calls).toBe(0);
    expect(await w.db.select().from(manaHolds)).toHaveLength(0);
    expect(totalOf(await balancesOf(w.db, u))).toBe(790);
  });
  it('no remake: after a delivered figure a second photo is refused (nothing held), and the head cannot be re-made either', async () => {
    const { w, user, photo, idle, bal } = await setup();
    const u = await user('noredo');
    await photo(u);
    await idle();
    const after = totalOf(await bal(u));
    const again = await photo(u);
    expect(again.statusCode).toBe(409);
    expect(again.json().details?.reason).toBe('avatar_already_made');
    const h = await w.app.inject({ method: 'POST', url: '/v1/me/profile/head3d', headers: { 'x-dev-user': u } });
    expect(h.statusCode).toBe(409);
    expect(totalOf(await bal(u))).toBe(after);
  });
  it('after a failed head the member may try the head again: a new hold, charged only if delivered', async () => {
    const { w, user, photo, idle, bal, modeller, clean } = await setup({ modeller: new FakeHead3dModeller({ fail: 1, yen: 3 }) });
    const u = await user('retry');
    await photo(u);
    await idle(); // the first head job failed (the cap leaves no room for its own retry)
    expect(await bal(u)).toMatchObject({ gift: 880 - 57 });
    const r = await w.app.inject({ method: 'POST', url: '/v1/me/profile/head3d', headers: { 'x-dev-user': u } });
    expect(r.statusCode).toBe(202);
    await idle();
    expect((await bal(u)).gift).toBe(880 - 57 - 33); // the retry cost 3 yen x 1.08 = 3.3 mana
    await clean();
    void w.db.select().from(head3dJobs);
  });
  it('a worker that died: the held mana comes back by itself after HOLD_MAX_MINUTES (seen at the next balance read)', async () => {
    const { w, user, bal, ctx, clean } = await setup();
    const u = await user('died');
    const { placeHold } = await import('../src/money/wallet');
    await placeHold(w.db, ctx(), { userId: u, purpose: 'avatar_figure', holdKey: 'avatar:figure:dead', maxTenths: 120 });
    expect((await bal(u)).gift).toBe(760);
    w.advance(46 * 60_000);
    expect((await w.get('/v1/me/mana', u)).json()).toMatchObject({ totalTenths: 880, heldTenths: 0 });
    await clean();
  });
});

describe('caps are consistent with the maximum', () => {
  it('with billing on the per-job yen caps shrink to maximum / 1.08; off they stay as configured', () => {
    const on = loadConfig({ CORE_ENV: 'test', DATABASE_URL: 'x', AVATAR_BILLING_ENABLED: 'true' });
    const caps = effectiveJobCaps(on, moneyConfigOf(on));
    // owner decision 2026-12-24 (option A): settle at cost / (1 - 12.69%) x 1.08 = cost x 1.237; max 86 = figure 10 + head 76
    expect(on.SETTLE_FEE_BPS).toBe(1269);
    expect(caps.figure).toBeCloseTo(8.08, 2);
    expect(caps.head).toBeCloseTo(61.44, 2);
    expect(caps.figure + caps.head).toBeLessThanOrEqual(86 / 1.2369);
    expect(caps.avatar).toBeCloseTo(69.52, 1);
    const off = loadConfig({ CORE_ENV: 'test', DATABASE_URL: 'x' });
    expect(effectiveJobCaps(off, moneyConfigOf(off))).toEqual({ figure: 12, head: 120, avatar: 74 });
  });
  it('config: the maximum must fit under the 88-mana gift; the figure part must be below it', () => {
    const base = { CORE_ENV: 'test', DATABASE_URL: 'x', AVATAR_BILLING_ENABLED: 'true' };
    expect(() => loadConfig({ ...base, AVATAR_MAX_MANA: '88', INVITE_GIFT_MANA: '60' })).toThrow(/INVITE_GIFT_MANA/);
    expect(() => loadConfig({ ...base, AVATAR_MAX_MANA: '89' })).toThrow();
    expect(() => loadConfig({ ...base, AVATAR_FIGURE_MAX_MANA: '86' })).toThrow(/AVATAR_FIGURE_MAX_MANA/);
  });
});
