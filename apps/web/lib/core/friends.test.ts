import { describe, expect, it } from 'vitest';
import { cleanFriendCode, friendCodeComplete, friendReason, leftJa, makeFriendCode, redeemFriendCode, removeFriend, showFriendCode } from './friends';

const res = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });
const net = (f: (u: string, i?: RequestInit) => Response | Promise<Response>) => ({ baseUrl: 'https://core.test', fetchImpl: f as unknown as typeof fetch, token: () => 'tok-tok-tok-tok-tok-tok', devUser: () => null });

describe('friend code text', () => {
  it('cleans what was typed and shows it as XXXX-XXXX', () => {
    expect(cleanFriendCode(' ab3d-ef9h ')).toBe('AB3DEF9H');
    expect(cleanFriendCode('0Il1-oooo-extra')).toBe('01110000');
    expect(showFriendCode('ab3def9h')).toBe('AB3D-EF9H');
    expect(showFriendCode('ab3')).toBe('AB3');
    expect(friendCodeComplete('ab3d-ef9h')).toBe(true);
    expect(friendCodeComplete('ab3d-ef9')).toBe(false);
    expect(friendCodeComplete('abcd-efgu')).toBe(false); // U is not in the alphabet
  });
});

describe('friend calls', () => {
  it('make: POST with the token, returns the code', async () => {
    let seen: { u: string; m?: string; a?: string } = { u: '' };
    const r = await makeFriendCode(net((u, i) => { seen = { u, m: i?.method, a: (i?.headers as Record<string, string>).authorization }; return res(201, { code: 'ABCD-EFGH', expiresAt: '2026-12-24T00:00:00Z' }); }));
    expect(r).toMatchObject({ ok: true, value: { code: 'ABCD-EFGH' } });
    expect(seen).toEqual({ u: 'https://core.test/v1/me/friend-code', m: 'POST', a: 'Bearer tok-tok-tok-tok-tok-tok' });
  });
  it('redeem: sends the cleaned code; remove: DELETE 204', async () => {
    let body = '';
    const r = await redeemFriendCode('abcd efgh', net((_u, i) => { body = String(i?.body); return res(200, { friend: { userId: 'u1', displayName: 'ann' }, already: false }); }));
    expect(JSON.parse(body)).toEqual({ code: 'ABCDEFGH' });
    expect(r).toMatchObject({ ok: true, value: { friend: { displayName: 'ann' } } });
    expect(await removeFriend('u1', net(() => res(204)))).toMatchObject({ ok: true });
  });
  it('reasons: wrong code, rate limit, no network, no login', async () => {
    const f = async (status: number, body: unknown) => { const r = await redeemFriendCode('ABCDEFGH', net(() => res(status, body))); return r.ok ? null : friendReason(r.error); };
    expect(await f(404, { code: 'NOT_FOUND', details: { field: 'code', reason: 'invalid_code' } })).toBe('invalid');
    expect(await f(429, { code: 'RATE_LIMITED' })).toBe('wait');
    expect(await f(401, { code: 'UNAUTHENTICATED' })).toBe('login');
    expect(await f(500, { code: 'INTERNAL' })).toBe('other');
    const down = await redeemFriendCode('ABCDEFGH', net(() => { throw new Error('x'); }));
    expect(down.ok ? null : friendReason(down.error)).toBe('network');
  });
  it('leftJa', () => {
    const now = Date.parse('2026-12-23T00:00:00Z');
    expect(leftJa('2026-12-23T00:30:00Z', now)).toBe('あと 30ふん');
    expect(leftJa('2026-12-24T00:00:00Z', now)).toBe('あと 24じかん');
  });
});
