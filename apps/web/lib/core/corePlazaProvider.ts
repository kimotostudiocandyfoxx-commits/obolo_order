import { corePlanetIds } from '@/lib/planet/registry';
import type { RoomState } from '@/lib/interior/model';
import { currentPlanet } from '@/lib/planet/current';
import type { PlazaProvider, UserPlaza } from '@/lib/planet/plazas';
import type { WorkRef } from '@/lib/planet/work';
import { CoreApiError, type CoreClient } from './client';
import { nameOfMockKey, plazaFromCore, roomFromCore, workFromCore } from './mapping';
import type { CorePlaza, CorePlazaList, CoreWork, CoreWorksPage } from './types';

/** the planets the core serves in M1; every other planet keeps the mock */
export const CORE_PLANETS: readonly string[] = corePlanetIds(); // the registry's coreProvider flag (Jupiter and Mercury)
export const isCorePlanet = (p: string): boolean => (CORE_PLANETS as readonly string[]).includes(p);

type PlanetData = {
  list: UserPlaza[];
  byId: Map<string, UserPlaza>;
  rooms: Map<string, RoomState>;
  flying: Map<string, WorkRef[]>;
};

/**
 * PlazaProvider backed by the core. The scenes ask SYNCHRONOUSLY (get / ofWho / list, like the mock), so everything is fetched ahead:
 * `prefetch(planet)` loads the viewer's list (friends first, then the seeded people) and, for every plaza the viewer may enter, the works
 * inside (the room) and the flying works. CoreGate waits for it before the scenes mount. A planet the core does not serve falls back to `mock`.
 */
export interface CorePlazaProvider extends PlazaProvider {
  prefetch(planet: string): Promise<void>;
  /** the room of a visited plaza on the planet being shown (null = not a core plaza: the caller keeps the mock room) */
  roomOf(userId: string, now: number): RoomState | null;
  /** the host's flying works (their newest posts on this planet) for the sofa; null = unknown here */
  flyingOf(userId: string, planet: string): WorkRef[] | null;
  /** the same, fetched when the cache has not got it (the friends' pool) */
  loadFlying(userId: string, planet: string): Promise<WorkRef[]>;
}

export function createCorePlazaProvider(client: CoreClient, mock: PlazaProvider): CorePlazaProvider {
  const data = new Map<string, PlanetData>();
  const pending = new Map<string, Promise<void>>();
  const of = (planet: string): PlanetData => {
    let d = data.get(planet);
    if (!d) data.set(planet, (d = { list: [], byId: new Map(), rooms: new Map(), flying: new Map() }));
    return d;
  };

  async function allInside(userId: string, planet: string): Promise<CoreWork[]> {
    const out: CoreWork[] = [];
    let cursor: string | null = '0';
    while (cursor !== null && out.length < 88) {
      const page: CoreWorksPage = await client.get(`/v1/plazas/${userId}/${planet}/works?limit=88&cursor=${cursor}`);
      out.push(...page.items);
      cursor = page.nextCursor;
    }
    return out;
  }

  async function loadOne(planet: string, dto: CorePlaza, index: number): Promise<void> {
    const d = of(planet);
    const up = plazaFromCore(dto, index);
    d.byId.set(up.userId, up);
    if (dto.gated) return; // nothing inside is revealed; the calm note is all the web needs
    const [inside, flying] = await Promise.all([allInside(dto.userId, planet), client.get<{ items: CoreWork[] }>(`/v1/plazas/${dto.userId}/${planet}/flying`)]);
    d.rooms.set(up.userId, roomFromCore(inside, dto));
    d.flying.set(up.userId, flying.items.map(workFromCore));
  }

  async function run(planet: string): Promise<void> {
    const res = await client.get<CorePlazaList>(`/v1/plazas?planet=${planet}&near=me&limit=88`);
    const d = of(planet);
    d.byId.clear();
    d.rooms.clear();
    d.flying.clear();
    d.list = res.items.map((it, i) => plazaFromCore(it, i));
    await Promise.all(res.items.map((it, i) => loadOne(planet, it, i)));
    d.list.forEach((u) => d.byId.set(u.userId, d.byId.get(u.userId) ?? u));
  }

  /** a mock key (mio, friend1, u:ナギ) or a core id -> the person in this planet's list */
  const resolve = (userId: string, planet: string): UserPlaza | null => {
    const d = of(planet);
    const hit = d.byId.get(userId);
    if (hit) return hit;
    const name = nameOfMockKey(userId);
    return name ? d.list.find((u) => u.displayName === name) ?? null : null;
  };

  return {
    list: (planet) => (isCorePlanet(planet) ? of(planet).list : mock.list(planet)),
    get: (userId, planet) => {
      if (!isCorePlanet(planet)) return mock.get(userId, planet);
      if (!userId || userId === 'me') return null;
      return resolve(userId, planet);
    },
    ofWho: (who, planet) => {
      if (!isCorePlanet(planet)) return mock.ofWho(who, planet);
      const l = of(planet).list;
      return l.length ? l[((who % 6) + 6) % 6 % l.length] : null;
    },
    prefetch(planet) {
      if (!isCorePlanet(planet)) return Promise.resolve();
      let p = pending.get(planet);
      if (!p) pending.set(planet, (p = run(planet).catch((e) => (pending.delete(planet), Promise.reject(e)))));
      return p;
    },
    roomOf(userId, _now) {
      const planet = currentPlanet().id;
      return isCorePlanet(planet) ? of(planet).rooms.get(userId) ?? null : null;
    },
    flyingOf(userId, planet) {
      return isCorePlanet(planet) ? of(planet).flying.get(userId) ?? null : null;
    },
    async loadFlying(userId, planet) {
      const u = resolve(userId, planet);
      if (!u || !isCorePlanet(planet)) return [];
      if (u.friendsOnly && !u.dachi) return []; // ダチのみ and not your ダチ: the list already told us, no request that can only be refused
      const cached = of(planet).flying.get(u.userId);
      if (cached) return cached;
      try {
        const r = await client.get<{ items: CoreWork[] }>(`/v1/plazas/${u.userId}/${planet}/flying`);
        const items = r.items.map(workFromCore);
        of(planet).flying.set(u.userId, items);
        return items;
      } catch (e) {
        if (e instanceof CoreApiError && (e.code === 'FRIENDS_ONLY' || e.code === 'NOT_FOUND')) return [];
        throw e;
      }
    },
  };
}
