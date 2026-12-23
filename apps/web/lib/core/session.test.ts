import { describe, expect, it } from 'vitest';
import { coreSession, parseSession, type CoreSession } from './session';
import { canSend, cleanCode, cleanInvite, formatInvite, inviteShapeOk, rememberMode, rememberedMode, isEmailLike, loginReason, logout, requestCode, verifyCode } from './authClient';
import { coreRequest } from './request';

const mem = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const S: CoreSession = { token: 'T'.repeat(43), expiresAt: '2027-01-21T00:00:00.000Z', userId: 'u1' };
const NOW = Date.parse('2026-12-22T00:00:00Z');
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

describe('core session storage', () => {
  it('keeps a valid session under its own key, drops an expired or malformed one', () => {
    const st = mem();
    coreSession.set(S, st);
    expect([...st.m.keys()]).toEqual(['obolo.core.session']); // never the old API's obolo.token
    expect(coreSession.get(st, NOW)).toEqual(S);
    expect(coreSession.get(st, Date.parse('2027-02-01T00:00:00Z'))).toBeNull(); // expired
    expect(st.m.size).toBe(0); // and removed
    st.setItem('obolo.core.session', '{nope');
    expect(coreSession.get(st, NOW)).toBeNull();
    expect(parseSession(JSON.stringify({ ...S, token: 'short' }), NOW)).toBeNull();
    expect(parseSession(null, NOW)).toBeNull();
  });
});

describe('login helpers', () => {
  it('cleans what is typed', () => {
    expect(cleanCode('12 34-56789')).toBe('123456');
    expect(cleanInvite(' abcde-fghjk ')).toBe('ABCDE-FGHJK');
    expect(isEmailLike('a@b.jp')).toBe(true);
    expect(isEmailLike('a@b')).toBe(false);
  });
  it('words: rate limit, bad code, network, bad email', () => {
    expect(loginReason({ status: 429, code: 'RATE_LIMITED', reason: 'resend_too_soon' })).toBe('wait');
    expect(loginReason({ status: 401, code: 'UNAUTHENTICATED', reason: 'invalid_code' })).toBe('code');
    expect(loginReason({ status: 0, code: 'UPSTREAM_UNAVAILABLE' })).toBe('network');
    expect(loginReason({ status: 400, code: 'BAD_REQUEST', field: 'email', reason: 'invalid' })).toBe('email');
  });
});

describe('request / verify / logout against a fake core', () => {
  it('request sends the invite code only when typed; verify stores the session and says isNewAccount; logout revokes then forgets; the token is never in a URL', async () => {
    const calls: { url: string; body: unknown; auth: string | null }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body ? JSON.parse(init.body as string) : null, auth: (init.headers as Record<string, string>).authorization ?? null });
      if (url.endsWith('/code/request')) return json(200, { ok: true, resendAfterSeconds: 60 });
      if (url.endsWith('/code/verify')) return json(200, { token: S.token, expiresAt: '2099-01-01T00:00:00Z', userId: 'u1', isNewAccount: true });
      return json(200, { ok: true });
    }) as unknown as typeof fetch;
    const net = { baseUrl: 'http://core.test', fetchImpl: f };
    const st = mem(); const prev = (globalThis as { localStorage?: unknown }).localStorage; (globalThis as { localStorage?: unknown }).localStorage = st;
    try {
      await requestCode(' a@b.jp ', 'abcde-fghjk', net);
      await requestCode('a@b.jp', '', net);
      expect(calls[0].body).toEqual({ email: 'a@b.jp', inviteCode: 'ABCDE-FGHJK' });
      expect(calls[1].body).toEqual({ email: 'a@b.jp' });
      const v = await verifyCode('a@b.jp', '12 34 56', net);
      expect(v.ok && v.value.isNewAccount).toBe(true);
      expect(calls[2].body).toEqual({ email: 'a@b.jp', code: '123456' });
      expect(coreSession.get(st)?.token).toBe(S.token);
      await logout(net);
      expect(calls[3].url).toBe('http://core.test/v1/auth/logout');
      expect(calls[3].auth).toBe(`Bearer ${S.token}`);
      expect(coreSession.get(st)).toBeNull();
      expect(calls.every((c) => !c.url.includes(S.token))).toBe(true);
    } finally { (globalThis as { localStorage?: unknown }).localStorage = prev; }
  });
  it('a 401 on a request that carried the stored token drops the session; the answer keeps field + reason', async () => {
    const st = mem(); const prev = (globalThis as { localStorage?: unknown }).localStorage; (globalThis as { localStorage?: unknown }).localStorage = st;
    try {
      coreSession.set({ ...S, expiresAt: '2099-01-01T00:00:00Z' }, st);
      const f = (async () => json(401, { code: 'UNAUTHENTICATED', message: 'x' })) as unknown as typeof fetch;
      const r = await coreRequest('GET', '/v1/me/profile', undefined, { baseUrl: 'http://core.test', fetchImpl: f });
      expect(r).toEqual({ ok: false, error: { status: 401, code: 'UNAUTHENTICATED', field: undefined, reason: undefined, retryAfter: undefined } });
      expect(st.m.size).toBe(0);
      const g = (async () => json(429, { code: 'RATE_LIMITED', message: 'm', details: { reason: 'too_many_codes' } }, { 'retry-after': '30' })) as unknown as typeof fetch;
      const r2 = await coreRequest('POST', '/v1/auth/code/request', {}, { baseUrl: 'http://core.test', fetchImpl: g, token: () => null });
      expect(r2).toMatchObject({ ok: false, error: { status: 429, code: 'RATE_LIMITED', reason: 'too_many_codes', retryAfter: 30 } });
    } finally { (globalThis as { localStorage?: unknown }).localStorage = prev; }
  });
});

describe('invite code shape (same normalisation as the core) and the send button', () => {
  it('formats as typed XXXXX-XXXXX, ignores case / spaces / hyphens, O->0, I and L->1, drops letters outside the alphabet (U), caps at 10', () => {
    expect(formatInvite('abc')).toBe('ABC');
    expect(formatInvite('abcdefg')).toBe('ABCDE-FG');
    expect(formatInvite(' f5mna 4wb24 ')).toBe('F5MNA-4WB24');
    expect(formatInvite('F5MNA-4WB24-EXTRA')).toBe('F5MNA-4WB24');
    expect(formatInvite('OIL0000000')).toBe('01100-00000');
    expect(formatInvite('UUUUU')).toBe('');
    expect(formatInvite('ＡＢＣＤＥ')).toBe('ABCDE'); // paste of full-width letters (NFKC)
  });
  it('shape: complete only with 10 valid characters', () => {
    expect(inviteShapeOk('F5MNA-4WB24')).toBe(true);
    expect(inviteShapeOk('f5mna4wb24')).toBe(true);
    expect(inviteShapeOk('F5MNA-4WB2')).toBe(false);
    expect(inviteShapeOk('')).toBe(false);
  });
  it('send button: first-timer needs e-mail AND a complete invite; returning member only the e-mail', () => {
    expect(canSend('new', 'a@b.jp', '')).toBe(false);
    expect(canSend('new', 'a@b.jp', 'F5MNA-4WB')).toBe(false);
    expect(canSend('new', 'a@b', 'F5MNA-4WB24')).toBe(false);
    expect(canSend('new', 'a@b.jp', 'F5MNA-4WB24')).toBe(true);
    expect(canSend('back', 'a@b.jp', '')).toBe(true);
    expect(canSend('back', 'nope', '')).toBe(false);
  });
  it('the last choice is remembered (and a broken store is harmless)', () => {
    const st = mem();
    expect(rememberedMode(st)).toBeNull();
    rememberMode('new', st);
    expect(rememberedMode(st)).toBe('new');
    st.setItem('obolo.core.loginMode', 'junk');
    expect(rememberedMode(st)).toBeNull();
    expect(() => rememberMode('back', { setItem: () => { throw new Error('full'); } })).not.toThrow();
    expect(rememberedMode({ getItem: () => { throw new Error('blocked'); } })).toBeNull();
  });
});
