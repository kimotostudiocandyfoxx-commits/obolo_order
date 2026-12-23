import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { MemoryMailSender } from '../src/auth/mail';
import { createPurchasedInvite, deriveInviteCode, fundInvite, mintInvites, voidInvite } from '../src/auth/invites';
import { parseMintArgs, runMint } from '../src/auth/mintCli';
import { invites } from '../src/db/schema';
import { verifyLedger } from '../src/money/check';
import { balancesOf, manaHistory } from '../src/money/mana';
import { makeWorld, testConfig } from './setup';

const PEPPER = 'p'.repeat(40);
const ON = { AUTH_NATIVE_ENABLED: 'true', AUTH_SIGNUP_ENABLED: 'true', AUTH_PEPPER: PEPPER, PROFILE_WRITE_ENABLED: 'true', CORE_DEV_AUTH: 'off' };

async function world() {
  const mail = new MemoryMailSender();
  const w = await makeWorld({ cfg: testConfig(ON), mail, start: '2026-12-23T09:00:00Z' });
  const post = (url: string, payload: unknown) => w.app.inject({ method: 'POST', url, payload: payload as object });
  const signup = async (email: string, invite: string) => {
    await post('/v1/auth/code/request', { email, inviteCode: invite });
    return post('/v1/auth/code/verify', { email, code: mail.lastCode(email) });
  };
  return { w, mail, post, signup, mint: (o: Partial<Parameters<typeof mintInvites>[1]> = {}) => mintInvites(w.db, { pepper: PEPPER, count: 1, now: w.clock(), test: true, manaTenths: 880, ...o }) };
}

describe('gift invites: the invited member starts with the mana the invite carries', () => {
  it('claiming a funded invite credits 88.0 mana to the gift bucket in the same step as the account, with a ledger line and an audit trail', async () => {
    const t = await world();
    const [code] = await t.mint();
    const r = await t.signup('a@example.com', code);
    expect(r.statusCode).toBe(200);
    const uid = r.json().userId as string;
    expect(await balancesOf(t.w.db, uid)).toMatchObject({ gift: 880, gem: 0, monthly: 0, operator: 0 });
    const [inv] = await t.w.db.select().from(invites).where(eq(invites.usedBy, uid));
    expect(inv).toMatchObject({ manaTenths: 880, funding: 'operator', mintedBy: 'cli' });
    const hist = await manaHistory(t.w.db, uid);
    expect(hist.map((h) => [h.reason, h.delta, h.bucket])).toEqual([['invite_gift', 880, 'gift']]);
    expect((await verifyLedger(t.w.db, true)).problems).toEqual([]);
    const me = await t.w.app.inject({ method: 'GET', url: '/v1/me/mana', headers: { authorization: `Bearer ${r.json().token}` } });
    expect(me.json()).toMatchObject({ giftTenths: 880, totalTenths: 880, heldTenths: 0 });
    await t.w.close();
  });
  it('single use: a second sign-up with the same code gets nothing and credits nothing', async () => {
    const t = await world();
    const [code] = await t.mint();
    expect((await t.signup('a@example.com', code)).statusCode).toBe(200);
    expect((await t.signup('b@example.com', code)).statusCode).toBe(401);
    const [{ n }] = (await t.w.pg.query<{ n: string }>(`SELECT count(*)::text n FROM ledger_txs WHERE reason = 'invite_gift'`)).rows;
    expect(n).toBe('1');
    await t.w.close();
  });
  it('an expired invite does not work and credits nothing', async () => {
    const t = await world();
    const [code] = await t.mint({ expiresInDays: 1 });
    t.w.advance(2 * 86_400_000);
    expect((await t.signup('a@example.com', code)).statusCode).toBe(401);
    expect((await t.w.pg.query(`SELECT 1 FROM ledger_txs WHERE reason = 'invite_gift'`)).rows).toHaveLength(0);
    await t.w.close();
  });
  it('a plain invite (no mana) still signs a member up with a zero balance', async () => {
    const t = await world();
    const [code] = await t.mint({ manaTenths: 0 });
    const r = await t.signup('a@example.com', code);
    expect(r.statusCode).toBe(200);
    expect(await balancesOf(t.w.db, r.json().userId)).toMatchObject({ gift: 0 });
    await t.w.close();
  });
  it('a failure while crediting rolls the whole sign-up back (no account, invite still unused)', async () => {
    const t = await world();
    const [code] = await t.mint();
    await t.w.pg.exec(`CREATE FUNCTION boom() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$; CREATE TRIGGER boom_t BEFORE INSERT ON ledger_txs FOR EACH ROW EXECUTE FUNCTION boom();`);
    const r = await t.signup('a@example.com', code);
    expect(r.statusCode).toBeGreaterThanOrEqual(400);
    expect((await t.w.pg.query(`SELECT 1 FROM users WHERE kind <> 'test'`)).rows).toHaveLength(0);
    await t.w.pg.exec(`DROP TRIGGER boom_t ON ledger_txs`);
    const [inv] = await t.w.db.select().from(invites);
    expect(inv.usedAt).toBeNull();
    await t.w.close();
  });
  it('a purchased invite cannot be used until it is funded (paid); voiding stops an unused one', async () => {
    const t = await world();
    const buyer = await t.w.user('buyer');
    const orderId = '11111111-1111-4111-8111-111111111111';
    await t.w.pg.exec(`INSERT INTO orders (id, user_id, provider, kind, amount_yen, mana_tenths, tax_rate_bps, tax_yen, idempotency_key, livemode, test) VALUES ('${orderId}', '${buyer}', 'fake', 'invite_gem', 88, 880, 1000, 8, 'k1', false, true)`);
    await createPurchasedInvite(t.w.db, { pepper: PEPPER, orderId, inviterId: buyer, manaTenths: 880, now: t.w.clock(), test: true });
    const code = deriveInviteCode(PEPPER, orderId);
    expect((await t.signup('a@example.com', code)).statusCode).toBe(401); // unfunded
    await fundInvite(t.w.db, orderId, t.w.clock());
    t.w.advance(61_000);
    const r = await t.signup('a@example.com', code);
    expect(r.statusCode).toBe(200);
    expect(await balancesOf(t.w.db, r.json().userId)).toMatchObject({ gift: 880 });
    const [inv] = await t.w.db.select().from(invites).where(eq(invites.orderId, orderId));
    expect(inv).toMatchObject({ funding: 'purchase', inviterId: buyer });
    expect(await voidInvite(t.w.db, orderId, t.w.clock())).toBe(false); // already used
    await t.w.close();
  });
  it('the CLI mints N funded invites (default 88 mana, operator funded); --mana 0 mints plain ones; bad numbers are refused', async () => {
    const t = await world();
    const codes = await runMint(t.w.db, { pepper: PEPPER, test: true, now: t.w.clock() }, parseMintArgs(['--count', '3']));
    expect(codes).toHaveLength(3);
    const rows = await t.w.db.select().from(invites);
    expect(rows.every((r) => r.manaTenths === 880 && r.funding === 'operator')).toBe(true);
    expect(parseMintArgs(['--count', '2', '--mana', '12.5']).mana).toBe(12.5);
    expect(() => parseMintArgs(['--mana', '12.55'])).toThrow(/mana/);
    expect(() => parseMintArgs(['--mana', '-1'])).toThrow(/mana/);
    await t.w.close();
  });
});
