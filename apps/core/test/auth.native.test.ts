import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { OldApiBridge } from '../src/auth/bridge';
import { MemoryMailSender, ResendMailSender, type MailSender } from '../src/auth/mail';
import { authIdentities, loginCodes, sessions, users } from '../src/db/schema';
import { loadConfig } from '../src/config';
import { mintInvites } from '../src/auth/invites';
import { invites } from '../src/db/schema';
import { makeWorld, testConfig } from './setup';

const PEPPER = 'p'.repeat(40);
const ON = { AUTH_NATIVE_ENABLED: 'true', AUTH_SIGNUP_ENABLED: 'true', AUTH_PEPPER: PEPPER, PROFILE_WRITE_ENABLED: 'true', CORE_DEV_AUTH: 'off' };
const EMAIL = 'taro@example.com';
// (hmac is declared below; the helpers only call it later)
const world = async (o: Record<string, string> = {}, extra: { mail?: MailSender; bridge?: OldApiBridge } = {}) => {
  const mail = (extra.mail as MemoryMailSender) ?? new MemoryMailSender();
  const w = await makeWorld({ cfg: testConfig({ ...ON, ...o }), mail, bridge: extra.bridge, start: '2026-12-22T09:00:00Z' });
  const post = (url: string, payload: unknown, headers: Record<string, string> = {}) => w.app.inject({ method: 'POST', url, payload: payload as object, headers });
  const mint = async (o: { expiresInDays?: number; count?: number } = {}) => mintInvites(w.db, { pepper: PEPPER, count: o.count ?? 1, now: w.clock(), expiresInDays: o.expiresInDays, test: true });
  // invite undefined = mint a fresh one (sign-up needs it); null = none
  const ask = async (email = EMAIL, invite?: string | null) => {
    const inv = invite === undefined ? (await mint())[0] : invite;
    return post('/v1/auth/code/request', { email, ...(inv ? { inviteCode: inv } : {}) });
  };
  const forceCode = (email: string, code: string) => {
    const eh = hmac('email', email);
    return w.db.update(loginCodes).set({ codeHash: hmac('code', `${eh}:${code}`) }).where(eq(loginCodes.emailHash, eh));
  };
  const login = async (email = EMAIL) => {
    await ask(email);
    const r = await post('/v1/auth/code/verify', { email, code: (mail as MemoryMailSender).lastCode(email.trim().toLowerCase()) });
    return r;
  };
  const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
  return { w, mail: mail as MemoryMailSender, post, ask, login, bearer, mint, forceCode };
};
const hmac = (scope: string, v: string) => createHmac('sha256', PEPPER).update(`${scope}:${v}`).digest('hex');

describe('native login: flag', () => {
  it('off by default: every auth route is FEATURE_DISABLED and sends nothing', async () => {
    const mail = new MemoryMailSender();
    const w = await makeWorld({ cfg: testConfig(), mail });
    for (const [u, b] of [['/v1/auth/code/request', { email: EMAIL }], ['/v1/auth/code/verify', { email: EMAIL, code: '123456' }]] as const) {
      const r = await w.app.inject({ method: 'POST', url: u, payload: b });
      expect(r.statusCode).toBe(403);
      expect(r.json().code).toBe('FEATURE_DISABLED');
    }
    expect(mail.outbox).toHaveLength(0);
    await w.close();
  });
});

describe('native login: sign-up and login', () => {
  it('request -> mail -> verify creates the account, gives a token that works on every core route', async () => {
    const t = await world();
    const a = await t.ask();
    expect(a.statusCode).toBe(200);
    expect(a.json()).toEqual({ ok: true, resendAfterSeconds: 60 });
    expect(t.mail.outbox).toHaveLength(1);
    expect(t.mail.outbox[0].to).toBe(EMAIL);
    expect(t.mail.outbox[0].text).toMatch(/\b\d{6}\b/);
    const v = await t.login();
    expect(v.statusCode).toBe(200);
    const j = v.json();
    expect(j.isNewAccount).toBe(true);
    expect(j.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(new Date(j.expiresAt).getTime()).toBe(new Date('2027-01-21T09:00:00Z').getTime());
    const me = await t.w.app.inject({ method: 'GET', url: '/v1/me/profile', headers: t.bearer(j.token) });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ complete: false, writable: true });
    // the profile step works with the new token
    const put = await t.w.app.inject({ method: 'PUT', url: '/v1/me/profile', headers: t.bearer(j.token), payload: { displayName: 'たろう', birth: { year: 2000, month: 1 }, memberColor: 'mint', robeStyle: 'full', avatar: { kind: 'mask', id: 'oni' } } });
    expect(put.statusCode).toBe(200);
    const [u] = await t.w.db.select().from(users).where(eq(users.id, j.userId));
    expect(u).toMatchObject({ kind: 'test', test: true }); // a test environment never makes a real-kind user
    await t.w.close();
  });
  it('a second login is the same account, the old token keeps working; address spelling is normalised', async () => {
    const t = await world();
    const first = (await t.login()).json();
    t.w.advance(61_000);
    const second = (await t.login('  Taro@Example.COM ')).json();
    expect(second.userId).toBe(first.userId);
    expect(second.isNewAccount).toBe(false);
    expect(second.token).not.toBe(first.token);
    expect((await t.w.app.inject({ method: 'GET', url: '/v1/me', headers: t.bearer(first.token) })).statusCode).toBe(200);
    await t.w.close();
  });
  it('a code works once', async () => {
    const t = await world();
    await t.ask();
    const code = t.mail.lastCode(EMAIL);
    expect((await t.post('/v1/auth/code/verify', { email: EMAIL, code })).statusCode).toBe(200);
    expect((await t.post('/v1/auth/code/verify', { email: EMAIL, code })).statusCode).toBe(401);
    await t.w.close();
  });
  it('logout revokes the session; an expired session and a deleted user are refused', async () => {
    const t = await world();
    const j = (await t.login()).json();
    const get = () => t.w.app.inject({ method: 'GET', url: '/v1/me', headers: t.bearer(j.token) });
    expect((await t.post('/v1/auth/logout', {}, t.bearer(j.token))).statusCode).toBe(200);
    expect((await get()).statusCode).toBe(401);
    t.w.advance(61_000);
    const k = (await t.login()).json();
    const get2 = () => t.w.app.inject({ method: 'GET', url: '/v1/me', headers: t.bearer(k.token) });
    expect((await get2()).statusCode).toBe(200);
    await t.w.db.update(users).set({ status: 'deleted' }).where(eq(users.id, k.userId));
    expect((await get2()).json().code).toBe('ACCOUNT_DELETED');
    await t.w.db.update(users).set({ status: 'active' }).where(eq(users.id, k.userId));
    t.w.advance(31 * 24 * 3600_000);
    expect((await get2()).statusCode).toBe(401);
    await t.w.close();
  });
});

describe('native login: no account enumeration', () => {
  it('known, unknown and signup-closed addresses get the identical answer; only a known one gets mail (signup closed)', async () => {
    const closed = await world({ AUTH_SIGNUP_ENABLED: 'false' });
    // make one existing account by hand
    const id = await closed.w.user('exists');
    await closed.w.db.insert(authIdentities).values({ id: '00000000-0000-4000-8000-000000000001', userId: id, kind: 'email', identifierHash: hmac('email', 'known@example.com'), test: true });
    const known = await closed.ask('known@example.com');
    const unknown = await closed.ask('stranger@example.com');
    expect(known.statusCode).toBe(unknown.statusCode);
    expect(known.json()).toEqual(unknown.json());
    expect(closed.mail.outbox.map((m) => m.to)).toEqual(['known@example.com']);
    // the verify failures look the same for a wrong code on a known and on an unknown address
    const a = await closed.post('/v1/auth/code/verify', { email: 'known@example.com', code: '000000' });
    const b = await closed.post('/v1/auth/code/verify', { email: 'stranger@example.com', code: '000000' });
    expect([a.statusCode, a.json()]).toEqual([b.statusCode, b.json()]);
    expect(a.statusCode).toBe(401);
    // signup closed: even a CORRECT code for an unknown address creates nothing
    const eh = hmac('email', 'stranger@example.com');
    await closed.w.db.update(loginCodes).set({ codeHash: hmac('code', `${eh}:123456`) }).where(eq(loginCodes.emailHash, eh));
    const c = await closed.post('/v1/auth/code/verify', { email: 'stranger@example.com', code: '123456' });
    expect([c.statusCode, c.json()]).toEqual([401, a.json()]);
    expect(await closed.w.db.select().from(authIdentities)).toHaveLength(1);
    await closed.w.close();
  });
  it('rate-limit answers do not depend on the address existing', async () => {
    const t = await world({ AUTH_SIGNUP_ENABLED: 'false' });
    await t.ask('nobody@example.com');
    const again = await t.ask('nobody@example.com');
    expect(again.statusCode).toBe(429); // same as for a real account
    await t.w.close();
  });
});

describe('invite-only sign-up', () => {
  it('no invite: same answer, no mail, and even a correct code creates nothing', async () => {
    const t = await world();
    const a = await t.ask('new@example.com', null);
    expect(a.json()).toEqual({ ok: true, resendAfterSeconds: 60 });
    expect(t.mail.outbox).toHaveLength(0);
    await t.forceCode('new@example.com', '123456');
    const v = await t.post('/v1/auth/code/verify', { email: 'new@example.com', code: '123456' });
    expect(v.statusCode).toBe(401);
    expect(v.json().details.reason).toBe('invalid_code');
    expect(await t.w.db.select().from(authIdentities)).toHaveLength(0);
    await t.w.close();
  });
  it('a wrong / malformed invite behaves like none', async () => {
    const t = await world();
    for (const bad of ['ZZZZZ-ZZZZZ', 'nonsense', '12345']) {
      const e = `bad${bad.length}${bad[0]}@example.com`.toLowerCase();
      expect((await t.ask(e, bad)).json()).toEqual({ ok: true, resendAfterSeconds: 60 });
      await t.forceCode(e, '123456');
      expect((await t.post('/v1/auth/code/verify', { email: e, code: '123456' })).statusCode).toBe(401);
    }
    expect(t.mail.outbox).toHaveLength(0);
    await t.w.close();
  });
  it('the request answer is identical for an invited and an uninvited address', async () => {
    const t = await world();
    const [good] = await t.mint();
    const a = await t.ask('a@example.com', good);
    const b = await t.ask('b@example.com', null);
    const c = await t.ask('c@example.com', 'garbage');
    expect([a.statusCode, a.json()]).toEqual([b.statusCode, b.json()]);
    expect([a.statusCode, a.json()]).toEqual([c.statusCode, c.json()]);
    await t.w.close();
  });
  it('a valid invite creates the account once; the code is stored as a hash, used_by points at the user', async () => {
    const t = await world();
    const [inv] = await t.mint();
    await t.ask(EMAIL, inv!.toLowerCase().replace('-', ' ')); // spelling does not matter
    expect(t.mail.outbox).toHaveLength(1);
    const v = await t.post('/v1/auth/code/verify', { email: EMAIL, code: t.mail.lastCode(EMAIL) });
    expect(v.statusCode).toBe(200);
    expect(v.json().isNewAccount).toBe(true);
    const [row] = await t.w.db.select().from(invites);
    expect(row.usedBy).toBe(v.json().userId);
    expect(row.usedAt).toEqual(t.w.clock());
    expect(JSON.stringify(row)).not.toContain(inv!.replace('-', ''));
    // the same invite for a second address: no mail, nothing created
    await t.ask('second@example.com', inv);
    expect(t.mail.outbox).toHaveLength(1);
    await t.forceCode('second@example.com', '123456');
    expect((await t.post('/v1/auth/code/verify', { email: 'second@example.com', code: '123456' })).statusCode).toBe(401);
    expect(await t.w.db.select().from(authIdentities)).toHaveLength(1);
    await t.w.close();
  });
  it('an expired invite is dead', async () => {
    const t = await world();
    const [inv] = await t.mint({ expiresInDays: 30 });
    t.w.advance(31 * 24 * 3600_000);
    await t.ask('late@example.com', inv);
    expect(t.mail.outbox).toHaveLength(0);
    await t.forceCode('late@example.com', '123456');
    expect((await t.post('/v1/auth/code/verify', { email: 'late@example.com', code: '123456' })).statusCode).toBe(401);
    await t.w.close();
  });
  it('an existing account logs in without an invite, and a presented invite is not used up', async () => {
    const t = await world();
    await t.login();
    t.w.advance(61_000);
    const [inv] = await t.mint();
    await t.ask(EMAIL, null);
    expect((await t.post('/v1/auth/code/verify', { email: EMAIL, code: t.mail.lastCode(EMAIL) })).json().isNewAccount).toBe(false);
    t.w.advance(61_000);
    await t.ask(EMAIL, inv);
    expect((await t.post('/v1/auth/code/verify', { email: EMAIL, code: t.mail.lastCode(EMAIL) })).statusCode).toBe(200);
    const open = (await t.w.db.select().from(invites)).filter((r) => r.usedAt == null);
    expect(open.length).toBeGreaterThanOrEqual(1);
    await t.w.close();
  });
  it('two people racing for one invite: exactly one account', async () => {
    const t = await world();
    const [inv] = await t.mint();
    await t.ask('r1@example.com', inv);
    await t.ask('r2@example.com', inv);
    const [a, b] = await Promise.all([
      t.post('/v1/auth/code/verify', { email: 'r1@example.com', code: t.mail.lastCode('r1@example.com') }),
      t.post('/v1/auth/code/verify', { email: 'r2@example.com', code: t.mail.lastCode('r2@example.com') }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 401]);
    expect(await t.w.db.select().from(authIdentities)).toHaveLength(1);
    await t.w.close();
  });
  it('there is no public way to mint: no route, and minting is bounded', async () => {
    const t = await world();
    for (const [m, u] of [['POST', '/v1/auth/invites'], ['POST', '/v1/invites'], ['GET', '/v1/auth/invites']] as const) expect((await t.w.app.inject({ method: m, url: u, payload: {} })).statusCode).toBe(404);
    await expect(mintInvites(t.w.db, { pepper: PEPPER, count: 501, now: new Date(), test: true })).rejects.toThrow(/count/);
    const codes = await t.mint({ count: 20 });
    expect(new Set(codes).size).toBe(20);
    expect(codes[0]).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
    await t.w.close();
  });
});

describe('native login: codes, limits', () => {
  it('a wrong code is 401 invalid_code; after 5 wrong tries the code is dead even if right', async () => {
    const t = await world();
    await t.ask();
    const code = t.mail.lastCode(EMAIL)!;
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      const r = await t.post('/v1/auth/code/verify', { email: EMAIL, code: wrong });
      expect(r.statusCode).toBe(401);
      expect(r.json()).toMatchObject({ code: 'UNAUTHENTICATED', details: { field: 'code', reason: 'invalid_code' } });
    }
    expect((await t.post('/v1/auth/code/verify', { email: EMAIL, code })).statusCode).toBe(401);
    t.w.advance(61_000); // a new code starts clean
    await t.ask();
    expect((await t.post('/v1/auth/code/verify', { email: EMAIL, code: t.mail.lastCode(EMAIL) })).statusCode).toBe(200);
    await t.w.close();
  });
  it('a code expires after 10 minutes', async () => {
    const t = await world();
    await t.ask();
    const code = t.mail.lastCode(EMAIL);
    t.w.advance(10 * 60_000 + 1000);
    expect((await t.post('/v1/auth/code/verify', { email: EMAIL, code })).statusCode).toBe(401);
    await t.w.close();
  });
  it('resend: too soon is 429; later is fine and only the newest code works', async () => {
    const t = await world();
    await t.ask();
    const old = t.mail.lastCode(EMAIL)!;
    const soon = await t.ask();
    expect(soon.statusCode).toBe(429);
    expect(soon.json()).toMatchObject({ code: 'RATE_LIMITED', details: { reason: 'resend_too_soon' } });
    expect(t.mail.outbox).toHaveLength(1);
    t.w.advance(60_000);
    expect((await t.ask()).statusCode).toBe(200);
    const fresh = t.mail.lastCode(EMAIL)!;
    if (fresh !== old) expect((await t.post('/v1/auth/code/verify', { email: EMAIL, code: old })).statusCode).toBe(401);
    expect((await t.post('/v1/auth/code/verify', { email: EMAIL, code: fresh })).statusCode).toBe(200);
    await t.w.close();
  });
  it('at most 5 codes per address per hour; per client address limit across addresses', async () => {
    const t = await world();
    for (let i = 0; i < 5; i++) {
      expect((await t.ask()).statusCode).toBe(200);
      t.w.advance(61_000);
    }
    const r = await t.ask();
    expect(r.statusCode).toBe(429);
    expect(r.json().details.reason).toBe('too_many_codes');
    t.w.advance(3600_000);
    expect((await t.ask()).statusCode).toBe(200);
    await t.w.close();
    const ip = await world({ AUTH_MAX_IP_CODES_PER_HOUR: '3' });
    for (let i = 0; i < 3; i++) expect((await ip.ask(`u${i}@example.com`)).statusCode).toBe(200);
    expect((await ip.ask('u9@example.com')).json().details.reason).toBe('too_many_requests');
    await ip.w.close();
  });
  it('bad input: malformed address 400, malformed code or body is the generic 401', async () => {
    const t = await world();
    expect((await t.ask('not-an-email')).statusCode).toBe(400);
    expect((await t.post('/v1/auth/code/request', { email: EMAIL, extra: 1 })).statusCode).toBe(400);
    for (const b of [{ email: EMAIL, code: 'abc123' }, { email: EMAIL, code: '12345' }, { email: EMAIL }, { code: '123456' }]) expect((await t.post('/v1/auth/code/verify', b)).statusCode).toBe(401);
    await t.w.close();
  });
});

describe('native login: what is stored and what fails quietly', () => {
  it('no address, code or token appears in the database in the clear', async () => {
    const t = await world();
    const j = (await t.login()).json();
    const code = t.mail.lastCode(EMAIL)!;
    const dump = JSON.stringify([await t.w.db.select().from(authIdentities), await t.w.db.select().from(loginCodes), await t.w.db.select().from(sessions), await t.w.db.select().from(users)]);
    expect(dump).not.toContain('taro@example.com');
    expect(dump).not.toContain('example.com');
    expect(dump).not.toContain(j.token);
    expect(dump).not.toContain(`"${code}"`);
    await t.w.close();
  });
  it('a failing mail provider does not change the answer', async () => {
    const bad: MailSender = { send: async () => { throw new Error('provider down'); } };
    const t = await world({}, { mail: bad });
    expect((await t.ask()).statusCode).toBe(200);
    await t.w.close();
  });
  it('the old login bridge still answers for tokens core does not know', async () => {
    const OLD = '55555555-5555-4555-8555-555555555555';
    const bridge = new OldApiBridge({ baseUrl: 'https://old.example', timeoutMs: 500, cacheSeconds: 0, fetchImpl: (async () => Response.json({ id: OLD, displayName: 'Old' })) as unknown as typeof fetch });
    const t = await world({ OLD_API_URL: 'https://old.example' }, { bridge });
    const r = await t.w.app.inject({ method: 'GET', url: '/v1/me', headers: t.bearer('T'.repeat(43)) });
    expect(r.statusCode).toBe(200);
    expect(r.json().id).toBe(OLD);
    await t.w.close();
  });
  it('without a bridge an unknown token is a plain 401', async () => {
    const t = await world();
    expect((await t.w.app.inject({ method: 'GET', url: '/v1/me', headers: t.bearer('T'.repeat(43)) })).statusCode).toBe(401);
    await t.w.close();
  });
});

describe('mail adapters and config', () => {
  it('the real sender posts the Resend shape and never leaks the address in its error', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const ok = new ResendMailSender({ apiKey: 'k', from: 'Obolo <no-reply@example.com>', fetchImpl: (async (url: string, init: RequestInit) => ((seen = { url, init }), new Response('{}', { status: 200 }))) as unknown as typeof fetch });
    await ok.send({ to: 'a@example.com', subject: 's', text: 't' });
    expect(seen!.url).toBe('https://api.resend.com/emails');
    expect((seen!.init.headers as Record<string, string>).authorization).toBe('Bearer k');
    expect(JSON.parse(seen!.init.body as string)).toEqual({ from: 'Obolo <no-reply@example.com>', to: ['a@example.com'], subject: 's', text: 't' });
    const bad = new ResendMailSender({ apiKey: 'k', from: 'x@example.com', fetchImpl: (async () => new Response('a@example.com rejected', { status: 422 })) as unknown as typeof fetch });
    await expect(bad.send({ to: 'a@example.com', subject: 's', text: 't' })).rejects.toThrow(/^mail provider answered 422$/);
  });
  const base = { DATABASE_URL: 'postgres://x' };
  it('flags default off; native login needs a pepper; the real mail needs key and sender', () => {
    const c = loadConfig({ ...base, CORE_ENV: 'test' });
    expect([c.AUTH_NATIVE_ENABLED, c.AUTH_SIGNUP_ENABLED, c.MAIL_REAL_ENABLED]).toEqual([false, false, false]);
    expect(() => loadConfig({ ...base, CORE_ENV: 'test', AUTH_NATIVE_ENABLED: 'true' })).toThrow(/AUTH_PEPPER/);
    expect(() => loadConfig({ ...base, CORE_ENV: 'test', MAIL_REAL_ENABLED: 'true' })).toThrow(/MAIL_API_KEY/);
  });
  it('the real environment: no console mail, and the old API address is no longer required once native login is on', () => {
    const real = { ...base, CORE_ENV: 'real', AUTH_NATIVE_ENABLED: 'true', AUTH_PEPPER: PEPPER };
    expect(() => loadConfig(real)).toThrow(/console mail/);
    expect(loadConfig({ ...real, MAIL_REAL_ENABLED: 'true', MAIL_API_KEY: 'k', MAIL_FROM: 'a@example.com' }).CORE_ENV).toBe('real');
    expect(() => loadConfig({ ...base, CORE_ENV: 'real' })).toThrow(/OLD_API_URL/);
  });
});

describe('behind Cloud Run: the client address', () => {
  it('TRUST_PROXY_HOPS=1 counts the limit per real client (the address Google appended), and a spoofed left part changes nothing', async () => {
    const t = await world({ AUTH_MAX_IP_CODES_PER_HOUR: '2', TRUST_PROXY_HOPS: '1' });
    const from = async (xff: string, email: string) => t.post('/v1/auth/code/request', { email }, { 'x-forwarded-for': xff });
    expect((await from('203.0.113.7', 'a1@example.com')).statusCode).toBe(200);
    expect((await from('1.1.1.1, 203.0.113.7', 'a2@example.com')).statusCode).toBe(200);
    expect((await from('2.2.2.2, 203.0.113.7', 'a3@example.com')).json().details.reason).toBe('too_many_requests'); // same real client
    expect((await from('198.51.100.9', 'a4@example.com')).statusCode).toBe(200); // another client is not blocked by the first
    await t.w.close();
  });
  it('without it (default) the forwarded header is ignored: everyone is the direct peer', async () => {
    const t = await world({ AUTH_MAX_IP_CODES_PER_HOUR: '2' });
    const from = (xff: string, email: string) => t.post('/v1/auth/code/request', { email }, { 'x-forwarded-for': xff });
    await from('1.1.1.1', 'b1@example.com');
    await from('2.2.2.2', 'b2@example.com');
    expect((await from('3.3.3.3', 'b3@example.com')).json().details.reason).toBe('too_many_requests');
    await t.w.close();
  });
});

describe('invite minting CLI', () => {
  it('parses and bounds its arguments', async () => {
    const { parseMintArgs } = await import('../src/auth/mintCli');
    expect(parseMintArgs([])).toEqual({ count: 1 });
    expect(parseMintArgs(['--count', '5', '--days', '30', '--note', 'first'])).toEqual({ count: 5, days: 30, note: 'first' });
    for (const bad of [['--count', '0'], ['--count', '501'], ['--count', 'x'], ['--days', '0'], ['--days', '400'], ['--note', 'n'.repeat(201)]]) expect(() => parseMintArgs(bad)).toThrow();
  });
  it('mints codes that an invite-only sign-up accepts once', async () => {
    const { runMint } = await import('../src/auth/mintCli');
    const t = await world();
    const [code] = await runMint(t.w.db, { pepper: PEPPER, test: true, now: t.w.clock() }, { count: 1, days: 30, note: 'first' });
    expect((await t.ask('cli@example.com', code)).statusCode).toBe(200);
    expect((t.mail as MemoryMailSender).lastCode('cli@example.com')).toMatch(/^\d{6}$/);
    await t.w.close();
  });
});
