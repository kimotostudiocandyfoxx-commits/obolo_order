import { describe, expect, it } from 'vitest';
import { FRIEND_NEW_PATH, friendLinks, friendPagePath, friendTokenFrom, isFriendPath, pendingFriend, screenOf, type LinkPreview } from './friendLink';
import { cleanAnyFriendCode, friendCodeShape, redeemFriendCode } from './friends';

const T = 'ABCDEFGHJKMN';
const res = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });
const net = (f: (u: string, i?: RequestInit) => Response | Promise<Response>) => ({ baseUrl: 'https://core.test', fetchImpl: f as unknown as typeof fetch, token: () => 'tok-tok-tok-tok-tok-tok', devUser: () => null });
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

describe('friendTokenFrom', () => {
  it('takes a whole link, a path, a bare token and a typed code', () => {
    expect(friendTokenFrom(`https://www.obolo.life/f/${T}`)).toBe(T);
    expect(friendTokenFrom(`https://www.obolo.life/f/${T.toLowerCase()}?core=1#x`)).toBe(T);
    expect(friendTokenFrom(`/f/${T}`)).toBe(T);
    expect(friendTokenFrom(T)).toBe(T);
    expect(friendTokenFrom('abcd-efgh-jkmn')).toBe(T);
    expect(friendTokenFrom(' abcd efgh jkmn ')).toBe(T);
    expect(friendTokenFrom('ab3d-ef9h')).toBe('AB3DEF9H');
  });
  it('finds the link inside a longer message', () => {
    expect(friendTokenFrom(`ともだちに なろう！ https://www.obolo.life/f/${T} よろしく`)).toBe(T);
  });
  it('look-alike letters are folded like the core does (O->0, I/L->1)', () => {
    expect(friendTokenFrom('ABCDEFGH' + 'JKMO')).toBe('ABCDEFGHJKM0');
    expect(friendTokenFrom('0Il1-oooo')).toBe('01110000');
  });
  it('rejects what cannot be a code', () => {
    for (const bad of ['', '   ', 'abc', 'abcd-efgu', `${T}X`, 'https://www.obolo.life/join/ABCDE-FGHJK', 'https://www.obolo.life/f/', 'ABCDEFGHJK', '<script>', `/f/${T}9999999999999`]) expect(friendTokenFrom(bad), bad).toBeNull();
  });
  it('shape helpers', () => {
    expect(friendCodeShape('abcd-efgh')).toBe(true);
    expect(friendCodeShape(T)).toBe(true);
    expect(friendCodeShape('ABCDEFGHJK')).toBe(false);
    expect(cleanAnyFriendCode(`${T}ZZZ`)).toBe(T);
    expect(friendPagePath(' abcd-efgh-jkmn ')).toBe(`/f/${T}`);
    expect(FRIEND_NEW_PATH).toBe('/friends/new');
  });
  it('the sign-in may return only to a friend page path', () => {
    expect(isFriendPath(`/f/${T}`)).toBe(true);
    expect(isFriendPath('/f/ab')).toBe(false);
    expect(isFriendPath('//evil.com')).toBe(false);
    expect(isFriendPath('/enter')).toBe(false);
    expect(isFriendPath(null)).toBe(false);
  });
});

describe('screens', () => {
  const owner = { userId: 'u1', displayName: 'ann' };
  const ok = (v: Partial<LinkPreview>) => ({ ok: true as const, value: { valid: true, self: false, alreadyFriends: false, owner, ...v } });
  it('maps every answer to one calm screen', () => {
    expect(screenOf(ok({}))).toBe('confirm');
    expect(screenOf(ok({ alreadyFriends: true }))).toBe('already');
    expect(screenOf(ok({ valid: false, self: true, owner: null }))).toBe('self');
    expect(screenOf(ok({ valid: false, owner: null }))).toBe('invalid');
    expect(screenOf(ok({ owner: null }))).toBe('invalid');
    expect(screenOf({ ok: false, error: { status: 429, code: 'RATE_LIMITED' } })).toBe('wait');
    expect(screenOf({ ok: false, error: { status: 401, code: 'UNAUTHENTICATED' } })).toBe('login');
    expect(screenOf({ ok: false, error: { status: 0, code: 'UPSTREAM_UNAVAILABLE' } })).toBe('offline');
    expect(screenOf({ ok: false, error: { status: 503, code: 'INTERNAL' } })).toBe('offline');
    expect(screenOf({ ok: false, error: { status: 404, code: 'NOT_FOUND' } })).toBe('invalid');
  });
});

describe('calls', () => {
  it('look: POST with the code in the body, never in the address', async () => {
    let seen: { u: string; m?: string; b?: string } = { u: '' };
    await friendLinks.look('abcd-efgh-jkmn', net((u, i) => { seen = { u, m: i?.method, b: String(i?.body) }; return res(200, { valid: false, self: false, alreadyFriends: false, owner: null }); }));
    expect(seen).toEqual({ u: 'https://core.test/v1/friends/preview', m: 'POST', b: JSON.stringify({ code: T }) });
    expect(seen.u).not.toContain(T);
  });
  it('make / mine', async () => {
    const a = await friendLinks.make(net(() => res(201, { link: `https://www.obolo.life/f/${T}`, expiresAt: '2026-12-25T00:00:00Z' })));
    expect(a).toMatchObject({ ok: true, value: { link: `https://www.obolo.life/f/${T}` } });
    const b = await friendLinks.mine(net(() => res(200, { link: null, expiresAt: null })));
    expect(b).toMatchObject({ ok: true, value: { link: null } });
  });
  it('the confirm sends the whole 12-character token (not cut to 8)', async () => {
    let body = '';
    await redeemFriendCode(`https://www.obolo.life/f/${T}`.slice(-12), net((_u, i) => { body = String(i?.body); return res(200, { friend: { userId: 'u', displayName: 'a' }, already: false }); }));
    expect(JSON.parse(body)).toEqual({ code: T });
  });
});

describe('remembered target', () => {
  it('survives a reload (same store), is checked, and expires in 30 minutes', () => {
    const s = store();
    expect(pendingFriend.get(0, s)).toBeNull();
    pendingFriend.set(T, 1000, s);
    expect(pendingFriend.get(2000, s)).toBe(T);
    expect(pendingFriend.get(1000 + 29 * 60_000, s)).toBe(T);
    expect(pendingFriend.get(1000 + 31 * 60_000, s)).toBeNull();
    pendingFriend.clear(s);
    expect(pendingFriend.get(2000, s)).toBeNull();
    s.setItem('obolo.friendlink.pending', 'not json');
    expect(pendingFriend.get(0, s)).toBeNull();
    s.setItem('obolo.friendlink.pending', JSON.stringify({ t: '<x>', at: 0 }));
    expect(pendingFriend.get(1, s)).toBeNull();
  });
});
