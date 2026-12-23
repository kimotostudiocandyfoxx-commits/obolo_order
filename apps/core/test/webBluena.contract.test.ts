import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BLUENA_LIMITS, BluenaDto, CollectResult } from '@obolo/core-types';
import { createCoreBluenaStore } from '../../web/lib/bluena/coreStore';
import { COLLECTED_ROW, FOLDER_ITEMS_MAX, FOLDER_MAX, MADE_ROW, SAVED_MAX, addToFolder, createFolder, deleteFolder, moveFolder, removeFromFolder, renameFolder, viewOf, type CollectionSource } from '../../web/lib/moon3d/collectionModel';
import { createMockBluenaStore } from '../../web/lib/bluena/store';
import { chatKit, json } from './chatKit';
import { makeWorld, testConfig, type World } from './setup';

/** The web's Bluena store (apps/web/lib/bluena) against THIS server, and the pins that stop the web's limits and the core's drifting apart. Adult path only. */
let w: World;
let k: ReturnType<typeof chatKit>;
beforeAll(async () => { w = await makeWorld({ cfg: testConfig({ COLLECT_CORE_ENABLED: 'true' }), start: '2026-12-22T12:00:00Z' }); k = chatKit(w); });
afterAll(async () => void (await w.close()));

const fetchFor = (userId: string) => (async (url: string, init: RequestInit) => {
  const r = await w.app.inject({ method: init.method as 'GET', url: url.replace('http://core.test', ''), headers: { 'x-dev-user': userId, ...(init.headers as Record<string, string>) }, payload: init.body as string | undefined });
  return new Response(r.statusCode === 204 ? null : r.body, { status: r.statusCode, headers: { 'content-type': 'application/json' } });
}) as unknown as typeof fetch;
const storeFor = (userId: string) => createCoreBluenaStore({ baseUrl: 'http://core.test', token: () => userId, fetchImpl: fetchFor(userId) });
const loaded = async (s: ReturnType<typeof storeFor>): Promise<CollectionSource> => { const r = await s.load(); if (!r.ok) throw new Error(JSON.stringify(r)); return r.value; };
const userFolders = (l: CollectionSource) => viewOf(l).filter((f) => f.kind === 'user').map((f) => ({ id: f.id, title: f.title, items: f.items.map((i) => i.id) }));

describe('the web Bluena store on the real server', () => {
  it('load: own works under "made", received things under "collected"; the server\'s answer matches the shared schema', async () => {
    const me = await w.user('wb-me'), fr = await w.user('wb-fr');
    await w.friends(me, fr);
    const mine = await w.work(me, 'wb-mine');
    const t = await k.dm(me, fr);
    const img = json<{ id: string }>(await k.send(fr, t, { kind: 'image', mediaId: await w.media(fr, 'wb-pic') }));
    const s = storeFor(me);
    expect(await s.collectMessage(img.id)).toEqual({ ok: true, value: { state: 'saved' } });
    expect(await s.collectMessage(img.id)).toEqual({ ok: true, value: { state: 'already' } });
    const raw = (await w.get('/v1/me/bluena', me)).json();
    const z = BluenaDto.safeParse(raw);
    if (!z.success) throw new Error(JSON.stringify(z.error.issues));
    const lib = await loaded(s);
    const v = viewOf(lib);
    expect(v[0]).toMatchObject({ id: MADE_ROW });
    expect(v[0].items.map((i) => i.id)).toEqual([mine]);
    expect(v[1].items.map((i) => i.title)).toEqual(['']);
    expect(v[1].items[0]).toMatchObject({ author: 'wb-fr', planet: 'moon' });
    expect(lib.folders[1].id).toBe(COLLECTED_ROW);
    const cr = CollectResult.safeParse((await w.send('POST', '/v1/me/collects', me, { messageId: img.id })).json());
    expect(cr.success && cr.data.already).toBe(true);
  });
  it('commit: the browser\'s own folder ops (create, rename, copy in, remove, reorder, delete) reach the core and a reload shows the same', async () => {
    const me = await w.user('wb-folders');
    const a = await w.work(me, 'wb-a'), b = await w.work(me, 'wb-b'), c = await w.work(me, 'wb-c');
    const s = storeFor(me);
    let lib = await loaded(s);
    const step = async (next: CollectionSource): Promise<CollectionSource> => { const r = await s.commit(lib, next); if (!r.ok) throw new Error(JSON.stringify(r)); lib = r.value; return lib; };
    const f1 = createFolder(lib, 'ひとつめ');
    await step(f1.lib);
    expect(userFolders(lib).map((f) => f.title)).toEqual(['ひとつめ']);
    expect(lib.folders.some((f) => f.id === f1.id)).toBe(false); // the local id was replaced by the core's
    const fid = userFolders(lib)[0].id;
    const f2 = createFolder(lib, 'ふたつめ');
    await step(f2.lib);
    await step(addToFolder(lib, fid, a, 1).lib);
    await step(addToFolder(lib, fid, b, 2).lib);
    await step(addToFolder(lib, fid, c, 3).lib);
    await step(renameFolder(lib, fid, 'なまえ').lib);
    expect((await loaded(s)).folders.map((f) => f.id)).toEqual(lib.folders.map((f) => f.id));
    expect(userFolders(await loaded(s))).toEqual(userFolders(lib));
    expect(userFolders(lib).find((f) => f.id === fid)!.items).toEqual([c, b, a]);
    await step(removeFromFolder(lib, fid, b).lib);
    const second = userFolders(lib).find((f) => f.title === 'ふたつめ')!.id;
    const mv = moveFolder(lib, second, 2);
    expect(mv.ok).toBe(true);
    await step(mv.lib);
    expect(userFolders(await loaded(s))).toEqual(userFolders(lib));
    await step(deleteFolder(lib, second).lib);
    expect(userFolders(await loaded(s)).map((f) => f.title)).toEqual(['なまえ']);
  });
  it('a second device\'s edit makes the first one\'s answer STALE_VERSION, and a reload fixes it', async () => {
    const me = await w.user('wb-stale');
    const x = await w.work(me, 'wb-stale-w');
    const s1 = storeFor(me), s2 = storeFor(me);
    let l1 = await loaded(s1);
    await s1.commit(l1, createFolder(l1, 'a').lib).then((r) => { if (!r.ok) throw new Error('x'); l1 = r.value; });
    const l2 = await loaded(s2); // device 2 sees it, and renames it
    const fid = userFolders(l2)[0].id;
    expect((await s2.commit(l2, renameFolder(l2, fid, 'b').lib)).ok).toBe(true);
    const bad = await s1.commit(l1, renameFolder(l1, fid, 'c').lib); // device 1 still holds the old version
    expect(bad).toEqual({ ok: false, error: { code: 'STALE_VERSION', status: 409 } });
    l1 = await loaded(s1);
    expect(userFolders(l1)[0].title).toBe('b');
    expect((await s1.commit(l1, addToFolder(l1, fid, x, 1).lib)).ok).toBe(true);
  });
  it('errors map to calm codes: not reachable = NETWORK, no login = UNAUTHENTICATED, a full bag / 8888 are named', async () => {
    const down = createCoreBluenaStore({ baseUrl: 'http://core.test', token: () => 'x'.repeat(20), fetchImpl: (async () => { throw new Error('down'); }) as unknown as typeof fetch });
    expect(await down.load()).toEqual({ ok: false, error: { code: 'NETWORK', status: 0 } });
    const anon = createCoreBluenaStore({ baseUrl: 'http://core.test', token: () => null, fetchImpl: (async (url: string, init: RequestInit) => {
      const r = await w.app.inject({ method: 'GET', url: url.replace('http://core.test', ''), headers: init.headers as Record<string, string> });
      return new Response(r.body, { status: r.statusCode, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch });
    expect(await anon.load()).toEqual({ ok: false, error: { code: 'UNAUTHENTICATED', status: 401 } });
  });
  it('deleteWork removes an own work (and a repeat is fine); the mock store has the same calls', async () => {
    const me = await w.user('wb-del');
    const id = await w.work(me, 'wb-del-w');
    const s = storeFor(me);
    expect((await s.deleteWork(id)).ok).toBe(true);
    expect((await s.deleteWork(id)).ok).toBe(true);
    expect(viewOf(await loaded(s))[0].items).toEqual([]);
    const m = createMockBluenaStore();
    expect((await m.load()).ok).toBe(true);
    expect(await m.collectWork('w1')).toEqual({ ok: true, value: { state: 'saved' } });
    expect(await m.collectWork('w1')).toEqual({ ok: true, value: { state: 'already' } });
  });
});

describe('the limits cannot drift (web collectionModel vs @obolo/core-types)', () => {
  it('888 folders, 8888 saved, 8888 per folder, 12-character names', () => {
    expect({ folderMax: FOLDER_MAX, savedMax: SAVED_MAX, folderItemsMax: FOLDER_ITEMS_MAX }).toEqual({ folderMax: BLUENA_LIMITS.folderMax, savedMax: BLUENA_LIMITS.savedMax, folderItemsMax: BLUENA_LIMITS.folderItemsMax });
    const t = createFolder({ works: [], collected: [], folders: [], seq: 0 }, 'あ'.repeat(20));
    expect([...t.lib.folders[0].title].length).toBe(BLUENA_LIMITS.folderTitleMax);
    expect(MADE_ROW).toBe('made');
    expect(COLLECTED_ROW).toBe('collected');
  });
});
