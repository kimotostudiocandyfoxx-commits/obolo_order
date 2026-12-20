import { describe, expect, it } from 'vitest';
import { OldApiBridge } from './bridge';

const TOKEN = 'a'.repeat(43);
const ME = { id: '11111111-1111-4111-8111-111111111111', displayName: 'ミオ', handle: 'mio', birthYear: 2000, email: 'secret@example.com' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function setup(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; auth: string | null }[] = [];
  let t = 1_000_000;
  const b = new OldApiBridge({
    baseUrl: 'https://old.example/', timeoutMs: 500, cacheSeconds: 60, now: () => t,
    fetchImpl: (async (url: string, init: RequestInit) => {
      calls.push({ url, auth: new Headers(init.headers).get('authorization') });
      return handler(url, init);
    }) as unknown as typeof fetch,
  });
  return { b, calls, tick: (ms: number) => void (t += ms) };
}

describe('token bridge', () => {
  it('asks the old API GET /me with the same bearer token and keeps only what core needs', async () => {
    const { b, calls } = setup(() => json(200, ME));
    const who = await b.whoAmI(TOKEN);
    expect(calls).toEqual([{ url: 'https://old.example/me', auth: `Bearer ${TOKEN}` }]);
    expect(who).toEqual({ id: ME.id, displayName: 'ミオ', handle: 'mio', birthYear: 2000 });
    expect(JSON.stringify(who)).not.toContain('secret@example.com');
  });
  it('trusts a verified token for 60 s, then asks again', async () => {
    const { b, calls, tick } = setup(() => json(200, ME));
    await b.whoAmI(TOKEN);
    tick(59_000);
    await b.whoAmI(TOKEN);
    expect(calls.length).toBe(1);
    tick(2_000);
    await b.whoAmI(TOKEN);
    expect(calls.length).toBe(2);
  });
  it('one question for many simultaneous requests', async () => {
    const { b, calls } = setup(async () => json(200, ME));
    await Promise.all([b.whoAmI(TOKEN), b.whoAmI(TOKEN), b.whoAmI(TOKEN)]);
    expect(calls.length).toBe(1);
  });
  it.each([
    [401, { error: { code: 'UNAUTHENTICATED', message: 'Session expired' } }, 'UNAUTHENTICATED'],
    [401, { error: { code: 'ACCOUNT_DELETED', message: 'x' } }, 'ACCOUNT_DELETED'],
    [403, { error: { code: 'ACCOUNT_SUSPENDED', message: 'x' } }, 'ACCOUNT_SUSPENDED'],
    [401, 'not json', 'UNAUTHENTICATED'],
  ])('old %s %j -> %s', async (status, body, code) => {
    const { b } = setup(() => json(status, body));
    await expect(b.whoAmI(TOKEN)).rejects.toMatchObject({ code });
  });
  it('a refusal is remembered only briefly (10 s)', async () => {
    const { b, calls, tick } = setup(() => json(401, { error: { code: 'UNAUTHENTICATED' } }));
    await expect(b.whoAmI(TOKEN)).rejects.toBeTruthy();
    await expect(b.whoAmI(TOKEN)).rejects.toBeTruthy();
    expect(calls.length).toBe(1);
    tick(11_000);
    await expect(b.whoAmI(TOKEN)).rejects.toBeTruthy();
    expect(calls.length).toBe(2);
  });
  it('old API down, slow or odd -> UPSTREAM_UNAVAILABLE, never cached', async () => {
    let ok = false;
    const { b } = setup(() => (ok ? json(200, ME) : json(500, {})));
    await expect(b.whoAmI(TOKEN)).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
    ok = true;
    await expect(b.whoAmI(TOKEN)).resolves.toMatchObject({ id: ME.id });
    const odd = setup(() => json(200, { nope: 1 }));
    await expect(odd.b.whoAmI(TOKEN)).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
    const boom = setup(() => {
      throw new Error('network');
    });
    await expect(boom.b.whoAmI(TOKEN)).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
  });
});
