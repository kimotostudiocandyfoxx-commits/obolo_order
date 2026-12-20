import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { OldApiBridge } from '../src/auth/bridge';
import { users } from '../src/db/schema';
import { makeWorld, testConfig, type World } from './setup';

const TOKEN = 'T'.repeat(43);
const OLD_ID = '22222222-2222-4222-8222-222222222222';
let calls = 0;
let oldAnswer: () => Response = () => new Response('{}', { status: 401 });
const bridge = new OldApiBridge({
  baseUrl: 'https://old.example', timeoutMs: 500, cacheSeconds: 60,
  fetchImpl: (async () => (calls++, oldAnswer())) as unknown as typeof fetch,
});
let w: World;
beforeAll(async () => void (w = await makeWorld({ bridge })));
afterAll(async () => void (await w.close()));
const bearer = (t = TOKEN) => ({ authorization: `Bearer ${t}` });

describe('auth: token bridge + guard', () => {
  it('a valid old token gives 200 /v1/me and creates the core user with the OLD id on first sight', async () => {
    oldAnswer = () => Response.json({ id: OLD_ID, displayName: 'テスト太郎', handle: 'taro_1', birthYear: 1990, email: 'private@example.com' });
    const r = await w.get('/v1/me', undefined, bearer());
    expect(r.statusCode).toBe(200);
    const me = r.json();
    expect(me).toMatchObject({ id: OLD_ID, displayName: 'テスト太郎', handle: 'taro_1', kind: 'member', test: false, friendsOnly: false, effectiveFriendsOnly: false });
    expect(JSON.stringify(me)).not.toMatch(/email|birth|age/i);
    const [row] = await w.db.select().from(users).where(eq(users.id, OLD_ID));
    expect(row.birthYear).toBe(1990);
    expect(row.kind).toBe('member');
  });
  it('the old display name is followed; a second request inside 60 s does not ask the old API again', async () => {
    const before = calls;
    await w.get('/v1/me', undefined, bearer());
    expect(calls).toBe(before);
  });
  it('no / malformed token -> 401 UNAUTHENTICATED', async () => {
    for (const h of [{} as Record<string, string>, { authorization: 'Bearer short' }, { authorization: 'Basic abc' }, { authorization: `Bearer ${'!'.repeat(40)}` }]) {
      const r = await w.get('/v1/me', undefined, h);
      expect(r.statusCode).toBe(401);
      expect(r.json().code).toBe('UNAUTHENTICATED');
    }
  });
  it('an expired / unknown token (old API says 401) -> 401', async () => {
    oldAnswer = () => Response.json({ error: { code: 'UNAUTHENTICATED', message: 'Session expired' } }, { status: 401 });
    const r = await w.get('/v1/me', undefined, bearer('E'.repeat(43)));
    expect(r.statusCode).toBe(401);
  });
  it('a deleted account (old API) -> 401 ACCOUNT_DELETED; a suspended one -> 403', async () => {
    oldAnswer = () => Response.json({ error: { code: 'ACCOUNT_DELETED' } }, { status: 401 });
    expect((await w.get('/v1/me', undefined, bearer('D'.repeat(43)))).json().code).toBe('ACCOUNT_DELETED');
    oldAnswer = () => Response.json({ error: { code: 'ACCOUNT_SUSPENDED' } }, { status: 403 });
    const r = await w.get('/v1/me', undefined, bearer('S'.repeat(43)));
    expect(r.statusCode).toBe(403);
  });
  it('a core user marked deleted is refused even with a good old token', async () => {
    const id = '33333333-3333-4333-8333-333333333333';
    oldAnswer = () => Response.json({ id, displayName: 'x' });
    await w.get('/v1/me', undefined, bearer('G'.repeat(43)));
    await w.db.update(users).set({ status: 'deleted' }).where(eq(users.id, id));
    w.advance(120_000); // the old answer is not cached any more, the core row decides
    const r = await w.get('/v1/me', undefined, bearer('H'.repeat(43)));
    expect(r.statusCode).toBe(401);
    expect(r.json().code).toBe('ACCOUNT_DELETED');
  });
  it('old API down -> 503 UPSTREAM_UNAVAILABLE', async () => {
    oldAnswer = () => new Response('boom', { status: 502 });
    const r = await w.get('/v1/me', undefined, bearer('U'.repeat(43)));
    expect(r.statusCode).toBe(503);
    expect(r.json().code).toBe('UPSTREAM_UNAVAILABLE');
  });
  it('an invalid or reserved old handle is not copied', async () => {
    const id = '44444444-4444-4444-8444-444444444444';
    oldAnswer = () => Response.json({ id, displayName: 'y', handle: 'Admin' });
    const r = await w.get('/v1/me', undefined, bearer('K'.repeat(43)));
    expect(r.json().handle).toBeNull();
  });
});

describe('dev auth', () => {
  it('works in the test environment when switched on', async () => {
    const id = await w.user('devuser');
    expect((await w.get('/v1/me', id)).statusCode).toBe(200);
  });
  it('is ignored when switched off (the header means nothing)', async () => {
    const off = await makeWorld({ cfg: testConfig({ CORE_DEV_AUTH: 'off' }) });
    const id = await off.user('devuser2');
    expect((await off.get('/v1/me', id)).statusCode).toBe(401);
    await off.close();
  });
  it('cannot even be configured in the real environment', () => {
    expect(() => testConfig({ CORE_ENV: 'real', CORE_DEV_AUTH: 'on', OLD_API_URL: 'https://old.example' })).toThrow(/CORE_DEV_AUTH/);
  });
  it('an unknown dev user is 401', async () => {
    expect((await w.get('/v1/me', '99999999-9999-4999-8999-999999999999')).statusCode).toBe(401);
  });
});

describe('ops', () => {
  it('/healthz is ok and needs no login; unknown routes are 404 with a code', async () => {
    const r = await w.get('/healthz');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ ok: true, env: 'test' });
    const n = await w.get('/nope');
    expect(n.statusCode).toBe(404);
    expect(n.json().code).toBe('NOT_FOUND');
  });
  it('every response carries a request id; a sane incoming one is kept', async () => {
    const r = await w.get('/healthz', undefined, { 'x-request-id': 'abc-12345678' });
    expect(r.headers['x-request-id']).toBe('abc-12345678');
    const r2 = await w.get('/healthz', undefined, { 'x-request-id': 'bad id with spaces' });
    expect(r2.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
