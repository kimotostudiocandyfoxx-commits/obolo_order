import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { invites, users, works } from '../src/db/schema';
import { adminAudit } from '../src/db/schema-account';
import { messages } from '../src/db/schema-chat';
import { loadConfig } from '../src/config';
import { startOfJstDay } from '../src/admin/service';
import { ADMIN_TOKEN, accountWorld } from './accountKit';
import { chatKit } from './chatKit';
import { makeWorld, testConfig } from './setup';

const A = 'taro@example.com';
const B = 'hanako@example.com';

describe('admin API: access', () => {
  it('without ADMIN_TOKEN the routes do not exist; the token must be at least 32 characters', async () => {
    const w = await makeWorld({ cfg: testConfig() });
    for (const u of ['/v1/admin/stats', '/v1/admin/reports', '/v1/admin/invites']) expect((await w.app.inject({ method: 'GET', url: u, headers: { 'x-admin-token': 'a'.repeat(40) } })).statusCode).toBe(404);
    await w.close();
    expect(() => loadConfig({ CORE_ENV: 'test', DATABASE_URL: 'x', ADMIN_TOKEN: 'short' })).toThrow(/ADMIN_TOKEN/);
  });

  it('a wrong or missing token is 401 and logged; ten wrong tries lock that address out, even for the right token, until the window passes', async () => {
    const t = await accountWorld();
    expect((await t.w.app.inject({ method: 'GET', url: '/v1/admin/stats' })).statusCode).toBe(401);
    for (let i = 0; i < 8; i++) expect((await t.admin('GET', '/v1/admin/stats', undefined, 'wrong' + i)).statusCode).toBe(401);
    expect((await t.admin('GET', '/v1/admin/stats')).statusCode).toBe(200); // 9 wrong tries so far: not locked yet
    expect((await t.admin('GET', '/v1/admin/stats', undefined, 'wrong')).statusCode).toBe(401);
    const locked = await t.admin('GET', '/v1/admin/stats');
    expect(locked.statusCode).toBe(429);
    t.w.advance(11 * 60_000);
    expect((await t.admin('GET', '/v1/admin/stats')).statusCode).toBe(200);
    const rows = await t.w.db.select().from(adminAudit).where(eq(adminAudit.action, 'auth_failed'));
    expect(rows.length).toBe(10);
    expect(JSON.stringify(rows)).not.toContain('wrong');
    await t.w.close();
  });

  it('the admin token is also not accepted as a member login, and CORS lets the header through', async () => {
    const t = await accountWorld();
    expect((await t.w.app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: `Bearer ${ADMIN_TOKEN}` } })).statusCode).toBe(401);
    const pre = await t.w.app.inject({ method: 'OPTIONS', url: '/v1/admin/stats', headers: { origin: 'https://obolo.life', 'access-control-request-method': 'GET' } });
    expect(pre.headers['access-control-allow-headers']).toContain('x-admin-token');
    await t.w.close();
  });
});

describe('admin API: stats and invites', () => {
  it('counts only; mint shows codes once, the list shows status only (never codes or who used them); revoke works; a revoked or used invite cannot sign up', async () => {
    const t = await accountWorld();
    const mint = await t.admin('POST', '/v1/admin/invites', { count: 3, days: 30, note: 'first' });
    expect(mint.statusCode).toBe(201);
    const codes = (mint.json() as { codes: string[] }).codes;
    expect(codes).toHaveLength(3);
    const list = (await t.admin('GET', '/v1/admin/invites')).json() as { items: { id: string; status: string }[] };
    expect(list.items).toHaveLength(3);
    expect(list.items.every((i) => i.status === 'open')).toBe(true);
    const dump = JSON.stringify(list);
    for (const c of codes) expect(dump).not.toContain(c.replace('-', ''));
    expect(dump).not.toContain('usedBy');
    // revoke #1, use #2
    expect((await t.admin('POST', `/v1/admin/invites/${list.items[0].id}/revoke`)).statusCode).toBe(200);
    await t.post('/v1/auth/code/request', { email: A, inviteCode: codes[1] });
    await t.post('/v1/auth/code/verify', { email: A, code: t.mail.lastCode(A)! });
    const [row] = await t.w.db.select().from(invites).where(eq(invites.id, list.items[1].id));
    const byState = async (s: string) => ((await t.admin('GET', `/v1/admin/invites?state=${s}`)).json() as { items: unknown[] }).items.length;
    expect([await byState('open'), await byState('used'), await byState('revoked')]).toEqual([row.usedAt ? 1 : 2, row.usedAt ? 1 : 0, 1]);
    // the revoked code cannot make an account
    await t.post('/v1/auth/code/request', { email: B, inviteCode: codes[0] });
    expect(t.mail.lastCode(B)).toBeNull();
    expect((await t.admin('POST', `/v1/admin/invites/${list.items[0].id}/revoke`)).statusCode).toBe(200); // repeatable
    const used = list.items.find((i) => i.id === row.id)!;
    expect((await t.admin('POST', `/v1/admin/invites/${used.id}/revoke`)).statusCode).toBe(row.usedAt ? 409 : 200);
    expect((await t.admin('POST', '/v1/admin/invites', { count: 0 })).statusCode).toBe(400);
    const s = (await t.admin('GET', '/v1/admin/stats')).json();
    expect(s).toMatchObject({ members: 1, signedUpToday: 1, invitesUsed: 1, invitesOpen: 1, reportsOpen: 0 });
    expect(Object.keys(s).sort()).toEqual(['deletionPending', 'invitesOpen', 'invitesUsed', 'mana', 'members', 'recoveriesWaiting', 'reportsOpen', 'signedUpToday', 'suspended']);
    const a = (await t.admin('GET', '/v1/admin/audit')).json() as { items: { action: string }[] };
    expect(a.items.map((i) => i.action)).toContain('invites.mint');
    await t.w.close();
  });

  it('"today" is the Japanese day', () => {
    expect(startOfJstDay(new Date('2026-12-22T14:59:00Z')).toISOString()).toBe('2026-12-21T15:00:00.000Z');
    expect(startOfJstDay(new Date('2026-12-22T15:01:00Z')).toISOString()).toBe('2026-12-22T15:00:00.000Z');
  });
});

describe('admin API: reports and actions', () => {
  it('lists reports without the reporter; hides a message / a work; marks handled; suspends (sessions end, cannot log in); restores; audit rows', async () => {
    const t = await accountWorld();
    const bad = await t.login(A);
    const rep = await t.login(B);
    await t.w.friends(bad.userId, rep.userId);
    const kit = chatKit(t.w);
    const th = await kit.dm(bad.userId, rep.userId);
    const m = await kit.say(bad.userId, th, 'rude words here');
    const wk = await t.w.work(bad.userId, 'bad-art', { postedHoursAgo: 1 });
    expect((await t.as(rep.token).post('/v1/reports', { messageId: m.id, reason: 'harassment', detail: 'please look' })).statusCode).toBe(201);
    expect((await t.as(rep.token).post('/v1/reports/work', { workId: wk, reason: 'sexual' })).statusCode).toBe(201);
    expect((await t.as(rep.token).post('/v1/reports', { userId: bad.userId, reason: 'spam' })).statusCode).toBe(201);
    const list = (await t.admin('GET', '/v1/admin/reports')).json() as { items: { id: string; kind: string; message: { id: string; text: string; hidden: boolean } | null; work: { id: string; hidden: boolean } | null; target: { userId: string } | null; reportsAboutThisPerson: number }[] };
    expect(list.items.map((i) => i.kind).sort()).toEqual(['message', 'user', 'work']);
    const dump = JSON.stringify(list);
    expect(dump).not.toContain(rep.userId);
    expect(dump).not.toContain('reporter');
    const msgItem = list.items.find((i) => i.kind === 'message')!;
    expect(msgItem.message!.text).toBe('rude words here');
    expect(msgItem.reportsAboutThisPerson).toBe(3);
    expect(((await t.admin('GET', '/v1/admin/stats')).json() as { reportsOpen: number }).reportsOpen).toBe(3);

    // hide the message
    expect((await t.admin('POST', `/v1/admin/messages/${m.id}/hide`)).statusCode).toBe(200);
    const [mr] = await t.w.db.select().from(messages).where(eq(messages.id, m.id));
    expect(mr.text).toBeNull();
    expect(mr.deletedAt).not.toBeNull();
    // hide the work: others get 404, the owner's own view is unchanged
    expect((await t.as(rep.token).get(`/v1/works/${wk}`)).statusCode).toBe(200);
    expect((await t.admin('POST', `/v1/admin/works/${wk}/hide`)).statusCode).toBe(200);
    expect((await t.as(rep.token).get(`/v1/works/${wk}`)).statusCode).toBe(404);
    expect((await t.admin('POST', `/v1/admin/works/${wk}/unhide`)).statusCode).toBe(200);
    expect((await t.as(rep.token).get(`/v1/works/${wk}`)).statusCode).toBe(200);
    await t.admin('POST', `/v1/admin/works/${wk}/hide`);
    expect((await t.w.db.select().from(works).where(eq(works.id, wk)))[0].checkState).toBe('held');
    // mark handled
    expect((await t.admin('POST', `/v1/admin/reports/${msgItem.id}`, { state: 'actioned' })).statusCode).toBe(200);
    expect((await t.admin('POST', `/v1/admin/reports/${msgItem.id}`, { state: 'open' })).statusCode).toBe(400);
    expect(((await t.admin('GET', '/v1/admin/reports?state=open')).json() as { items: unknown[] }).items).toHaveLength(2);
    expect(((await t.admin('GET', '/v1/admin/reports?state=all')).json() as { items: unknown[] }).items).toHaveLength(3);

    // suspend
    expect((await t.admin('POST', `/v1/admin/accounts/${bad.userId}/suspend`, { note: 'repeat' })).statusCode).toBe(200);
    expect((await t.as(bad.token).get('/v1/me')).statusCode).toBe(401); // the sessions were revoked
    expect((await t.as(bad.token).post(`/v1/threads/${th}/messages`, { kind: 'text', text: 'x' })).statusCode).toBe(401);
    await t.post('/v1/auth/code/request', { email: A });
    expect((await t.post('/v1/auth/code/verify', { email: A, code: t.mail.lastCode(A)! })).statusCode).toBe(401);
    expect((await t.as(rep.token).get(`/v1/users/${bad.userId}/head`)).statusCode).toBe(404); // not visible to others
    expect(((await t.admin('GET', '/v1/admin/stats')).json() as { suspended: number }).suspended).toBe(1);
    // restore
    expect((await t.admin('POST', `/v1/admin/accounts/${bad.userId}/unsuspend`)).statusCode).toBe(200);
    t.w.advance(70_000);
    await t.post('/v1/auth/code/request', { email: A });
    expect((await t.post('/v1/auth/code/verify', { email: A, code: t.mail.lastCode(A)! })).statusCode).toBe(200);

    const audit = ((await t.admin('GET', '/v1/admin/audit?limit=50')).json() as { items: { action: string; detail: Record<string, unknown> }[] }).items.map((i) => i.action);
    for (const a of ['messages.hide', 'works.hide', 'works.unhide', 'reports.mark', 'accounts.suspend', 'accounts.unsuspend']) expect(audit).toContain(a);
    expect(JSON.stringify(await t.w.db.select().from(adminAudit))).not.toContain('rude words');
    expect((await t.admin('POST', `/v1/admin/accounts/${'0'.repeat(8)}-0000-4000-8000-000000000000/suspend`)).statusCode).toBe(404);
    await t.w.close();
  });

  it('look up by e-mail (what the member told the owner) and delete an account; a delete sweep is idempotent', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    const r = (await t.admin('POST', '/v1/admin/accounts/lookup', { email: ' Taro@Example.com ' })).json() as { id: string; status: string; emailHint: string };
    expect(r).toMatchObject({ id: a.userId, status: 'active', emailHint: 't***@e***.com' });
    expect((await t.admin('POST', '/v1/admin/accounts/lookup', { email: 'nobody@example.com' })).statusCode).toBe(404);
    expect((await t.admin('POST', `/v1/admin/accounts/${a.userId}/delete`)).json()).toEqual({ ok: true, purged: true });
    expect((await t.as(a.token).get('/v1/me')).statusCode).toBe(401);
    expect((await t.admin('POST', '/v1/admin/purge')).json()).toEqual({ done: 0, waiting: 0 });
    const [u] = await t.w.db.select().from(users).where(eq(users.id, a.userId));
    expect(u.status).toBe('deleted');
    await t.w.close();
  });
});

describe('lost e-mail recovery', () => {
  it('request -> code to the NEW address -> admin approves -> only the new address works, all old sessions end; wrong code / unknown old address look the same', async () => {
    const t = await accountWorld();
    const a = await t.login(A);
    const N = 'newmail@example.com';
    // unknown old address: the same {ok:true}, no mail
    const n0 = t.mail.outbox.length;
    expect((await t.post('/v1/auth/recovery/request', { oldEmail: 'ghost@example.com', newEmail: N })).json()).toEqual({ ok: true });
    expect(t.mail.outbox.length).toBe(n0);
    expect((await t.post('/v1/auth/recovery/request', { oldEmail: A, newEmail: N })).json()).toEqual({ ok: true });
    expect(t.mail.outbox.at(-1)!.to).toBe(N);
    const code = t.mail.lastCode(N)!;
    const wrong = await t.post('/v1/auth/recovery/verify', { oldEmail: A, newEmail: N, code: code === '000000' ? '111111' : '000000' });
    expect(wrong.statusCode).toBe(400);
    expect((await t.post('/v1/auth/recovery/verify', { oldEmail: 'ghost@example.com', newEmail: N, code })).statusCode).toBe(400);
    // not yet on the admin's list
    expect(((await t.admin('GET', '/v1/admin/recoveries')).json() as { items: unknown[] }).items).toHaveLength(0);
    expect((await t.post('/v1/auth/recovery/verify', { oldEmail: A, newEmail: N, code })).json()).toEqual({ ok: true, next: 'wait_for_admin' });
    const list = ((await t.admin('GET', '/v1/admin/recoveries')).json() as { items: { id: string; oldHint: string; newHint: string; displayName: string; state: string }[] }).items;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ oldHint: 't***@e***.com', newHint: 'n***@e***.com', state: 'verified' });
    expect(JSON.stringify(list)).not.toContain('taro');
    expect(((await t.admin('GET', '/v1/admin/stats')).json() as { recoveriesWaiting: number }).recoveriesWaiting).toBe(1);
    // the old address still works until the admin decides
    expect((await t.as(a.token).get('/v1/me')).statusCode).toBe(200);
    expect((await t.admin('POST', `/v1/admin/recoveries/${list[0].id}/approve`)).statusCode).toBe(200);
    expect((await t.as(a.token).get('/v1/me')).statusCode).toBe(401);
    expect((await t.admin('POST', `/v1/admin/recoveries/${list[0].id}/approve`)).statusCode).toBe(409);
    const n1 = t.mail.outbox.length;
    await t.post('/v1/auth/code/request', { email: A });
    expect(t.mail.outbox.length).toBe(n1);
    const back = await t.loginAgain(N);
    expect((back.json() as { userId: string }).userId).toBe(a.userId);
    await t.w.close();
  });

  it('five wrong codes cancel it; a rejected or expired request cannot be approved; the new address must be free', async () => {
    const t = await accountWorld();
    await t.login(A);
    await t.login(B);
    const N = 'newmail@example.com';
    await t.post('/v1/auth/recovery/request', { oldEmail: A, newEmail: N });
    const code = t.mail.lastCode(N)!;
    for (let i = 0; i < 5; i++) await t.post('/v1/auth/recovery/verify', { oldEmail: A, newEmail: N, code: code === '123456' ? '654321' : '123456' });
    expect((await t.post('/v1/auth/recovery/verify', { oldEmail: A, newEmail: N, code })).statusCode).toBe(400);
    // taken new address: no mail, same answer
    const n0 = t.mail.outbox.length;
    expect((await t.post('/v1/auth/recovery/request', { oldEmail: A, newEmail: B })).json()).toEqual({ ok: true });
    expect(t.mail.outbox.length).toBe(n0);
    // verified, then rejected by the admin
    await t.post('/v1/auth/recovery/request', { oldEmail: A, newEmail: N });
    await t.post('/v1/auth/recovery/verify', { oldEmail: A, newEmail: N, code: t.mail.lastCode(N)! });
    const id = (((await t.admin('GET', '/v1/admin/recoveries')).json() as { items: { id: string }[] }).items)[0].id;
    expect((await t.admin('POST', `/v1/admin/recoveries/${id}/reject`)).statusCode).toBe(200);
    expect((await t.admin('POST', `/v1/admin/recoveries/${id}/approve`)).statusCode).toBe(409);
    // verified but left waiting more than 7 days
    t.w.advance(70_000);
    await t.post('/v1/auth/recovery/request', { oldEmail: A, newEmail: N });
    await t.post('/v1/auth/recovery/verify', { oldEmail: A, newEmail: N, code: t.mail.lastCode(N)! });
    const id2 = (((await t.admin('GET', '/v1/admin/recoveries')).json() as { items: { id: string }[] }).items)[0].id;
    t.w.advance(8 * 86_400_000);
    expect((await t.admin('POST', `/v1/admin/recoveries/${id2}/approve`)).statusCode).toBe(409);
    await t.w.close();
  });

  it('the per-address limit: more than five requests an hour from one address are refused', async () => {
    const t = await accountWorld();
    for (let i = 0; i < 5; i++) expect((await t.post('/v1/auth/recovery/request', { oldEmail: `g${i}@example.com`, newEmail: `n${i}@example.com` })).statusCode).toBe(200);
    expect((await t.post('/v1/auth/recovery/request', { oldEmail: 'g9@example.com', newEmail: 'n9@example.com' })).statusCode).toBe(429);
    await t.w.close();
  });
});
