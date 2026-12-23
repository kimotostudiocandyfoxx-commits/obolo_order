import { describe, expect, it } from 'vitest';
import { createCoreFigureApi, photoStateOf } from './figureClient';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('photoStateOf', () => {
  it('maps the job to the stage photo state', () => {
    expect(photoStateOf(null, false)).toBe('idle');
    expect(photoStateOf(null, true)).toBe('captured');
    expect(photoStateOf({ state: 'idle' }, true)).toBe('captured');
    expect(photoStateOf({ state: 'generating' }, true)).toBe('generating');
    expect(photoStateOf({ state: 'ready' }, false)).toBe('ready');
    expect(photoStateOf({ state: 'failed' }, true)).toBe('failed');
  });
});

describe('createCoreFigureApi', () => {
  it('sends the photo once as raw bytes with the token and an idempotency key, and reads the status', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string, init: RequestInit) => { seen.push({ url, init }); return json(202, { state: 'generating', jobId: 'j1', figureUrl: null, figureThumbUrl: null, figureVersion: null, errorCode: null, remainingToday: 2 }); }) as unknown as typeof fetch;
    const api = createCoreFigureApi({ baseUrl: 'http://core.test/', fetchImpl: f, token: () => 'tok' });
    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3])], { type: 'image/jpeg' });
    const r = await api.start(blob, { idempotencyKey: 'abcdefgh-1' });
    expect(r).toEqual({ ok: true, value: expect.objectContaining({ state: 'generating', jobId: 'j1' }) });
    expect(seen[0].url).toBe('http://core.test/v1/me/profile/face-photo');
    expect(seen[0].init.method).toBe('POST');
    expect(seen[0].init.body).toBe(blob);
    const h = seen[0].init.headers as Record<string, string>;
    expect(h['content-type']).toBe('image/jpeg');
    expect(h['idempotency-key']).toBe('abcdefgh-1');
    expect(h.authorization).toBe('Bearer tok');
  });
  it('maps refusals to a stable code and reason, and a missing server to UPSTREAM_UNAVAILABLE', async () => {
    const api = createCoreFigureApi({ baseUrl: 'http://core.test', token: () => 't', fetchImpl: (async () => json(429, { code: 'RATE_LIMITED', details: { field: 'job', reason: 'daily_limit' } })) as unknown as typeof fetch });
    expect(await api.start(new Blob(['x']))).toEqual({ ok: false, error: { code: 'RATE_LIMITED', reason: 'daily_limit', status: 429 } });
    const down = createCoreFigureApi({ baseUrl: 'http://core.test', token: () => 't', fetchImpl: (async () => { throw new Error('offline'); }) as unknown as typeof fetch });
    expect(await down.start(new Blob(['x']))).toEqual({ ok: false, error: { code: 'UPSTREAM_UNAVAILABLE', status: 0 } });
    expect(await createCoreFigureApi({ baseUrl: '' }).start(new Blob(['x']))).toEqual({ ok: false, error: { code: 'UPSTREAM_UNAVAILABLE', status: 0 } });
  });
});
