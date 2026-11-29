import { HttpException } from '@nestjs/common';
import { INVITE_GIFT_MANA } from '@obolo/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { InviteGiftPaidHandler } from '../billing/billing.service';
import type { AppConfig } from '../config';
import { Database } from '../db/db';
import { runMigrations } from '../db/migrate';
import { LedgerService } from '../wallet/ledger.service';
import { InvitesService } from './invites.service';

/**
 * M-R355 (client 2026-11-29): an invitation is a gift of 88 yen (Stripe) or 88 mana that becomes the friend's first
 * mana gem; from the day after the Eclipse only. On a real Postgres with every migration applied (skipped without one):
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/obolo npx vitest run src/invites/invites.pg.test.ts
 * (writes only rows of '@invgift.test' accounts, removed again).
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

describe.skipIf(!URL)('invitations are a gift (M-R355) on Postgres', () => {
  let db: Database;
  let s: InvitesService;
  let paidHook: InviteGiftPaidHandler | undefined;
  const sessions = new Map<string, string>(); // Checkout Session → invitation id
  let n = 0;
  const mails: string[] = [];
  const ledger = new LedgerService();
  const billing = {
    onInviteGiftPaid: (h: InviteGiftPaidHandler) => (paidHook = h),
    inviteGiftCheckout: async (_u: string, inviteId: string) => {
      const sessionId = `cs_invgift_${++n}`;
      sessions.set(sessionId, inviteId);
      return { mode: 'stripe' as const, publishableKey: 'pk', clientSecret: 'sec', sessionId };
    },
    inviteGiftSession: async (_u: string, sessionId: string) => ({ inviteId: sessions.get(sessionId)!, sessionId }),
  };
  const cfg = { INVITE_TTL_DAYS: 14, STARTER_GEM_MANA: 88, WEB_ORIGIN: 'https://web.test' } as unknown as AppConfig;

  const q = async <T,>(x: ReturnType<typeof sql>) => ((await db.write.execute(x)) as unknown as { rows: T[] }).rows;
  const user = async (name: string, day: number, ordered: boolean, mana = 0) => {
    const id = (await q<{ id: string }>(sql`INSERT INTO users (email, handle, display_name, journey_day, ordered_at, subscription_status, onboarding_json) VALUES (${`${name}@invgift.test`}, ${`ig_${name}`}, ${name}, ${day}, ${ordered ? new Date() : null}, ${ordered ? 'active' : 'none'}, '{"birthYear":"1990"}'::jsonb) RETURNING id`))[0].id;
    await q(sql`INSERT INTO wallets (user_id) VALUES (${id})`);
    if (mana) await db.write.transaction((tx) => ledger.applyMana(tx, { userId: id, delta: mana, reason: 'demo_grant', idempotencyKey: `invgift-seed:${id}` }));
    return id;
  };
  const balance = async (id: string) => (await q<{ b: number }>(sql`SELECT mana_balance AS b FROM wallets WHERE user_id = ${id}`))[0].b;
  const wipe = async () => {
    const mine = sql`(SELECT id FROM users WHERE email LIKE '%@invgift.test')`;
    await q(sql`DELETE FROM invites WHERE inviter_user_id IN ${mine} OR accepted_user_id IN ${mine} OR email LIKE '%@invgift.test'`);
    for (const t of ['mana_ledger', 'wallets', 'sessions']) await q(sql`DELETE FROM ${sql.raw(t)} WHERE user_id IN ${mine}`).catch(() => undefined);
    await q(sql`DELETE FROM users WHERE email LIKE '%@invgift.test'`);
  };

  beforeAll(async () => {
    db = new Database({ DATABASE_URL: URL!, DB_POOL_MAX: 4 } as AppConfig);
    await runMigrations(db.primaryPool);
    await wipe();
    const email = { send: async (to: string) => void mails.push(to) };
    const auth = { createSession: async () => 'tok' };
    s = new InvitesService(cfg, email as never, db, ledger, auth as never, {} as never, billing as never);
  });
  afterAll(async () => {
    await wipe();
    await db.close();
  });

  it('the day gate: not on the journey nor the Sun day, not a resident; from the day after the Eclipse', async () => {
    const sun = await user('sun', 11, true, 200);
    const resident = await user('resident', 12, false, 200);
    const later = await user('later', 12, true, 200);
    // an Eclipse taken after the journey: from the day after (sys.invite_from)
    await q(sql`UPDATE users SET onboarding_json = onboarding_json || ${JSON.stringify({ 'sys.invite_from': new Date(Date.now() + 3600_000).toISOString() })}::jsonb WHERE id = ${later}`);
    for (const id of [sun, resident, later]) expect(await code(s.createByMember(id, `f-${id}@invgift.test`, undefined, undefined, 'mana'))).toBe('INVITE_NOT_YET');
    const ok = await user('ok', 12, true, 200);
    expect(await code(s.createByMember(ok, 'f-ok@invgift.test', undefined, undefined))).toBe('PAY_REQUIRED');
    expect(await balance(sun)).toBe(200);
  });

  it('mana: 88 leaves the wallet, the invitation is usable at once; not enough mana → NO_MANA and nothing made', async () => {
    const a = await user('mana', 12, true, 100);
    const r = await s.createByMember(a, 'friend1@invgift.test', 'またね', undefined, 'mana');
    expect(r).toMatchObject({ checkout: null, manaBalance: 100 - INVITE_GIFT_MANA, invite: { status: 'pending', gift: 'mana', inviterMessage: 'またね', cancellable: true } });
    expect(await balance(a)).toBe(12);
    expect(mails).toContain('friend1@invgift.test');
    expect(await code(s.createByMember(a, 'friend2@invgift.test', undefined, undefined, 'mana'))).toBe('NO_MANA');
    expect((await s.listMine(a)).map((i) => i.email)).toEqual(['friend1@invgift.test']);
  });

  it('stripe: awaiting payment (not usable, no email) until paid; webhook and confirm settle it once', async () => {
    const a = await user('stripe', 12, true);
    const r = await s.createByMember(a, 'friend3@invgift.test', 'よろしく', undefined, 'stripe');
    expect(r.checkout).toMatchObject({ mode: 'stripe', sessionId: expect.stringMatching(/^cs_invgift_/) });
    expect(r.invite).toMatchObject({ status: 'awaiting_payment', gift: null });
    expect(mails).not.toContain('friend3@invgift.test');
    expect(await code(s.accept(r.invite.code, 'F', 1990))).toBe('INVITE_NOT_READY');
    const sessionId = r.checkout!.sessionId;
    // the webhook (twice, as Stripe may resend), then the page's confirm: one change, one email
    await paidHook!({ inviteId: sessions.get(sessionId)!, userId: a, sessionId });
    await paidHook!({ inviteId: sessions.get(sessionId)!, userId: a, sessionId });
    await expect(s.confirmGift(a, sessionId)).resolves.toMatchObject({ status: 'pending', gift: 'stripe' });
    expect(mails.filter((m) => m === 'friend3@invgift.test')).toHaveLength(1);
    // another member's session cannot settle it
    const b = await user('other', 12, true);
    expect(await paidHook!({ inviteId: sessions.get(sessionId)!, userId: b, sessionId })).toBeNull();
  });

  it('the invitee joins: the starter gem (88) is the gift, linked to the invitation; the letter is kept', async () => {
    const a = await user('giver', 12, true, 88);
    const r = await s.createByMember(a, 'joiner@invgift.test', '月で待ってる', undefined, 'mana');
    const j = await s.accept(r.invite.code, 'ジョイナー', 1995);
    expect(j.user).toMatchObject({ invitedByName: 'giver', invitedByMessage: '月で待ってる' });
    expect(await balance(j.user.id)).toBe(88);
    const [gem] = await q<{ delta: number; reason: string; ref_type: string; ref_id: string }>(sql`SELECT delta, reason, ref_type, ref_id FROM mana_ledger WHERE user_id = ${j.user.id}`);
    expect(gem).toMatchObject({ delta: 88, reason: 'starter_gem', ref_type: 'invite_gift' });
    // used: it cannot be taken back
    expect(await code(s.cancel(a, r.invite.code))).toBe('INVITE_NOT_CANCELLABLE');
  });

  it('cancel an unused invitation: 88 mana back once (never money); an unpaid one gives nothing back', async () => {
    const a = await user('cancel', 12, true, 88);
    const paid = await s.createByMember(a, 'unused@invgift.test', undefined, undefined, 'mana');
    expect(await balance(a)).toBe(0);
    await expect(s.cancel(a, paid.invite.code)).resolves.toMatchObject({ manaBack: 88, invite: { status: 'cancelled', cancellable: false } });
    expect(await balance(a)).toBe(88);
    expect(await code(s.cancel(a, paid.invite.code))).toBe('INVITE_NOT_CANCELLABLE');
    expect(await balance(a)).toBe(88);
    expect(await code(s.accept(paid.invite.code, 'X', 1990))).toBe('INVITE_EXPIRED');
    // not the inviter's
    const b = await user('cancel2', 12, true, 88);
    const other = await s.createByMember(b, 'unused2@invgift.test', undefined, undefined, 'mana');
    expect(await code(s.cancel(a, other.invite.code))).toBe('INVITE_NOT_FOUND');
    // an unpaid Stripe one: cancelled with nothing back — and if the payment still arrives, the 88 comes back as mana
    const unpaid = await s.createByMember(a, 'unpaid@invgift.test', undefined, undefined, 'stripe');
    await expect(s.cancel(a, unpaid.invite.code)).resolves.toMatchObject({ manaBack: 0 });
    const sid = unpaid.checkout!.sessionId;
    await paidHook!({ inviteId: sessions.get(sid)!, userId: a, sessionId: sid });
    await paidHook!({ inviteId: sessions.get(sid)!, userId: a, sessionId: sid });
    expect(await balance(a)).toBe(176);
    expect((await s.listMine(a)).find((i) => i.code === unpaid.invite.code)).toMatchObject({ status: 'cancelled', gift: 'stripe' });
  });

  it('grandfathered: an invitation of before (no gift) still works and gives the starter gem as always', async () => {
    await q(sql`INSERT INTO invites (code, email, inviter_name, expires_at) VALUES ('oldinvgift01', 'old@invgift.test', 'MIKIE⭐︎DRILL', ${new Date(Date.now() + 86400_000)})`);
    const j = await s.accept('oldinvgift01', 'オールド', 1990);
    expect(await balance(j.user.id)).toBe(88);
    const [gem] = await q<{ ref_type: string | null }>(sql`SELECT ref_type FROM mana_ledger WHERE user_id = ${j.user.id}`);
    expect(gem.ref_type).toBeNull();
  });
});
