import { describe, expect, it } from 'vitest';
import { accountReason, deleteMyAccount, reauthVerify, reportWork } from './account';
import { createAdminClient } from './admin';

const fakeFetch = (status: number, body: unknown) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
  return { f, calls };
};

describe('account client', () => {
  it('maps the core answers to one short reason', () => {
    expect(accountReason({ status: 403, code: 'FORBIDDEN', reason: 'reauth_required' })).toBe('confirm');
    expect(accountReason({ status: 400, code: 'BAD_REQUEST', reason: 'invalid_code' })).toBe('code');
    expect(accountReason({ status: 409, code: 'STATE_CONFLICT', reason: 'job_running' })).toBe('busy');
    expect(accountReason({ status: 429, code: 'RATE_LIMITED' })).toBe('wait');
    expect(accountReason({ status: 0, code: 'UPSTREAM_UNAVAILABLE' })).toBe('network');
    expect(accountReason({ status: 401, code: 'ACCOUNT_DELETED' })).toBe('login');
  });
  it('sends the delete confirmation, a cleaned code and a bounded report', async () => {
    const a = fakeFetch(200, { ok: true, purged: true });
    await deleteMyAccount({ baseUrl: 'https://c.test', fetchImpl: a.f, token: () => 'T'.repeat(40) });
    expect(JSON.parse(a.calls[0].init.body as string)).toEqual({ confirm: true });
    const b = fakeFetch(200, { ok: true });
    await reauthVerify(' a@b.co ', '12 34-56', { baseUrl: 'https://c.test', fetchImpl: b.f, token: () => 'T'.repeat(40) });
    expect(JSON.parse(b.calls[0].init.body as string)).toEqual({ email: 'a@b.co', code: '123456' });
    const c = fakeFetch(201, { id: 'x', blocked: false });
    await reportWork('w', 'spam', 'x'.repeat(900), true, { baseUrl: 'https://c.test', fetchImpl: c.f, token: () => 'T'.repeat(40) });
    expect(JSON.parse(c.calls[0].init.body as string).detail).toHaveLength(500);
  });
});

describe('admin client', () => {
  it('sends the token only as the x-admin-token header, never in the URL or body', async () => {
    const a = fakeFetch(200, { members: 1 });
    const cl = createAdminClient('S'.repeat(40), { baseUrl: 'https://c.test', fetchImpl: a.f });
    await cl.stats();
    await cl.mint(2, 30, 'n');
    for (const c of a.calls) {
      expect(c.url).not.toContain('SSSS');
      expect(String(c.init.body ?? '')).not.toContain('SSSS');
      expect((c.init.headers as Record<string, string>)['x-admin-token']).toBe('S'.repeat(40));
      expect(c.init.credentials).toBeUndefined();
    }
  });
  it('answers a failure without throwing, and 404 means "not enabled"', async () => {
    const a = fakeFetch(404, { code: 'NOT_FOUND' });
    const r = await createAdminClient('S'.repeat(40), { baseUrl: 'https://c.test', fetchImpl: a.f }).stats();
    expect(r).toEqual({ ok: false, error: { status: 404, code: 'NOT_FOUND' } });
  });
});
