import { beforeEach, describe, expect, it } from 'vitest';
import { postWork, resetMockPosted, setMockPostFail } from './post';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const core = (fetchImpl: typeof fetch) => ({ mode: 'core' as const, fetchImpl, baseUrl: 'http://core.test', token: () => 't' });

describe('postWork', () => {
  beforeEach(() => { resetMockPosted(); setMockPostFail(null); });
  it('core: POSTs /v1/works/:id/post with the bearer token and returns the work and its flyUntil', async () => {
    let seen: { url: string; method: string; auth: string | null } | null = null;
    const f = (async (u: string, i: RequestInit) => { seen = { url: u, method: i.method!, auth: (i.headers as Record<string, string>).authorization }; return json(200, { id: 'w1', flyUntil: 123 }); }) as unknown as typeof fetch;
    const r = await postWork('w1', core(f));
    expect(seen).toEqual({ url: 'http://core.test/v1/works/w1/post', method: 'POST', auth: 'Bearer t' });
    expect(r).toMatchObject({ ok: true, flyUntil: 123 });
  });
  it('core: the answers the furniture handles', async () => {
    const ans = (status: number, code: string) => core((async () => json(status, { code, message: 'x' })) as unknown as typeof fetch);
    expect(await postWork('w', ans(409, 'ALREADY_POSTED'))).toEqual({ ok: false, code: 'ALREADY_POSTED' });
    expect(await postWork('w', ans(409, 'PLAZA_FULL'))).toEqual({ ok: false, code: 'PLAZA_FULL' });
    expect(await postWork('w', ans(422, 'PLANET_NOT_OPEN'))).toEqual({ ok: false, code: 'PLANET_NOT_OPEN' });
    expect(await postWork('w', ans(404, 'NOT_FOUND'))).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await postWork('w', ans(401, 'UNAUTHENTICATED'))).toEqual({ ok: false, code: 'UNAUTHENTICATED' });
    expect(await postWork('w', ans(500, 'INTERNAL'))).toEqual({ ok: false, code: 'OTHER' });
  });
  it('core: offline is NETWORK', async () => {
    const r = await postWork('w', core((async () => { throw new TypeError('offline'); }) as unknown as typeof fetch));
    expect(r).toEqual({ ok: false, code: 'NETWORK' });
  });
  it('mock: the first post works, the second is ALREADY_POSTED, a forced failure is returned', async () => {
    expect((await postWork('m1', { mode: 'mock' })).ok).toBe(true);
    expect(await postWork('m1', { mode: 'mock' })).toEqual({ ok: false, code: 'ALREADY_POSTED' });
    setMockPostFail('NETWORK');
    expect(await postWork('m2', { mode: 'mock' })).toEqual({ ok: false, code: 'NETWORK' });
  });
});
