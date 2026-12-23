import { describe, expect, it } from 'vitest';
import { chatImageOpen, coreScale, sha256Hex, uploadChatImage, uploadNoteJa } from './upload';

const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6])], { type: 'image/jpeg' });
const res = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** a fake core + store that records calls */
function fake(o: { state?: 'pending' | 'ready'; putStatus?: number; completeStatus?: number; regStatus?: number } = {}) {
  const calls: string[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    const u = String(url);
    const m = init?.method ?? 'GET';
    calls.push(`${m} ${u.replace('https://core.test', '')}`);
    if (u.endsWith('/v1/media')) return o.regStatus ? res(o.regStatus, { code: 'FILE_TOO_LARGE' }) : res(201, { mediaId: 'm1', state: o.state ?? 'pending', existing: false, uploadUrl: o.state === 'ready' ? null : 'https://store.test/put?sig=1', storageKey: 'k' });
    if (u.startsWith('https://store.test')) return new Response(null, { status: o.putStatus ?? 200 });
    if (u.endsWith('/complete')) return o.completeStatus ? res(o.completeStatus, { code: 'BAD_MEDIA_PRESET' }) : res(200, { mediaId: 'm1', state: 'ready' });
    if (u.endsWith('/capabilities')) return res(200, { chatImage: true, chatVideo: false });
    return res(404, { code: 'NOT_FOUND' });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const net = (f: typeof fetch) => ({ baseUrl: 'https://core.test', fetchImpl: f, token: () => 'tok-tok-tok-tok-tok-tok', devUser: () => null });

describe('uploadChatImage', () => {
  it('registers, puts the bytes to the store URL, completes, and returns the media id', async () => {
    const k = fake();
    const r = await uploadChatImage(jpeg(), net(k.f));
    expect(r).toEqual({ ok: true, mediaId: 'm1' });
    expect(k.calls).toEqual(['POST /v1/media', 'PUT https://store.test/put?sig=1', 'POST /v1/media/m1/complete']);
  });
  it('a file the core already has (state ready) is not uploaded again', async () => {
    const k = fake({ state: 'ready' });
    expect((await uploadChatImage(jpeg(), net(k.f))).ok).toBe(true);
    expect(k.calls).toEqual(['POST /v1/media', 'POST /v1/media/m1/complete']);
  });
  it('a refused PUT, a refused registration and a refused complete are reported with their code (a retry repeats safely from the start)', async () => {
    expect(await uploadChatImage(jpeg(), net(fake({ putStatus: 403 }).f))).toEqual({ ok: false, code: 'UPLOAD_REFUSED', status: 403 });
    expect(await uploadChatImage(jpeg(), net(fake({ regStatus: 413 }).f))).toMatchObject({ ok: false, code: 'FILE_TOO_LARGE', status: 413 });
    expect(await uploadChatImage(jpeg(), net(fake({ completeStatus: 422 }).f))).toMatchObject({ ok: false, code: 'BAD_MEDIA_PRESET', status: 422 });
  });
  it('no network = status 0, and the note says so', async () => {
    const f = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    const r = await uploadChatImage(jpeg(), net(f));
    expect(r).toMatchObject({ ok: false, status: 0 });
    expect(uploadNoteJa(r as { ok: false; code: string; status: number })).toContain('つながって');
  });
  it('sends the real sha-256 and size of the bytes', async () => {
    let body = '';
    const f = (async (url: string, init?: RequestInit) => { if (String(url).endsWith('/v1/media')) body = String(init?.body); return res(500, { code: 'INTERNAL' }); }) as unknown as typeof fetch;
    const b = jpeg();
    await uploadChatImage(b, net(f));
    expect(JSON.parse(body)).toEqual({ kind: 'image', mime: 'image/jpeg', bytes: 10, sha256: await sha256Hex(b) });
    expect(await sha256Hex(new Blob(['abc']))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('coreScale / chatImageOpen', () => {
  it('brings the long edge to 1600 and never enlarges', () => {
    expect(coreScale(4000, 3000)).toEqual({ w: 1600, h: 1200 });
    expect(coreScale(800, 600)).toEqual({ w: 800, h: 600 });
    expect(coreScale(1000, 4000)).toEqual({ w: 400, h: 1600 });
  });
  it('is open only when the core says so', async () => {
    expect(await chatImageOpen(net(fake().f))).toBe(true);
    const off = (async () => res(200, { chatImage: false })) as unknown as typeof fetch;
    expect(await chatImageOpen(net(off))).toBe(false);
    const down = (async () => { throw new Error('x'); }) as unknown as typeof fetch;
    expect(await chatImageOpen(net(down))).toBe(false);
  });
});
