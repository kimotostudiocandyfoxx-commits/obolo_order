import { describe, expect, it } from 'vitest';
import { CoreApiError, createCoreClient } from './client';

const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

describe('core client', () => {
  it('GETs base + path with a request id and the bearer token (no cookies, no body)', async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const c = createCoreClient({ baseUrl: 'https://core.example/', token: () => 'tok-123', newId: () => 'rid-1', fetchImpl: (async (url: string, init: RequestInit) => ((seen = { url, init }), json(200, { ok: 1 }))) as unknown as typeof fetch });
    expect(await c.get('/v1/me')).toEqual({ ok: 1 });
    expect(seen!.url).toBe('https://core.example/v1/me');
    expect(seen!.init.method).toBe('GET');
    expect(seen!.init.headers).toMatchObject({ authorization: 'Bearer tok-123', 'x-request-id': 'rid-1' });
    expect(seen!.init.credentials).toBeUndefined();
  });
  it('the dev viewer rides along with the token (a test core with dev login takes it; any other core ignores it and reads the token)', async () => {
    let h: Record<string, string> = {};
    const c = createCoreClient({ baseUrl: 'http://x', token: () => 'tok', devUser: () => 'dev-uuid', fetchImpl: (async (_u: string, init: RequestInit) => ((h = init.headers as Record<string, string>), json(200, {}))) as unknown as typeof fetch });
    await c.get('/v1/me');
    expect(h['x-dev-user']).toBe('dev-uuid');
    expect(h.authorization).toBe('Bearer tok');
  });
  it('reads the core\'s { code, message } error body and the request id', async () => {
    const c = createCoreClient({ baseUrl: 'http://x', token: () => null, fetchImpl: (async () => json(403, { code: 'FRIENDS_ONLY', message: 'This plaza is for friends only' }, { 'x-request-id': 'srv-9' })) as unknown as typeof fetch });
    const e = await c.get('/v1/plazas/a/jupiter').catch((x) => x);
    expect(e).toBeInstanceOf(CoreApiError);
    expect(e).toMatchObject({ code: 'FRIENDS_ONLY', status: 403, message: 'This plaza is for friends only', requestId: 'srv-9' });
  });
  it('NOT the old API\'s shape: { error: { code } } is not read as a core code', async () => {
    const c = createCoreClient({ baseUrl: 'http://x', token: () => null, fetchImpl: (async () => json(401, { error: { code: 'UNAUTHENTICATED', message: 'nope' } })) as unknown as typeof fetch });
    expect(await c.get('/v1/me').catch((x) => x)).toMatchObject({ code: 'BAD_REQUEST', status: 401 });
  });
  it('a non-JSON error (a proxy page) and a dead connection become plain codes', async () => {
    const html = createCoreClient({ baseUrl: 'http://x', token: () => null, fetchImpl: (async () => new Response('<html>', { status: 502 })) as unknown as typeof fetch });
    expect(await html.get('/v1/me').catch((x) => x)).toMatchObject({ code: 'INTERNAL', status: 502 });
    const dead = createCoreClient({ baseUrl: 'http://x', token: () => null, fetchImpl: (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch });
    expect(await dead.get('/v1/me').catch((x) => x)).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE', status: 0 });
  });
});
