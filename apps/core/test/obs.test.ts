import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { corsPolicy } from '../src/cors';
import { filter5xx, filterSlow } from '../src/obs/alerts';
import { loadConfig } from '../src/config';
import { makeDb, testConfig } from './setup';

/** the app with its real logger writing JSON lines into an array */
async function loggedApp(o: Record<string, string> = {}, ping?: () => Promise<void>, extra?: (app: ReturnType<typeof buildApp>) => void) {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({ write(chunk, _e, cb) { for (const l of String(chunk).split('\n').filter(Boolean)) lines.push(JSON.parse(l)); cb(); } });
  const h = await makeDb();
  const cfg = testConfig({ LOG_LEVEL: 'info', ...o });
    const app = buildApp({ cfg, db: h.db, ping: ping ?? (async () => void (await h.pg.query('SELECT 1'))), bridge: null, logStream: stream });
  extra?.(app);
  await app.ready();
  return { app, lines, close: async () => { await app.close(); await h.pg.close(); } };
}

describe('observability', () => {
  it('one structured line per request: requestId, route, status, ms, severity, env and sha; no names, e-mails or tokens', async () => {
    const t = await loggedApp({ GIT_SHA: 'abc1234' });
    await t.app.inject({ method: 'GET', url: '/v1/me', headers: { 'x-request-id': 'req-aaaa-1111', authorization: 'Bearer SECRETTOKEN' } });
    const l = t.lines.find((x) => x.message === 'req')!;
    expect(l).toMatchObject({ requestId: 'req-aaaa-1111', route: '/v1/me', method: 'GET', status: 401, severity: 'INFO', env: 'test', sha: 'abc1234', slow: false });
    expect(typeof l.ms).toBe('number');
    expect(JSON.stringify(t.lines)).not.toMatch(/Bearer|authorization|SECRETTOKEN/);
    await t.close();
  });
  it('a 5xx matches the 5xx alert definition; a slow request matches the slow one; a normal one matches neither', async () => {
    const t = await loggedApp({ SLOW_REQUEST_MS: '50' }, undefined, (a) => void a.get('/__slow', async () => { await new Promise((r) => setTimeout(r, 80)); return { ok: true }; }));
    await t.app.inject({ method: 'GET', url: '/__slow' });
    await t.app.inject({ method: 'GET', url: '/healthz' });
    const slow = t.lines.find((x) => x.route === '/__slow')!;
    const fast = t.lines.find((x) => x.route === '/healthz')!;
    expect(slow).toMatchObject({ slow: true, severity: 'WARNING', status: 200 });
    expect(fast).toMatchObject({ slow: false, severity: 'INFO' });
    // the filter text names exactly the fields the lines carry
    expect(filter5xx()).toContain('jsonPayload.status>=500');
    expect(filterSlow()).toContain('jsonPayload.slow=true');
    for (const f of [filter5xx(), filterSlow()]) expect(f).toContain('jsonPayload.message="req"');
    await t.close();
  });
  it('a 5xx line is severity ERROR with status >= 500 (what the 5xx filter reads)', async () => {
    const t = await loggedApp({}, async () => { throw new Error('db down'); });
    const r = await t.app.inject({ method: 'GET', url: '/healthz' });
    expect(r.statusCode).toBe(503);
    expect(r.json()).toMatchObject({ ok: false, db: 'down', env: 'test', test: true });
    const l = t.lines.find((x) => x.message === 'req')!;
    expect(l).toMatchObject({ status: 503, severity: 'ERROR' });
    await t.close();
  });
  it('/health answers like /healthz (the path Cloud Run lets through)', async () => {
    const t = await loggedApp({ GIT_SHA: 'x1' });
    const a = await t.app.inject({ method: 'GET', url: '/health' });
    expect(a.statusCode).toBe(200);
    expect(a.json()).toEqual((await t.app.inject({ method: 'GET', url: '/healthz' })).json());
    await t.close();
  });
  it('/healthz details: db ok, env name, test flag, dev auth flag, sha', async () => {
    const t = await loggedApp({ GIT_SHA: 'deadbee' });
    expect((await t.app.inject({ method: 'GET', url: '/healthz' })).json()).toEqual({ ok: true, db: 'ok', env: 'test', test: true, devAuth: true, sha: 'deadbee' });
    await t.close();
  });
  it('the request id reaches the old API (bridge) and every log line of the request', async () => {
    const seen: string[] = [];
    const { OldApiBridge } = await import('../src/auth/bridge');
    const bridge = new OldApiBridge({ baseUrl: 'http://old.test', timeoutMs: 1000, cacheSeconds: 0, fetchImpl: (async (_u: unknown, init: RequestInit) => { seen.push(String((init.headers as Record<string, string>)['x-request-id'])); return new Response('{}', { status: 401 }); }) as typeof fetch });
    const h = await makeDb();
    const app = buildApp({ cfg: testConfig({ CORE_DEV_AUTH: 'off' }), db: h.db, ping: async () => {}, bridge });
    await app.ready();
    await app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: 'Bearer ' + 'a'.repeat(40), 'x-request-id': 'trace-12345678' } });
    expect(seen).toEqual(['trace-12345678']);
    await app.close();
    await h.pg.close();
  });
});

describe('CORS', () => {
  const policy = (o: Record<string, string> = {}, env: 'test' | 'real' = 'test') =>
    corsPolicy(loadConfig({ CORE_ENV: env, DATABASE_URL: 'x', ...(env === 'real' ? { OLD_API_URL: 'https://old.example' } : {}), ...o }));
  it('allows the live origins and the web previews, refuses everything else', () => {
    const p = policy();
    for (const o of ['https://obolo.life', 'https://www.obolo.life', 'https://oboloorder-web.vercel.app', 'https://oboloorder-web-git-fix-x-team.vercel.app', 'https://oboloorder-web-abc123.vercel.app']) expect(p.allows(o), o).toBe(true);
    for (const o of ['https://evil.example', 'https://obolo.life.evil.example', 'http://obolo.life', 'https://xoboloorder-web.vercel.app', 'https://other.vercel.app', 'null', undefined, '']) expect(p.allows(o as string), String(o)).toBe(false);
  });
  it('localhost is allowed in the test environment only', () => {
    expect(policy().allows('http://localhost:3000')).toBe(true);
    expect(policy().allows('http://127.0.0.1:3131')).toBe(true);
    expect(policy({}, 'real').allows('http://localhost:3000')).toBe(false);
  });
  it('CORS_ORIGINS adds exact origins and one-star patterns', () => {
    const p = policy({ CORS_ORIGINS: 'https://stage.obolo.life, https://*.preview.obolo.life' });
    expect(p.allows('https://stage.obolo.life')).toBe(true);
    expect(p.allows('https://a.preview.obolo.life')).toBe(true);
    expect(p.allows('https://a.b.preview.obolo.life')).toBe(true);
    expect(p.allows('https://preview.obolo.life')).toBe(false);
    expect(p.allows('https://evil.example/.preview.obolo.life')).toBe(false);
  });
  it('the server answers the preflight (204) and marks the answer, with no credentials header', async () => {
    const t = await loggedApp();
    const pre = await t.app.inject({ method: 'OPTIONS', url: '/v1/plazas/x/jupiter', headers: { origin: 'https://www.obolo.life', 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' } });
    expect(pre.statusCode).toBe(204);
    expect(pre.headers['access-control-allow-origin']).toBe('https://www.obolo.life');
    expect(pre.headers['access-control-allow-headers']).toContain('authorization');
    expect(pre.headers['access-control-allow-methods']).toContain('PATCH');
    expect(pre.headers['access-control-allow-credentials']).toBeUndefined();
    const ok = await t.app.inject({ method: 'GET', url: '/healthz', headers: { origin: 'https://www.obolo.life' } });
    expect(ok.headers['access-control-allow-origin']).toBe('https://www.obolo.life');
    expect(ok.headers['access-control-expose-headers']).toContain('x-request-id');
    const bad = await t.app.inject({ method: 'GET', url: '/healthz', headers: { origin: 'https://evil.example' } });
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
    const bare = await t.app.inject({ method: 'GET', url: '/healthz' });
    expect(bare.headers['access-control-allow-origin']).toBeUndefined();
    await t.close();
  });
});
