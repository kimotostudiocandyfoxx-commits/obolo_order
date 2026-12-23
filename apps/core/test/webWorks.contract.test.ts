import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCoreWorksStore } from '../../web/lib/works/coreWorks';
import { createMockWorksStore } from '../../web/lib/works/store';
import { createCoreBluenaStore } from '../../web/lib/bluena/coreStore';
import { viewOf } from '../../web/lib/moon3d/collectionModel';
import { FakeMediaBackend } from '../src/media/backend';
import { makeMoneyWorld, type MoneyWorld } from './moneySetup';

/** The web's works store (apps/web/lib/works) against THIS server: upload (register, put to the fake store, complete), save with an Idempotency-Key, list, delete, and the 'made' row of Bluena. */
let w: MoneyWorld;
beforeAll(async () => void (w = await makeMoneyWorld({ start: '2026-12-22T12:00:00Z', env: { COLLECT_CORE_ENABLED: 'true', MEDIA_MAX_FILE_BYTES: '5000000', USER_TOTAL_QUOTA_BYTES: '20000000' } })));
afterAll(async () => void (await w.close()));

const fetchFor = (userId: string) => (async (url: string, init: RequestInit) => {
  const r = await w.app.inject({ method: init.method as 'GET', url: url.replace('http://core.test', ''), headers: { 'x-dev-user': userId, ...(init.headers as Record<string, string>) }, payload: init.body as string | undefined });
  return new Response(r.statusCode === 204 ? null : r.body, { status: r.statusCode, headers: { 'content-type': 'application/json' } });
}) as unknown as typeof fetch;
/** the "object store": a PUT to the presigned URL puts the object in the fake backend with a webp probe result */
const putFor = (backend: FakeMediaBackend) => (async (url: string, init: RequestInit) => {
  const key = String(url).replace('https://upload.fake.invalid/', '');
  backend.put(key, { bytes: (init.body as Uint8Array).byteLength, meta: { mime: 'image/webp', width: 640, height: 480, hasExif: false } });
  return new Response(null, { status: 200 });
}) as unknown as typeof fetch;
const mk = (u: string) => createCoreWorksStore({ baseUrl: 'http://core.test', token: () => u, fetchImpl: fetchFor(u), putImpl: putFor(w.backend) });

describe('the web works store on the real server', () => {
  it('upload -> save (idempotent) -> list -> appears in Bluena\'s made row -> posted shows on the planet -> delete', async () => {
    const me = await w.user('ww-me');
    const s = mk(me);
    const bytes = new Uint8Array(1500).map((_, i) => (i * 7) % 251);
    const up = await s.uploadFile({ bytes, mime: 'image/webp', kind: 'image' });
    expect(up.ok, JSON.stringify(up)).toBe(true);
    if (!up.ok) return;
    const a = await s.create({ kind: 'art', title: 'ほしぞら', mediaId: up.value.mediaId }, 'works-key-0001');
    expect(a.ok && a.value.created).toBe(true);
    const again = await s.create({ kind: 'art', title: 'ほしぞら', mediaId: up.value.mediaId }, 'works-key-0001');
    expect(again.ok && again.value.created).toBe(false);
    expect(again.ok && a.ok && again.value.work.id === a.value.work.id).toBe(true);
    // the same file again is the same media (stored once)
    expect(await s.uploadFile({ bytes, mime: 'image/webp', kind: 'image' })).toEqual({ ok: true, value: { mediaId: up.value.mediaId } });
    const posted = await s.create({ kind: 'art', title: 'とばす', mediaId: up.value.mediaId, post: true }, 'works-key-0002');
    expect(posted.ok && posted.value.work).toMatchObject({ planet: 'jupiter', flying: true });
    const list = await s.list();
    expect(list.ok && list.value.items.map((x) => x.title).sort()).toEqual(['ほしぞら', 'とばす'].sort());
    // Bluena's made row shows both
    const b = createCoreBluenaStore({ baseUrl: 'http://core.test', token: () => me, fetchImpl: fetchFor(me) });
    const lib = await b.load();
    expect(lib.ok && viewOf(lib.value)[0].items.map((i) => i.title).sort()).toEqual(['ほしぞら', 'とばす'].sort());
    // the own planet shape: the posted one is flying on Jupiter
    const fly = (await w.req('GET', `/v1/plazas/${me}/jupiter/flying`, me)).json();
    expect(fly.items.map((x: { title: string }) => x.title)).toEqual(['とばす']);
    expect(a.ok && (await s.remove(a.value.work.id)).ok).toBe(true);
    expect(a.ok && (await s.remove(a.value.work.id)).ok).toBe(true);
    const after = await s.list();
    expect(after.ok && after.value.items.map((x) => x.title)).toEqual(['とばす']);
  });
  it('errors keep calm codes (a work without a finished file, no login, no connection); the mock has the same four calls', async () => {
    const me = await w.user('ww-err');
    const s = mk(me);
    const bad = await s.create({ kind: 'art', title: 'x', mediaId: '00000000-0000-4000-8000-000000000000' }, 'works-key-0003');
    expect(bad).toEqual({ ok: false, error: { code: 'BAD_REQUEST', status: 400 } });
    const down = createCoreWorksStore({ baseUrl: 'http://core.test', token: () => 'x'.repeat(20), fetchImpl: (async () => { throw new Error('x'); }) as unknown as typeof fetch });
    expect(await down.list()).toEqual({ ok: false, error: { code: 'NETWORK', status: 0 } });
    const m = createMockWorksStore();
    const c = await m.create({ kind: 'art', title: 'm', mediaId: 'x' }, 'k1');
    expect(c.ok && c.value.created).toBe(true);
    expect((await m.create({ kind: 'art', title: 'm', mediaId: 'x' }, 'k1')).ok).toBe(true);
    expect((await m.list()).ok).toBe(true);
    expect(c.ok && (await m.remove(c.value.work.id)).ok).toBe(true);
  });
});
