import { describe, expect, it } from 'vitest';
import { inviteFromPaste, pendingInvite, previewInvite } from './authClient';
import { featureOff, makeWords, memberInvites } from './invites';

const mem = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const BASE = 'http://core.test';

describe('invite links: what a person pastes or opens', () => {
  it('a whole link, a code with or without the hyphen, in any case, with spaces or a full-width hyphen, all become XXXXX-XXXXX; anything else is null', () => {
    for (const v of ['https://www.obolo.life/join/ABCDE-FGHJK', 'https://www.obolo.life/join/abcdefghjk?x=1', 'abcde fghjk', ' ABCDEFGHJK ', 'abcde-fghjk', 'ＡＢＣＤＥ－ＦＧＨＪＫ']) expect(inviteFromPaste(v), v).toBe('ABCDE-FGHJK');
    // O is read as 0, I and L as 1 (the core does the same)
    expect(inviteFromPaste('ABCDE-FGHJO')).toBe('ABCDE-FGHJ0');
    for (const v of ['', 'hello', 'ABCDE-FGHJ', 'ABCDE-FGHJKM', 'https://x.test/join/']) expect(inviteFromPaste(v), v).toBeNull();
  });

  it('the preview is a GET with no token, sends only the code characters, and a network trouble is null (not "bad link")', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const ok = await previewInvite('abcde-fghjk', { baseUrl: BASE, fetchImpl: (async (url: string, init?: RequestInit) => { calls.push({ url, init }); return json(200, { valid: true, expired: false, used: false, inviterName: 'アキ', mana: 88 }); }) as unknown as typeof fetch });
    expect(ok).toEqual({ valid: true, expired: false, used: false, inviterName: 'アキ', mana: 88 });
    expect(calls[0].url).toBe(`${BASE}/v1/auth/invite/preview?c=ABCDEFGHJK`);
    expect(calls[0].init?.method).toBe('GET');
    expect((calls[0].init?.headers as Record<string, string>).authorization).toBeUndefined();
    expect(await previewInvite('ABCDEFGHJK', { baseUrl: BASE, fetchImpl: (async () => { throw new Error('offline'); }) as unknown as typeof fetch })).toBeNull();
    expect(await previewInvite('ABCDEFGHJK', { baseUrl: BASE, fetchImpl: (async () => json(429, { code: 'RATE_LIMITED' })) as unknown as typeof fetch })).toBeNull();
  });

  it('the invite of this tab is kept in session storage only and can be cleared; garbage is ignored', () => {
    const st = mem();
    expect(pendingInvite.get(st)).toBeNull();
    pendingInvite.set('abcdefghjk', st);
    expect([...st.m.keys()]).toEqual(['obolo.core.joinCode']);
    expect(pendingInvite.get(st)).toBe('ABCDE-FGHJK');
    pendingInvite.clear(st);
    expect(pendingInvite.get(st)).toBeNull();
    st.setItem('obolo.core.joinCode', 'nope');
    expect(pendingInvite.get(st)).toBeNull();
    expect(() => pendingInvite.set('ABCDEFGHJK', { setItem: () => { throw new Error('full'); } })).not.toThrow();
  });
});

describe('member invite links (ともだちを よぶ)', () => {
  it('the calls go to the member routes with the member session; a 404 means the feature is off', async () => {
    const seen: string[] = [];
    const f = (async (url: string, init?: RequestInit) => { seen.push(`${init?.method} ${url.replace(BASE, '')}`); return json(404, { code: 'NOT_FOUND' }); }) as unknown as typeof fetch;
    const r = await memberInvites.list({ baseUrl: BASE, fetchImpl: f });
    expect(featureOff(r)).toBe(true);
    await memberInvites.make({ baseUrl: BASE, fetchImpl: f });
    await memberInvites.revoke('00000000-0000-4000-8000-000000000001', { baseUrl: BASE, fetchImpl: f });
    expect(seen).toEqual(['GET /v1/me/invites', 'POST /v1/me/invites', 'POST /v1/me/invites/00000000-0000-4000-8000-000000000001/revoke']);
    expect(featureOff({ ok: false, error: { status: 0, code: 'UPSTREAM_UNAVAILABLE' } })).toBe(false); // offline is not "off"
  });

  it('says the reason in a few kind words', () => {
    expect(makeWords({ ok: false, error: { status: 429, code: 'RATE_LIMITED', reason: 'limit' } })).toBe('もう つくれないよ');
    expect(makeWords({ ok: false, error: { status: 409, code: 'STATE_CONFLICT', reason: 'one_open' } })).toBe('いまの リンクが のこってるよ');
    expect(makeWords({ ok: false, error: { status: 0, code: 'UPSTREAM_UNAVAILABLE' } })).toBe('つながらないよ');
    expect(makeWords({ ok: true, value: 1 })).toBe('');
  });
});
