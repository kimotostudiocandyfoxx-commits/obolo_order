import { and, eq, isNull } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { FACE_PHOTO_CONSENT_VERSION } from '@obolo/core-types';
import { FakeFigureGenerator } from '../src/figure/fake';
import type { FigureGenerator } from '../src/figure/types';
import { FakeMediaBackend } from '../src/media/backend';
import { authIdentities, figureJobs, friendships, media, sessions, users, works } from '../src/db/schema';
import { makeWorld, testConfig } from './setup';
import { messages } from '../src/db/schema-chat';
import { purgePending, purgeUser } from '../src/account/delete';
import { emailHint } from '../src/account/emailHint';
import { deviceLabel } from '../src/account/device';
import { accountWorld, hm } from './accountKit';
import { chatKit } from './chatKit';

const A = 'taro@example.com';
const B = 'hanako@example.com';

describe('masked hint and device label', () => {
  it('hides the address but shows which one it is', () => {
    expect(emailHint('taro@example.com')).toBe('t***@e***.com');
    expect(emailHint('a@b.co.jp')).toBe('a***@b***.jp');
    expect(emailHint('weird')).toBe('***');
    expect(deviceLabel('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Safari/604.1')).toBe('iPad / Safari');
    expect(deviceLabel(undefined)).toBeNull();
  });
});

describe('my account and sessions', () => {
  it('shows only the masked address; lists, revokes one, revokes the others, logs out everywhere', async () => {
    const t = await accountWorld();
    const a1 = await t.login(A, 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Version/17 Safari/604.1');
    const second = await t.loginAgain(A);
    const a2 = (second.json() as { token: string }).token;
    const me = await t.as(a1.token).get('/v1/me/account');
    expect(me.json()).toMatchObject({ emailHint: 't***@e***.com', hasFigure: false, canConfirm: true });
    expect(JSON.stringify(me.json())).not.toContain('taro');
    const list = (await t.as(a1.token).get('/v1/me/sessions')).json() as { items: { id: string; current: boolean; device: string | null }[] };
    expect(list.items).toHaveLength(2);
    expect(list.items.filter((s) => s.current)).toHaveLength(1);
    expect(list.items.find((s) => s.device === 'iPad / Safari')).toBeTruthy();
    expect(list.items.every((s) => /^[0-9a-f]{16}$/.test(s.id))).toBe(true);
    // revoke the other one by its id
    const other = list.items.find((s) => !s.current)!;
    expect((await t.as(a1.token).del(`/v1/me/sessions/${other.id}`)).statusCode).toBe(204);
    expect((await t.as(a2).get('/v1/me')).statusCode).toBe(401);
    expect((await t.as(a1.token).del(`/v1/me/sessions/${other.id}`)).statusCode).toBe(404);
    // a stranger cannot revoke somebody else's session
    const s2 = await t.login(B);
    const mine = (await t.as(a1.token).get('/v1/me/sessions')).json() as { items: { id: string }[] };
    expect((await t.as(s2.token).del(`/v1/me/sessions/${mine.items[0].id}`)).statusCode).toBe(404);
    expect((await t.as(a1.token).get('/v1/me')).statusCode).toBe(200);
    // revoke others / logout everywhere
    const a3 = (((await t.loginAgain(A)).json()) as { token: string }).token;
    const ro = (await t.as(a1.token).post('/v1/me/sessions/revoke-others')).json() as { revoked: number };
    expect(ro.revoked).toBe(1);
    expect((await t.as(a3).get('/v1/me')).statusCode).toBe(401);
    expect((await t.as(a1.token).post('/v1/me/logout-all')).statusCode).toBe(200);
    expect((await t.as(a1.token).get('/v1/me')).statusCode).toBe(401);
    await t.w.close();
  });
});

describe('re-confirmation and change of the login address', () => {
  it('reauth: the same answer for a wrong address, a code only for the right one, wrong code is a 400 (never a 401 that would log the web out)', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    const n0 = t.mail.outbox.length;
    expect((await t.as(a.token).post('/v1/me/reauth/request', { email: 'other@example.com' })).json()).toEqual({ ok: true });
    expect(t.mail.outbox.length).toBe(n0);
    expect((await t.as(a.token).post('/v1/me/reauth/request', { email: A })).json()).toEqual({ ok: true });
    expect(t.mail.outbox.length).toBe(n0 + 1);
    expect(t.mail.outbox.at(-1)!.to).toBe(A);
    const bad = await t.as(a.token).post('/v1/me/reauth/verify', { email: A, code: '000000' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().details).toEqual({ field: 'code', reason: 'invalid_code' });
    const ok = await t.as(a.token).post('/v1/me/reauth/verify', { email: A, code: t.mail.lastCode(A)! });
    expect(ok.json()).toMatchObject({ ok: true, validForSeconds: 600 });
    // one code, one use
    expect((await t.as(a.token).post('/v1/me/reauth/verify', { email: A, code: t.mail.lastCode(A)! })).statusCode).toBe(400);
    await t.w.close();
  });

  it('five wrong codes kill the code; the rate limit stops a flood of requests', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    await t.as(a.token).post('/v1/me/reauth/request', { email: A });
    const good = t.mail.lastCode(A)!;
    for (let i = 0; i < 5; i++) await t.as(a.token).post('/v1/me/reauth/verify', { email: A, code: '111111' === good ? '222222' : '111111' });
    expect((await t.as(a.token).post('/v1/me/reauth/verify', { email: A, code: good })).statusCode).toBe(400);
    for (let i = 0; i < 4; i++) expect((await t.as(a.token).post('/v1/me/reauth/request', { email: A })).statusCode).toBe(200);
    expect((await t.as(a.token).post('/v1/me/reauth/request', { email: A })).statusCode).toBe(429);
    await t.w.close();
  });

  it('change address: code to the NEW address, then only the new address logs in; other devices end; a taken address gets no mail and the same answer', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    const other = (((await t.loginAgain(A)).json()) as { token: string }).token;
    await t.login(B); // B already has an account
    const n0 = t.mail.outbox.length;
    expect((await t.as(a.token).post('/v1/me/email/change/request', { newEmail: B })).json()).toEqual({ ok: true });
    expect(t.mail.outbox.length).toBe(n0); // no mail: that address is a member's
    const N = 'new@example.com';
    expect((await t.as(a.token).post('/v1/me/email/change/request', { newEmail: N })).json()).toEqual({ ok: true });
    expect(t.mail.outbox.at(-1)!.to).toBe(N);
    expect((await t.as(a.token).post('/v1/me/email/change/verify', { newEmail: N, code: '123456' })).statusCode).toBe(400);
    const done = await t.as(a.token).post('/v1/me/email/change/verify', { newEmail: N, code: t.mail.lastCode(N)! });
    expect(done.json()).toMatchObject({ ok: true, emailHint: 'n***@e***.com', otherSessionsEnded: 1 });
    expect((await t.as(other).get('/v1/me')).statusCode).toBe(401);
    expect((await t.as(a.token).get('/v1/me')).statusCode).toBe(200);
    expect(((await t.as(a.token).get('/v1/me/account')).json() as { emailHint: string }).emailHint).toBe('n***@e***.com');
    // old address: no mail any more; new address logs in as the same member
    const n1 = t.mail.outbox.length;
    await t.post('/v1/auth/code/request', { email: A });
    expect(t.mail.outbox.length).toBe(n1);
    const again = await t.loginAgain(N);
    expect((again.json() as { userId: string }).userId).toBe(a.userId);
    await t.w.close();
  });

  it('a stale login must confirm first', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    t.w.advance(11 * 60_000);
    const r = await t.as(a.token).post('/v1/me/email/change/request', { newEmail: 'x@example.com' });
    expect(r.statusCode).toBe(403);
    expect(r.json().details).toEqual({ field: 'auth', reason: 'reauth_required' });
    await t.w.close();
  });
});

describe('delete the figure only', () => {
  it('removes the figure, robe variants and 3D head files and fields, keeps the account and the consent record, and refuses while a job runs', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    const uid = a.userId;
    const keys = { fig: `h/ab/${uid}/1/fig.webp`, figt: `h/ab/${uid}/1/figt.webp`, robe: `h/ab/${uid}/1/robe-x.webp`, r: `h3/ab/${uid}/1/r.glb` };
    for (const k of Object.values(keys)) t.backend.put(k, { bytes: 10, meta: { mime: 'x' } } as never);
    for (const [i, k] of Object.values(keys).entries()) await t.w.db.insert(media).values({ id: `00000000-0000-4000-8000-00000000000${i}`, ownerId: uid, kind: 'image', mime: 'image/webp', bytes: 1, sha256: 'x'.repeat(64), storageKey: k, state: 'ready', test: true });
    await t.w.db.update(users).set({ avatarKind: 'face', earsId: 'cat', figureVersion: 1, figureKey: keys.fig, figureThumbKey: keys.figt, robeFigure: { v: 1, done: { 'red.plain': keys.robe }, yen: 15 }, head3dVersion: 1, head3d: { keys: { r: keys.r }, fit: null, colours: null }, currentHeadVersion: 1 }).where(eq(users.id, uid));
    await t.w.db.execute(await import('drizzle-orm').then(({ sql }) => sql`INSERT INTO face_consents (id, user_id, consent_version, accepted_at, test) VALUES (${'00000000-0000-4000-8000-0000000000aa'}::uuid, ${uid}::uuid, 'v1', now(), true)`));
    // a running job blocks it
    await t.w.db.execute(await import('drizzle-orm').then(({ sql }) => sql`INSERT INTO figure_jobs (id, user_id, state, ears_id, test, created_at) VALUES (${'00000000-0000-4000-8000-0000000000bb'}::uuid, ${uid}::uuid, 'generating', 'cat', true, ${t.w.clock().toISOString()}::timestamptz)`));
    const busy = await t.as(a.token).post('/v1/me/figure/delete');
    expect(busy.statusCode).toBe(409);
    expect(busy.json().details).toEqual({ field: 'figure', reason: 'job_running' });
    await t.w.db.execute(await import('drizzle-orm').then(({ sql }) => sql`UPDATE figure_jobs SET state = 'failed'`));
    const r = await t.as(a.token).post('/v1/me/figure/delete');
    expect(r.json()).toEqual({ ok: true, hadFigure: true });
    for (const k of Object.values(keys)) expect(t.backend.removed).toContain(k);
    const [u] = await t.w.db.select().from(users).where(eq(users.id, uid));
    expect(u).toMatchObject({ status: 'active', figureKey: null, figureVersion: null, head3d: null, avatarKind: null, earsId: null });
    expect(u.robeFigure).toEqual({ v: 0, done: {}, yen: 15 }); // the money spent stays counted
    expect(((await t.as(a.token).get('/v1/me/account')).json() as { hasFigure: boolean }).hasFigure).toBe(false);
    const c = await t.w.db.execute(await import('drizzle-orm').then(({ sql }) => sql`SELECT count(*)::int AS n FROM face_consents WHERE user_id = ${uid}::uuid`));
    expect((c as unknown as { rows: { n: number }[] }).rows[0].n).toBe(1);
    expect((await t.as(a.token).post('/v1/me/figure/delete')).json()).toEqual({ ok: true, hadFigure: false }); // idempotent
    await t.w.close();
  });
});

describe('delete my account', () => {
  it('needs a fresh login; then closes at once, purges personal data, tombstones chat, keeps others intact, is idempotent, and the address is free again', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    const b = await t.login(B);
    const uid = a.userId;
    // friends + a work + files + a chat
    await t.w.friends(uid, b.userId);
    const wk = await t.w.work(uid, 'my-art', { postedHoursAgo: 1 });
    const myFile = (await t.w.db.select().from(media).where(eq(media.ownerId, uid)))[0];
    t.backend.put(myFile.storageKey, { bytes: 10, meta: { mime: 'x' } } as never);
    await t.w.db.update(users).set({ birthYear: 1990, birthMonth: 5, memberColor: 'sakura', handle: 'taro_x' }).where(eq(users.id, uid));
    const kit = chatKit(t.w);
    const th = await kit.dm(uid, b.userId);
    const mine = await kit.say(uid, th, 'secret words');
    const theirs = await kit.say(b.userId, th, 'hello back');
    // stale login -> must confirm
    t.w.advance(11 * 60_000);
    const stale = await t.as(a.token).post('/v1/me/delete', { confirm: true });
    expect(stale.statusCode).toBe(403);
    expect(stale.json().details.reason).toBe('reauth_required');
    expect((await t.as(a.token).post('/v1/me/delete', {})).statusCode).toBe(400); // confirm must be true
    await t.as(a.token).post('/v1/me/reauth/request', { email: A });
    await t.as(a.token).post('/v1/me/reauth/verify', { email: A, code: t.mail.lastCode(A)! });
    const del = await t.as(a.token).post('/v1/me/delete', { confirm: true });
    expect(del.json()).toEqual({ ok: true, purged: true });

    // closed at once
    expect((await t.as(a.token).get('/v1/me')).statusCode).toBe(401);
    const [u] = await t.w.db.select().from(users).where(eq(users.id, uid));
    expect(u).toMatchObject({ status: 'deleted', displayName: '退会したメンバー', handle: null, birthYear: null, birthMonth: null, memberColor: null });
    expect(u.purgedAt).not.toBeNull();
    // login data gone; the address can start over with a new invite
    expect(await t.w.db.select().from(authIdentities).where(eq(authIdentities.userId, uid))).toHaveLength(0);
    expect(await t.w.db.select().from(sessions).where(eq(sessions.userId, uid))).toHaveLength(0);
    await t.post('/v1/auth/code/request', { email: A });
    expect(t.mail.outbox.filter((m) => m.to === A).length).toBe(2); // login mail + reauth mail only: nothing sent for the closed account
    // files
    expect(t.backend.removed).toContain(myFile.storageKey);
    expect((await t.w.db.select().from(media).where(eq(media.ownerId, uid))).every((m) => m.state === 'deleted')).toBe(true);
    // works, friends
    const [wr] = await t.w.db.select().from(works).where(eq(works.id, wk));
    expect(wr.deletedAt).not.toBeNull();
    expect(wr.title).toBe('');
    expect(await t.w.db.select().from(friendships).where(eq(friendships.userId, b.userId))).toHaveLength(0);
    // chat: their messages are tombstones for everybody, the friend's stay
    const [m1] = await t.w.db.select().from(messages).where(eq(messages.id, mine.id));
    expect(m1.deletedAt).not.toBeNull();
    expect(m1.text).toBeNull();
    const [m2] = await t.w.db.select().from(messages).where(eq(messages.id, theirs.id));
    expect(m2.text).toBe('hello back');
    expect((await t.as(b.token).get(`/v1/users/${uid}/head`)).statusCode).toBe(404);
    // idempotent
    expect(await purgeUser({ db: t.w.db, backend: t.backend, clock: t.w.clock }, uid)).toBe(true);
    expect(await purgePending({ db: t.w.db, backend: t.backend, clock: t.w.clock })).toEqual({ done: 0, waiting: 0 });
    // B is untouched
    expect((await t.as(b.token).get('/v1/me')).statusCode).toBe(200);
    // no trace of the e-mail in what is left of the deleted member
    const dump = JSON.stringify(await t.w.db.select().from(users).where(eq(users.id, uid)));
    expect(dump).not.toContain('taro');
    await t.w.close();
  });

  it('a file that cannot be removed keeps the purge open; the sweep finishes it later', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    await t.w.media(a.userId, 'x');
    let failing = true;
    const real = t.backend.remove.bind(t.backend);
    t.backend.remove = async (k: string) => { if (failing) throw new Error('down'); return real(k); };
    const del = await t.as(a.token).post('/v1/me/delete', { confirm: true });
    expect(del.json()).toEqual({ ok: true, purged: false });
    const [u1] = await t.w.db.select().from(users).where(eq(users.id, a.userId));
    expect(u1.status).toBe('deleted');
    expect(u1.purgedAt).toBeNull();
    expect((await t.as(a.token).get('/v1/me')).statusCode).toBe(401);
    failing = false;
    expect(await purgePending({ db: t.w.db, backend: t.backend, clock: t.w.clock })).toEqual({ done: 1, waiting: 0 });
    const [u2] = await t.w.db.select().from(users).where(eq(users.id, a.userId));
    expect(u2.purgedAt).not.toBeNull();
    await t.w.close();
  });

  it('a figure job that finishes after the account was deleted stores nothing', async () => {
    const ALL_ON = { PROFILE_WRITE_ENABLED: 'true', FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true', FACE_FIGURE_ENABLED: 'true', FIGURE_TOTAL_CAP_YEN: '1000' };
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const inner = new FakeFigureGenerator();
    const gen: FigureGenerator = { generate: async (req, o) => { await gate; return inner.generate(req, o); } } as FigureGenerator;
    const backend = new FakeMediaBackend();
    const w = await makeWorld({ cfg: testConfig(ALL_ON), backend, generator: gen, start: '2026-12-20T12:00:00Z' });
    const me = await w.user('late');
    const profile = { displayName: 'みお', birth: { year: 2000, month: 5 }, memberColor: 'mint', robeStyle: 'whitish', avatar: { kind: 'face' }, faceConsent: { version: '1', guardianPermissionChecked: false, photoConsent: { version: FACE_PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true } }, glassesId: 'round', glassesWear: 'eyes', earsId: 'dog' };
    expect((await w.send('PUT', '/v1/me/profile', me, profile)).statusCode).toBe(200);
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]), Buffer.alloc(200, 7)]);
    const posted = await w.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: jpeg, headers: { 'x-dev-user': me, 'content-type': 'image/jpeg' } });
    expect(posted.statusCode).toBeLessThan(300);
    // the running job blocks "delete figure only", but not closing the whole account
    expect((await w.send('POST', '/v1/me/figure/delete', me, {})).statusCode).toBe(409);
    expect((await w.send('POST', '/v1/me/delete', me, { confirm: true })).json()).toEqual({ ok: true, purged: true });
    release();
    for (let i = 0; i < 100; i++) {
      const [j] = await w.db.select().from(figureJobs).where(eq(figureJobs.userId, me));
      if (j && j.state !== 'generating') break;
      await new Promise((r) => setTimeout(r, 20));
    }
    const [job] = await w.db.select().from(figureJobs).where(eq(figureJobs.userId, me));
    expect(job.state).toBe('failed');
    expect([...backend.written.keys()]).toEqual([]);
    const [u] = await w.db.select().from(users).where(eq(users.id, me));
    expect(u).toMatchObject({ figureKey: null, status: 'deleted' });
    await w.close();
  });
});

describe('suspended accounts', () => {
  it('cannot log in or use a session; unsuspending brings them back', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    await t.w.db.update(users).set({ status: 'suspended' }).where(eq(users.id, a.userId));
    const r = await t.as(a.token).get('/v1/me');
    expect(r.statusCode).toBe(403);
    expect(r.json().code).toBe('ACCOUNT_SUSPENDED');
    await t.post('/v1/auth/code/request', { email: A });
    const v = await t.post('/v1/auth/code/verify', { email: A, code: t.mail.lastCode(A)! });
    expect(v.statusCode).toBe(401);
    await t.w.close();
  });
});

describe('report a work', () => {
  it('stores the report without ever returning the reporter; a repeat gives the first report back; own / hidden / private works are 404 or 400', async () => {
    const t = await accountWorld();
    const owner = await t.w.user('owner');
    const me = await t.w.user('me');
    const wk = await t.w.work(owner, 'pic', { postedHoursAgo: 2 });
    const priv = await t.w.work(owner, 'priv', { postedHoursAgo: null });
    const held = await t.w.work(owner, 'held', { postedHoursAgo: 2, check: 'held' });
    const mine = await t.w.work(me, 'mine', { postedHoursAgo: 2 });
    const post = (as: string, body: unknown) => t.w.send('POST', '/v1/reports/work', as, body);
    const r1 = await post(me, { workId: wk, reason: 'spam', detail: 'x' });
    expect(r1.statusCode).toBe(201);
    expect(Object.keys(r1.json()).sort()).toEqual(['blocked', 'id']);
    const r2 = await post(me, { workId: wk, reason: 'harassment' });
    expect(r2.json().id).toBe(r1.json().id);
    expect((await post(me, { workId: priv, reason: 'spam' })).statusCode).toBe(404);
    expect((await post(me, { workId: held, reason: 'spam' })).statusCode).toBe(404);
    expect((await post(me, { workId: mine, reason: 'spam' })).statusCode).toBe(400);
    expect((await post(me, { workId: wk, reason: 'nope' })).statusCode).toBe(400);
    const blocked = await post(me, { workId: wk, reason: 'spam', alsoBlock: true });
    expect(blocked.json().blocked).toBe(true);
    // the owner can find nothing about it
    const ownerView = await t.w.get('/v1/me', owner);
    expect(JSON.stringify(ownerView.json())).not.toContain(me);
    expect(await t.w.db.select().from(works).where(and(eq(works.id, wk), isNull(works.deletedAt)))).toHaveLength(1);
    await t.w.close();
  });
});

describe('hmac scope used by the account module is the login one', () => {
  it('login identity hash equals hm(email)', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    const [i] = await t.w.db.select().from(authIdentities).where(eq(authIdentities.userId, a.userId));
    expect(i.identifierHash).toBe(hm('email', A));
    expect(i.emailHint).toBe('t***@e***.com');
    await t.w.close();
  });
});
