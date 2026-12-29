import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { cleanRenderer, GlTelemetry } from '../src/telemetry/gl';
import { makeDb, testConfig } from './setup';

const good = { v: 1, event: 'gl_unsupported', reason: 'no_webgl2', screen: 'templestart', ua: 'ios_safari', major: 15, webgl1: true, webgl2: false, maxTex: 4096, renderer: 'Apple GPU', build: 'abc1234', sid: 'k3j9x0a1b2c3d4e5' };

async function server(o: Record<string, string> = {}) {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({ write(chunk, _e, cb) { for (const l of String(chunk).split('\n').filter(Boolean)) lines.push(JSON.parse(l)); cb(); } });
  const h = await makeDb();
  const app = buildApp({ cfg: testConfig({ LOG_LEVEL: 'info', ...o }), db: h.db, ping: async () => void (await h.pg.query('SELECT 1')), bridge: null, logStream: stream });
  await app.ready();
  return { app, lines, close: async () => { await app.close(); await h.pg.close(); } };
}
const post = (app: Awaited<ReturnType<typeof server>>['app'], payload: unknown, type = 'text/plain;charset=UTF-8', ip?: string) =>
  app.inject({ method: 'POST', url: '/v1/telemetry/gl', headers: { 'content-type': type }, payload: typeof payload === 'string' ? payload : JSON.stringify(payload), ...(ip ? { remoteAddress: ip } : {}) });

describe('GL telemetry schema', () => {
  it('accepts the documented payload and rejects any extra field (a user id can never ride along)', () => {
    expect(GlTelemetry.safeParse(good).success).toBe(true);
    expect(GlTelemetry.safeParse({ ...good, userId: 'u1' }).success).toBe(false);
    expect(GlTelemetry.safeParse({ ...good, email: 'a@b.c' }).success).toBe(false);
  });
  it('rejects bad values: unknown event / ua, odd characters, a huge texture, a bad session id', () => {
    for (const bad of [{ event: 'x' }, { ua: 'Mozilla/5.0 (iPhone)' }, { reason: 'a b' }, { maxTex: 1e9 }, { major: -1 }, { sid: 'short' }, { sid: 'UPPERCASE_NOT_OK_1234' }, { build: 'a b' }, { v: 2 }, { webgl2: 'yes' }]) {
      expect(GlTelemetry.safeParse({ ...good, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
  });
  it('trims the renderer to 120 characters and strips e-mail, urls, serial-like digit runs and odd characters', () => {
    expect(cleanRenderer('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)')).toBe('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)');
    expect(cleanRenderer('GPU taro@example.com https://x.test/a serial 123456789012 <b>ok</b>')).toBe('GPU serial bok/b');
    expect(cleanRenderer('x'.repeat(300)).length).toBe(120);
    expect(GlTelemetry.parse({ ...good, renderer: `${'y'.repeat(200)}@` }).renderer.length).toBeLessThanOrEqual(120);
  });
});

describe('POST /v1/telemetry/gl', () => {
  it('needs no login, answers 204 and writes exactly one gl_telemetry line without caller details', async () => {
    const t = await server();
    const r = await post(t.app, good, 'text/plain;charset=UTF-8', '203.0.113.9');
    expect(r.statusCode).toBe(204);
    const l = t.lines.filter((x) => x.message === 'gl_telemetry');
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ severity: 'INFO', env: 'test', gl: good });
    const all = JSON.stringify(t.lines);
    expect(all).not.toMatch(/203\.0\.113\.9|authorization|cookie|user-agent/i);
    await t.close();
  });
  it('also takes application/json, and trims the renderer before it is logged', async () => {
    const t = await server();
    expect((await post(t.app, { ...good, renderer: 'GPU me@example.com' }, 'application/json')).statusCode).toBe(204);
    expect((t.lines.find((x) => x.message === 'gl_telemetry') as { gl: { renderer: string } }).gl.renderer).toBe('GPU');
    await t.close();
  });
  it('400 for a bad payload, bad JSON or an extra field; nothing is logged', async () => {
    const t = await server();
    expect((await post(t.app, { ...good, event: 'nope' })).statusCode).toBe(400);
    expect((await post(t.app, '{not json')).statusCode).toBe(400);
    expect((await post(t.app, { ...good, userId: 'u1' })).statusCode).toBe(400);
    expect(t.lines.filter((x) => x.message === 'gl_telemetry')).toHaveLength(0);
    await t.close();
  });
  it('rejects an oversize body (413) without logging it', async () => {
    const t = await server();
    const r = await post(t.app, { ...good, renderer: 'z'.repeat(5000) });
    expect(r.statusCode).toBe(413);
    expect(t.lines.filter((x) => x.message === 'gl_telemetry')).toHaveLength(0);
    await t.close();
  });
  it('rate limit: one client address gets 429 past the per-minute number, another address is not affected', async () => {
    const t = await server({ GL_TELEMETRY_PER_MINUTE: '3' });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await post(t.app, good, 'text/plain', '198.51.100.1')).statusCode);
    expect(codes).toEqual([204, 204, 204, 429, 429]);
    expect((await post(t.app, good, 'text/plain', '198.51.100.2')).statusCode).toBe(204);
    expect(t.lines.filter((x) => x.message === 'gl_telemetry')).toHaveLength(4);
    await t.close();
  });
  it('global cap: the whole service stops at the global number even from many addresses', async () => {
    const t = await server({ GL_TELEMETRY_GLOBAL_PER_MINUTE: '2' });
    const codes: number[] = [];
    for (const ip of ['192.0.2.1', '192.0.2.2', '192.0.2.3']) codes.push((await post(t.app, good, 'text/plain', ip)).statusCode);
    expect(codes).toEqual([204, 204, 429]);
    await t.close();
  });
  it('a browser (beacon, text/plain) from an unknown origin is still accepted: it needs no CORS answer', async () => {
    const t = await server();
    const r = await t.app.inject({ method: 'POST', url: '/v1/telemetry/gl', headers: { 'content-type': 'text/plain', origin: 'https://www.obolo.life' }, payload: JSON.stringify(good) });
    expect(r.statusCode).toBe(204);
    await t.close();
  });
});
