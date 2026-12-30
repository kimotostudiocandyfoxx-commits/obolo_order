import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runPlazaContract } from '../../../packages/core-types/contract/plazaProvider.contract';
import { seedId, seedTest, type SeedResult } from '../src/seed/seed';
import { setCurrentPlanet } from '../../web/lib/planet/current';
import { getPlazaProvider } from '../../web/lib/planet/plazas';
import { createCoreClient, CoreApiError } from '../../web/lib/core/client';
import { installCore, uninstallCore } from '../../web/lib/core/install';
import { providerSubject } from '../../web/lib/core/testkit';
import { makeWorld, type World } from './setup';

/**
 * The web's core adapter (apps/web/lib/core) reading THIS server on the seeded database: the real client code, the real mapping, the real
 * provider and the real seams (plaza provider, room source, Showtime's content), only the network is replaced by app.inject. The same
 * contract the web mock passes (packages/core-types/contract) must pass here too.
 */
const publicDir = resolve(__dirname, '../../web/public');
let w: World;
let seeded: SeedResult;
const viewer = seedId('user:viewer');
const MEDIA = 'https://media.test/';

async function realize() {
  w = await makeWorld();
  seeded = await seedTest(w.db, { now: w.clock(), publicDir });
  const calls: string[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const path = url.replace('http://core.test', '');
    calls.push(path);
    const r = await w.app.inject({ method: 'GET', url: path, headers: init.headers as Record<string, string> });
    return new Response(r.body, { status: r.statusCode, headers: { 'content-type': 'application/json', ...(r.headers['x-request-id'] ? { 'x-request-id': String(r.headers['x-request-id']) } : {}) } });
  }) as unknown as typeof fetch;
  const client = createCoreClient({ baseUrl: 'http://core.test', fetchImpl, token: () => null, devUser: () => viewer });
  const h = installCore({ client });
  await h.ready;
  return { calls, client, h };
}

let ctx: Awaited<ReturnType<typeof realize>>;
let installCalls: string[] = [];
beforeAll(async () => {
  ctx = await realize();
  installCalls = [...ctx.calls];
});
afterAll(async () => {
  uninstallCore();
  setCurrentPlanet('jupiter');
  await w.close();
});

runPlazaContract({ describe, it, beforeAll, expect }, 'web adapter on the core', async () => providerSubject({ provider: getPlazaProvider, now: w.clock().getTime(), hidesFriendsOnlyWorks: true }), { extraPeople: true });

describe('web adapter specifics', () => {
  it('reads the core error body { code, message } (not the old API\'s { error: {...} })', async () => {
    const yuki = seedId('user:yuki');
    const err = await ctx.client.get(`/v1/plazas/${yuki}/jupiter`).catch((e) => e);
    expect(err).toBeInstanceOf(CoreApiError);
    expect(err).toMatchObject({ code: 'FRIENDS_ONLY', status: 403 });
    expect(err.requestId).toMatch(/^[0-9a-f-]{36}$/);
    const none = await ctx.client.get('/v1/works/00000000-0000-4000-8000-000000000000').catch((e) => e);
    expect(none).toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });
  it('a network failure is UPSTREAM_UNAVAILABLE with status 0', async () => {
    const down = createCoreClient({ baseUrl: 'http://x', fetchImpl: (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch, token: () => null });
    expect(await down.get('/healthz').catch((e) => e)).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE', status: 0 });
  });
  it('only reads: every request the adapter made was a GET to /v1/plazas', () => {
    expect(installCalls.length).toBeGreaterThan(10);
    for (const c of installCalls) expect(c).toMatch(/^\/v1\/plazas(\?|\/)/);
  });
  it('a core cover is the same picture as the mock\'s: the media key maps (manifest) to the file the mock shows', async () => {
    const p = getPlazaProvider().get('mio', 'jupiter')!;
    setCurrentPlanet('jupiter');
    const { loadRings } = await import('../../web/lib/interior/store');
    const { plazaOwnerKey, plazaRoom } = await import('../../web/lib/interior/mock');
    const room = loadRings(plazaOwnerKey(p.userId, p.worksCount), w.clock().getTime());
    const mockR = plazaRoom('mio', 42, w.clock().getTime()); // the web mock's own generator for the same person
    const keyToSource = new Map(seeded.manifest.map((m) => [m.key, m.source]));
    expect(room.works).toHaveLength(mockR.works.length);
    room.works.forEach((cw, k) => {
      expect(cw.image.startsWith(MEDIA), cw.image).toBe(true);
      const src = keyToSource.get(cw.image.slice(MEDIA.length));
      expect(`/${src}`, `work ${k}`).toBe(mockR.works[k].image);
      expect(cw.title, `work ${k}`).toBe(mockR.works[k].title);
    });
  });
  it('the friends\' pool: the core\'s flying works for the six; ユキ (ダチのみ) is left out; the oshi pools stay the mock\'s', async () => {
    const { planetProvider } = await import('../../web/lib/planet/providers');
    setCurrentPlanet('jupiter');
    const pools = await planetProvider().load({ planet: 'jupiter', selfId: 'me', now: w.clock().getTime(), pushed: ['cat'] });
    const names = new Set(pools.dachi.map((x) => x.authorName));
    expect([...names].sort()).toEqual(['ソラ', 'ハル', 'ミオ', 'ミナ', 'リク'].sort());
    expect(pools.dachi).toHaveLength(4 + 3 + 4 + 3 + 3);
    for (const it of pools.dachi) expect(it.gardenKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(pools.oshi.length).toBeGreaterThan(0);
  });
  it('the host\'s sofa plays the host\'s own flying works', async () => {
    const { hostShowItems } = await import('../../web/lib/planet/hostShow');
    setCurrentPlanet('jupiter');
    const mio = getPlazaProvider().get('mio', 'jupiter')!;
    const items = hostShowItems(mio, w.clock().getTime());
    expect(items).toHaveLength(4);
    expect(new Set(items.map((i) => i.gardenKey))).toEqual(new Set([mio.userId]));
  });
  it('planets the core does not serve keep the mock (Saturn)', () => {
    expect(getPlazaProvider().get('mio', 'saturn')?.displayName).toBe('ミオ');
    expect(getPlazaProvider().get('mio', 'saturn')?.userId).toBe('mio');
  });
});
