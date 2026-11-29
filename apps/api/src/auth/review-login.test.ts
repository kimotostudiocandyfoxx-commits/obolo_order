import { HttpException } from '@nestjs/common';
import { JOURNEY_DONE, REVIEW_USERNAME } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import type { AppConfig } from '../config';
import type { Database } from '../db/db';
import { users, wallets } from '../db/schema';
import type { EmailSender } from '../infra/email';
import { MemoryKv } from '../infra/kv';
import { AuthController } from './auth.controller';
import { AuthGuard, sessionKey } from './auth.guard';
import { AuthService } from './auth.service';
import { REVIEWER_EMAIL, REVIEWER_NAME, isReviewerToken, reviewerMay } from './reviewer';

type Row = typeof users.$inferSelect;
const PASSWORD = 'correct horse battery staple';

/** a users + wallets table in memory, enough for the review login (insert … on conflict do nothing, select, update) */
function fakeDb() {
  const state = { users: [] as Row[], wallets: new Set<string>(), inserts: 0 };
  let n = 0;
  const db = {
    insert: (t: unknown) => ({
      values: (v: Partial<Row> & { userId?: string }) => ({
        onConflictDoNothing: async () => {
          if (t === wallets) return void state.wallets.add(v.userId!);
          if (state.users.some((u) => u.email === v.email)) return;
          state.inserts++;
          state.users.push({ id: `u${++n}`, createdAt: new Date(), suspendedAt: null, bio: '', country: 'JP', ...v } as Row);
        },
      }),
    }),
    select: () => ({ from: () => ({ where: async () => state.users.filter((u) => u.email === REVIEWER_EMAIL) }) }),
    update: () => ({
      set: (v: Partial<Row>) => ({
        where: () => ({
          returning: async () => {
            const u = state.users.find((x) => x.email === REVIEWER_EMAIL)!;
            Object.assign(u, v);
            return [u];
          },
        }),
      }),
    }),
  };
  return { state, db: { write: db, read: db } as unknown as Database };
}

function setup(password?: string) {
  const kv = new MemoryKv();
  const { state, db } = fakeDb();
  const cfg = { REVIEW_LOGIN_PASSWORD: password, SESSION_TTL_DAYS: 30 } as unknown as AppConfig;
  const auth = new AuthService(cfg, kv, { send: async () => undefined } as unknown as EmailSender, db);
  return { kv, state, auth, ctl: new AuthController(auth, kv) };
}

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof HttpException ? (e.getResponse() as { error: { code: string } }).error.code : String(e);
  }
};

describe('review login (payment providers)', () => {
  it('is not there without REVIEW_LOGIN_PASSWORD (404), not even with the right username', async () => {
    const { ctl, state } = setup(undefined);
    expect(await code(ctl.reviewLogin({ username: REVIEW_USERNAME, password: '' }, '1.1.1.1'))).toBe('NOT_FOUND');
    expect(await code(ctl.reviewLogin({ username: REVIEW_USERNAME, password: 'anything' }, '1.1.1.1'))).toBe('NOT_FOUND');
    expect(state.users).toHaveLength(0);
  });

  it('refuses a wrong password or a wrong username, and makes no account', async () => {
    const { ctl, state } = setup(PASSWORD);
    expect(await code(ctl.reviewLogin({ username: REVIEW_USERNAME, password: 'wrong' }, '1.1.1.1'))).toBe('REVIEW_LOGIN_INVALID');
    expect(await code(ctl.reviewLogin({ username: 'someone', password: PASSWORD }, '1.1.1.1'))).toBe('REVIEW_LOGIN_INVALID');
    expect(state.users).toHaveLength(0);
  });

  it('allows 5 tries per 10 minutes per address, then 429 even with the right password', async () => {
    const { ctl } = setup(PASSWORD);
    for (let i = 0; i < 5; i++) expect(await code(ctl.reviewLogin({ username: REVIEW_USERNAME, password: `no${i}` }, '2.2.2.2'))).toBe('REVIEW_LOGIN_INVALID');
    expect(await code(ctl.reviewLogin({ username: REVIEW_USERNAME, password: PASSWORD }, '2.2.2.2'))).toBe('RATE_LIMITED');
    // another address still gets in
    expect(await code(ctl.reviewLogin({ username: REVIEW_USERNAME, password: PASSWORD }, '3.3.3.3'))).toBe('ok');
  });

  it('signs in the one reviewer account (made once, then reused), an adult, at the payment step', async () => {
    const { ctl, kv, state } = setup(PASSWORD);
    const a = await ctl.reviewLogin({ username: ` ${REVIEW_USERNAME} `, password: PASSWORD }, '4.4.4.4');
    expect(a.kind).toBe('member');
    expect(a.user.email).toBe(REVIEWER_EMAIL);
    expect(a.user.displayName).toBe(REVIEWER_NAME);
    expect(a.user.journeyDay).toBe(JOURNEY_DONE);
    expect(a.user.orderedAt).toBeNull();
    expect(a.user.birthYear).toBe(1990);
    expect(a.user.child).toBe(false);
    expect(isReviewerToken(a.token)).toBe(true);
    expect(await kv.get(sessionKey(a.token))).toBe(a.user.id);
    expect(state.wallets.has(a.user.id)).toBe(true);

    // paid (or moved) since: the next login puts it back at the payment, same account
    Object.assign(state.users[0], { orderedAt: new Date(), journeyDay: JOURNEY_DONE + 5, subscriptionStatus: 'active' });
    const b = await ctl.reviewLogin({ username: REVIEW_USERNAME, password: PASSWORD }, '4.4.4.4');
    expect(b.user.id).toBe(a.user.id);
    expect(b.token).not.toBe(a.token);
    expect(state.inserts).toBe(1);
    expect(state.users).toHaveLength(1);
    expect(b.user.journeyDay).toBe(JOURNEY_DONE);
    expect(b.user.orderedAt).toBeNull();
  });

  it('the reviewer email can never get a login code', async () => {
    const { auth } = setup(PASSWORD);
    expect(await code(auth.requestCode(REVIEWER_EMAIL, 'ja'))).toBe('NOT_INVITED');
  });

  it('a reviewer session is read-only apart from agreeing, paying and logging out', async () => {
    const { ctl, kv } = setup(PASSWORD);
    const { token } = await ctl.reviewLogin({ username: REVIEW_USERNAME, password: PASSWORD }, '5.5.5.5');
    const guard = new AuthGuard(kv);
    const run = (method: string, path: string) =>
      code(Promise.resolve().then(() => guard.canActivate({ switchToHttp: () => ({ getRequest: () => ({ method, path, headers: { authorization: `Bearer ${token}` } }) }) } as never)));
    expect(await run('GET', '/me')).toBe('ok');
    expect(await run('POST', '/me/order/checkout')).toBe('ok');
    expect(await run('POST', '/me/order/confirm')).toBe('ok');
    expect(await run('POST', '/me/consent')).toBe('ok');
    expect(await run('POST', '/me/order')).toBe('REVIEWER_READ_ONLY'); // the demo order
    expect(await run('POST', '/invites')).toBe('REVIEWER_READ_ONLY');
    expect(await run('POST', '/dachi/threads/x/messages')).toBe('REVIEWER_READ_ONLY');
    expect(await run('PATCH', '/me')).toBe('REVIEWER_READ_ONLY');
    expect(reviewerMay('POST', '/me/order/checkout/')).toBe(true);
    // an ordinary session is untouched
    await kv.set(sessionKey('a'.repeat(43)), 'member', 60);
    expect(isReviewerToken('a'.repeat(43))).toBe(false);
  });
});
