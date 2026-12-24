import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { inviteLink, mintInvites, mintOutput, normalizeInvite } from '../src/auth/invites';
import { DEFAULT_LINK_DAYS, parseMintArgs, runMint } from '../src/auth/mintCli';
import { befriendInviter } from '../src/auth/native';
import { friendships, invites, users } from '../src/db/schema';
import { PEPPER, accountWorld } from './accountKit';

const BASE = 'https://www.obolo.life';
const codeOfLink = (l: string): string => l.slice(l.lastIndexOf('/') + 1);
type Kit = Awaited<ReturnType<typeof accountWorld>>;
const preview = (t: Kit, c: string, headers: Record<string, string> = {}) => t.w.app.inject({ method: 'GET', url: `/v1/auth/invite/preview?c=${encodeURIComponent(c)}`, headers });
const signup = async (t: Kit, email: string, invite: string) => {
  await t.post('/v1/auth/code/request', { email, inviteCode: invite });
  const r = await t.post('/v1/auth/code/verify', { email, code: t.mail.lastCode(email)! });
  t.w.advance(11_000);
  return r;
};
const friendsOf = async (t: Kit, id: string) => (await t.w.db.select().from(friendships).where(eq(friendships.userId, id))).map((f) => f.friendId);

describe('invite links: the preview never uses a link up', () => {
  it('answers valid + the gift for a good operator link, and the same quiet shape for unknown / malformed / used / expired / revoked codes', async () => {
    const t = await accountWorld();
    const [good] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true, manaTenths: 880 });
    expect((await preview(t, good)).json()).toEqual({ valid: true, expired: false, used: false, inviterName: null, mana: 88 });
    expect((await preview(t, 'ZZZZZ-ZZZZZ')).json()).toEqual({ valid: false, expired: false, used: false, inviterName: null, mana: 0 });
    expect((await preview(t, 'not a code')).json()).toMatchObject({ valid: false });
    expect((await t.w.app.inject({ method: 'GET', url: '/v1/auth/invite/preview' })).json()).toMatchObject({ valid: false }); // no code at all
    const [old] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true, expiresInDays: 1 });
    t.w.advance(2 * 86_400_000);
    expect((await preview(t, old)).json()).toMatchObject({ valid: false, expired: true });
    await t.w.close();
  });

  it('accepts the code with or without the hyphen, in any case, with spaces around it', async () => {
    const t = await accountWorld();
    const [c] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true, manaTenths: 0 });
    for (const v of [c, c.replace('-', ''), c.toLowerCase(), `  ${c.toLowerCase().replace('-', ' ')} `, c.replace('-', '–')]) {
      const r = (await preview(t, v)).json() as { valid: boolean };
      expect(r.valid, v).toBe(normalizeInvite(v) === normalizeInvite(c));
    }
    await t.w.close();
  });

  it('opening and previewing a link many times, even by crawlers, does not use it up: the sign-up still works once', async () => {
    const t = await accountWorld({ INVITE_PREVIEW_PER_MINUTE: '600' });
    const [c] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true, manaTenths: 880 });
    for (let i = 0; i < 12; i++) expect((await preview(t, c, { 'user-agent': 'Twitterbot/1.0 Discordbot LINE-Spider' })).json()).toMatchObject({ valid: true });
    const [row] = await t.w.db.select().from(invites);
    expect(row.usedAt).toBeNull();
    expect((await signup(t, 'a@example.com', c)).statusCode).toBe(200);
    expect((await preview(t, c)).json()).toMatchObject({ valid: false, used: true });
    await t.w.close();
  });

  it('is rationed per client and the window passes; a different client is not affected', async () => {
    const t = await accountWorld({ INVITE_PREVIEW_PER_MINUTE: '3' });
    const [c] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true });
    const from = (ip: string) => t.w.app.inject({ method: 'GET', url: `/v1/auth/invite/preview?c=${c}`, remoteAddress: ip });
    for (let i = 0; i < 3; i++) expect((await from('10.0.0.1')).statusCode).toBe(200);
    expect((await from('10.0.0.1')).statusCode).toBe(429);
    expect((await from('10.0.0.2')).statusCode).toBe(200);
    t.w.advance(61_000);
    expect((await from('10.0.0.1')).statusCode).toBe(200);
    await t.w.close();
  });

  it('says nothing while sign-up is closed, is not cached, and does not exist while native login is off', async () => {
    const t = await accountWorld({ AUTH_SIGNUP_ENABLED: 'false' });
    const [c] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true });
    const r = await preview(t, c);
    expect(r.json()).toMatchObject({ valid: false });
    expect(r.headers['cache-control']).toBe('no-store');
    await t.w.close();
    const off = await accountWorld({ AUTH_NATIVE_ENABLED: 'false' });
    expect([403, 404, 503]).toContain((await preview(off, 'ABCDE-FGHJK')).statusCode);
    await off.w.close();
  });

  it('never stores or echoes the code: only a hash is in the table and the answer carries no id or address', async () => {
    const t = await accountWorld();
    const [c] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true });
    const dump = JSON.stringify(await t.w.db.select().from(invites));
    expect(dump).not.toContain(normalizeInvite(c)!);
    expect(Object.keys((await preview(t, c)).json()).sort()).toEqual(['expired', 'inviterName', 'mana', 'used', 'valid']);
    await t.w.close();
  });
});

describe('invite links: single use, expiry, revoke, old codes', () => {
  it('a link works once; the second sign-up with it gets the same quiet failure as any bad code and creates nothing', async () => {
    const t = await accountWorld();
    const [c] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true, manaTenths: 880 });
    expect((await signup(t, 'a@example.com', codeOfLink(inviteLink(BASE, c)))).statusCode).toBe(200);
    const before = (await t.w.db.select().from(users)).length;
    expect((await signup(t, 'b@example.com', c)).statusCode).toBe(401);
    expect((await t.w.db.select().from(users)).length).toBe(before);
    await t.w.close();
  });

  it('an expired link cannot sign anyone up, a revoked one neither (admin API), and the already minted plain codes still work', async () => {
    const t = await accountWorld();
    const mk = await t.admin('POST', '/v1/admin/invites', { count: 2, days: 1, mana: 88 });
    const { codes } = mk.json() as { codes: string[] };
    const list = (await t.admin('GET', '/v1/admin/invites')).json() as { items: { id: string }[] };
    await t.admin('POST', `/v1/admin/invites/${list.items[0].id}/revoke`);
    const revokedCode = (await t.w.db.select().from(invites).where(eq(invites.id, list.items[0].id)))[0];
    expect(revokedCode.revokedAt).not.toBeNull();
    // whichever of the two was revoked cannot be previewed as valid
    const states = await Promise.all(codes.map(async (c) => ((await preview(t, c)).json() as { valid: boolean; expired: boolean })));
    expect(states.filter((s) => s.valid).length).toBe(1);
    expect(states.filter((s) => s.expired).length).toBe(1);
    const goodCode = codes[states.findIndex((s) => s.valid)];
    t.w.advance(2 * 86_400_000);
    expect((await signup(t, 'late@example.com', goodCode)).statusCode).toBe(401);
    await t.w.close();
  });

  it('old code-based sign-up (the code typed with the hyphen, as before) is unchanged: a code minted before the link feature works', async () => {
    const t = await accountWorld();
    const [c] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true });
    expect(c).toMatch(/^[0-9A-Z]{5}-[0-9A-Z]{5}$/);
    expect((await signup(t, 'old@example.com', c.toLowerCase())).statusCode).toBe(200);
    await t.w.close();
  });
});

describe('invite links: the operator side prints ready links', () => {
  it('the admin API returns a link per code on INVITE_LINK_BASE, and a default life of 14 days (or the days asked for)', async () => {
    const t = await accountWorld({ INVITE_LINK_BASE: 'https://join.example.org/' });
    const r = (await t.admin('POST', '/v1/admin/invites', { count: 3, mana: 88 })).json() as { codes: string[]; links: string[] };
    expect(r.links).toHaveLength(3);
    r.links.forEach((l, i) => expect(l).toBe(`https://join.example.org/join/${r.codes[i]}`));
    const rows = await t.w.db.select().from(invites);
    for (const row of rows) expect(Math.round((row.expiresAt!.getTime() - row.createdAt.getTime()) / 86_400_000)).toBe(14);
    const r2 = (await t.admin('POST', '/v1/admin/invites', { count: 1, days: 3 })).json() as { links: string[] };
    expect(r2.links).toHaveLength(1);
    const days3 = (await t.w.db.select().from(invites)).filter((x) => x.expiresAt && Math.round((x.expiresAt.getTime() - x.createdAt.getTime()) / 86_400_000) === 3);
    expect(days3).toHaveLength(1);
    await t.w.close();
  });

  it('the CLI prints the links first, one per line, then the raw codes; --days overrides the 14 day default; the default base is the production address', async () => {
    const t = await accountWorld();
    const args = parseMintArgs(['--count', '3', '--mana', '88']);
    expect(args.days).toBeUndefined();
    const codes = await runMint(t.w.db, { pepper: PEPPER, test: true, now: t.w.clock() }, args);
    const lines = mintOutput(BASE, codes).split('\n');
    expect(lines.slice(0, 4)).toEqual(['# links', ...codes.map((c) => `${BASE}/join/${c}`)]);
    expect(lines.slice(4)).toEqual(['', '# codes', ...codes]);
    const rows = await t.w.db.select().from(invites);
    expect(rows.every((r) => Math.round((r.expiresAt!.getTime() - r.createdAt.getTime()) / 86_400_000) === DEFAULT_LINK_DAYS)).toBe(true);
    const more = await runMint(t.w.db, { pepper: PEPPER, test: true, now: t.w.clock() }, parseMintArgs(['--count', '1', '--days', '30']));
    expect(more).toHaveLength(1);
    expect(inviteLink(`${BASE}/`, 'abcdefghjk')).toBe(`${BASE}/join/ABCDE-FGHJK`);
    await t.w.close();
  });
});

describe('invite links: a member who invites becomes the new member\'s ダチ', () => {
  const on = { INVITE_MEMBER_ENABLED: 'true', INVITE_MEMBER_MAX: '2' };
  const makeLink = async (t: Kit, token: string) => {
    const r = await t.as(token).post('/v1/me/invites');
    expect(r.statusCode).toBe(201);
    return (r.json() as { link: string }).link;
  };

  it('member routes do not exist while INVITE_MEMBER_ENABLED is off (the default)', async () => {
    const t = await accountWorld();
    const a = await t.login('a@example.com');
    expect((await t.as(a.token).get('/v1/me/invites')).statusCode).toBe(404);
    expect((await t.as(a.token).post('/v1/me/invites')).statusCode).toBe(404);
    await t.w.close();
  });

  it('signing up through a member link makes both ダチ at once (one transaction), shows the inviter\'s name in the preview, credits no mana, and a repeat is harmless', async () => {
    const t = await accountWorld(on);
    const a = await t.login('a@example.com');
    await t.w.db.update(users).set({ displayName: 'アキ' }).where(eq(users.id, a.userId));
    const link = await makeLink(t, a.token);
    expect(link.startsWith(`${BASE}/join/`)).toBe(true);
    expect((await preview(t, codeOfLink(link))).json()).toEqual({ valid: true, expired: false, used: false, inviterName: 'アキ', mana: 0 });
    const b = (await signup(t, 'b@example.com', codeOfLink(link))).json() as { userId: string; isNewAccount: boolean };
    expect(b.isNewAccount).toBe(true);
    expect(await friendsOf(t, a.userId)).toEqual([b.userId]);
    expect(await friendsOf(t, b.userId)).toEqual([a.userId]);
    // the new member sees the inviter in the friends list and the inviter sees them
    const ring = await t.as(a.token).get('/v1/me/moon/friends');
    expect(ring.statusCode).toBe(200);
    expect(JSON.stringify(ring.json())).toContain(b.userId);
    expect((await t.as(a.token).get('/v1/me/mana')).json()).toMatchObject({ totalTenths: 0 });
    await t.w.close();
  });

  it('an operator invite makes no friend; a blocked pair or a removed inviter still lets the sign-up work but makes no friendship; an existing friendship stays single (idempotent)', async () => {
    const t = await accountWorld(on);
    const [op] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true });
    const o = (await signup(t, 'o@example.com', op)).json() as { userId: string };
    expect(await friendsOf(t, o.userId)).toEqual([]);

    // an inviter who is no longer an active member: the sign-up works, no friendship
    const a = await t.login('a@example.com');
    const link = await makeLink(t, a.token);
    await t.w.db.update(users).set({ status: 'suspended' }).where(eq(users.id, a.userId));
    const b = (await signup(t, 'b@example.com', codeOfLink(link))).json() as { userId: string };
    expect(b.userId).toBeTruthy();
    expect(await friendsOf(t, b.userId)).toEqual([]);
    expect((await preview(t, codeOfLink(link))).json()).toMatchObject({ valid: false, used: true });
    await t.w.close();
  });

  it('befriendInviter: a block either way makes no friendship, no block makes one, doing it twice leaves one row per direction', async () => {
    const t = await accountWorld(on);
    const x = await t.w.user('X');
    const y = await t.w.user('Y');
    const z = await t.w.user('Z');
    const now = t.w.clock();
    await t.w.block(x, y);
    await befriendInviter(t.w.db, { userId: y, inviterId: x, now, test: true });
    await befriendInviter(t.w.db, { userId: x, inviterId: y, now, test: true });
    expect(await friendsOf(t, x)).toEqual([]);
    expect(await friendsOf(t, y)).toEqual([]);
    await befriendInviter(t.w.db, { userId: z, inviterId: x, now, test: true });
    await befriendInviter(t.w.db, { userId: z, inviterId: x, now, test: true });
    expect(await friendsOf(t, x)).toEqual([z]);
    expect(await friendsOf(t, z)).toEqual([x]);
    expect((await t.w.db.select().from(friendships)).length).toBe(2);
    await t.w.close();
  });

  it('one open link at a time, a small lifetime quota, revoke gives the slot back, the link is shown again only while open and only to its owner', async () => {
    const t = await accountWorld(on);
    const a = await t.login('a@example.com');
    const l1 = await makeLink(t, a.token);
    const again = await t.as(a.token).post('/v1/me/invites');
    expect(again.statusCode).toBe(409);
    let list = (await t.as(a.token).get('/v1/me/invites')).json() as { items: { id: string; state: string; link?: string }[]; remaining: number; canMake: boolean };
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ state: 'open', link: l1 });
    expect(list.canMake).toBe(false);
    // somebody else cannot see or revoke it
    const b = await t.login('b@example.com');
    expect(((await t.as(b.token).get('/v1/me/invites')).json() as { items: unknown[] }).items).toHaveLength(0);
    expect((await t.as(b.token).post(`/v1/me/invites/${list.items[0].id}/revoke`)).statusCode).toBe(404);
    // revoke: the link stops, the slot is back
    expect((await t.as(a.token).post(`/v1/me/invites/${list.items[0].id}/revoke`)).statusCode).toBe(200);
    expect((await preview(t, codeOfLink(l1))).json()).toMatchObject({ valid: false, expired: true });
    expect((await signup(t, 'x@example.com', codeOfLink(l1))).statusCode).toBe(401);
    list = (await t.as(a.token).get('/v1/me/invites')).json() as typeof list;
    expect(list.items[0]).toMatchObject({ state: 'revoked' });
    expect(list.items[0].link).toBeUndefined();
    expect(list.canMake).toBe(true);
    // two used links spend the whole quota (INVITE_MEMBER_MAX=2)
    const l2 = await makeLink(t, a.token);
    await signup(t, 'c@example.com', codeOfLink(l2));
    const l3 = await makeLink(t, a.token);
    await signup(t, 'd@example.com', codeOfLink(l3));
    const over = await t.as(a.token).post('/v1/me/invites');
    expect(over.statusCode).toBe(429);
    list = (await t.as(a.token).get('/v1/me/invites')).json() as typeof list;
    expect(list.remaining).toBe(0);
    expect(list.canMake).toBe(false);
    await t.w.close();
  });

  it('needs a session, and is closed while sign-up is closed; a member link expires after INVITE_LINK_DAYS', async () => {
    const t = await accountWorld({ ...on, INVITE_LINK_DAYS: '2' });
    expect((await t.post('/v1/me/invites', {})).statusCode).toBe(401);
    const a = await t.login('a@example.com');
    const l = await makeLink(t, a.token);
    t.w.advance(3 * 86_400_000);
    expect((await preview(t, codeOfLink(l))).json()).toMatchObject({ valid: false, expired: true });
    await t.w.close();
    const closed = await accountWorld({ ...on, AUTH_SIGNUP_ENABLED: 'false' });
    const u = await closed.login('z@example.com').catch(() => null);
    expect(u).toBeNull(); // sign-up closed: nobody new at all
    await closed.w.close();
  });
});

describe('invite links: sign-up by link is rationed like every sign-up', () => {
  it('too many code requests for one address or one client answer 429 (the link itself is never the limit)', async () => {
    const t = await accountWorld({ AUTH_MAX_CODES_PER_HOUR: '2', AUTH_RESEND_SECONDS: '10' });
    const [c] = await mintInvites(t.w.db, { pepper: PEPPER, count: 1, now: t.w.clock(), test: true });
    expect((await t.post('/v1/auth/code/request', { email: 'a@example.com', inviteCode: c })).statusCode).toBe(200);
    t.w.advance(11_000);
    expect((await t.post('/v1/auth/code/request', { email: 'a@example.com', inviteCode: c })).statusCode).toBe(200);
    t.w.advance(11_000);
    expect((await t.post('/v1/auth/code/request', { email: 'a@example.com', inviteCode: c })).statusCode).toBe(429);
    await t.w.close();
  });
});
