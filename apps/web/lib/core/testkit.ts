import { loadRings } from '@/lib/interior/store';
import { plazaOwnerKey } from '@/lib/interior/mock';
import { setCurrentPlanet } from '@/lib/planet/current';
import { canVisit, type PlazaProvider, type UserPlaza } from '@/lib/planet/plazas';
import { planetProvider } from '@/lib/planet/providers';
import { SELF_ID } from '@/lib/showtime/jupiterProvider';
import type { ContractPlaza, ContractPlanet, ContractRoom, ContractSubject, ContractWork } from '../../../../packages/core-types/contract/plazaProvider.contract';

/**
 * Builds the contract's subject from what the SCENES really read: a PlazaProvider (get / ofWho / list), the room through the store
 * (loadRings(plazaOwnerKey(...)): the seam the core installs a room source into), and Showtime's friends' pool through planetProvider().
 * Tests only (not imported by the app).
 */
const KEY: Record<string, string> = { ミオ: 'mio', ソラ: 'sola', ハル: 'haru', ミナ: 'mina', ユキ: 'yuki', リク: 'riku' };
const toPlaza = (u: UserPlaza): ContractPlaza => ({ displayName: u.displayName, worksCount: u.worksCount, oshi: u.oshiTrees, online: u.online, friendsOnly: u.friendsOnly, dachi: u.dachi, memberColor: u.memberColor });

export function providerSubject(o: { provider: () => PlazaProvider; now: number; hidesFriendsOnlyWorks: boolean }): ContractSubject {
  const at = (planet: ContractPlanet) => setCurrentPlanet(planet);
  const get = (name: string, planet: ContractPlanet) => o.provider().get(KEY[name] ?? `u:${name}`, planet);
  return {
    hidesFriendsOnlyWorks: o.hidesFriendsOnlyWorks,
    now: () => o.now,
    async list(planet) { at(planet); return o.provider().list(planet).map(toPlaza); },
    async ofWho(who, planet) { at(planet); const u = o.provider().ofWho(who, planet); return u ? toPlaza(u) : null; },
    async get(name, planet) { at(planet); const u = get(name, planet); return u ? toPlaza(u) : null; },
    async canVisit(name, planet) {
      at(planet);
      const c = canVisit(get(name, planet));
      return c.ok ? 'ok' : c.reason;
    },
    async room(name, planet): Promise<ContractRoom | null> {
      at(planet);
      const u = get(name, planet);
      if (!u || !canVisit(u).ok) return null;
      const st = loadRings(plazaOwnerKey(u.userId, u.worksCount), o.now);
      const works: ContractWork[] = st.works.map((w) => ({ id: w.id, title: w.title, cover: w.image, price: w.price ?? null, publishedAt: w.publishedAt ?? 0 }));
      return { works, floors: st.floors.map((f) => ({ name: f.name, ids: f.workIds })) };
    },
    async flying(name, planet): Promise<ContractWork[]> {
      at(planet);
      const pools = await planetProvider().load({ planet, selfId: SELF_ID, now: o.now, pushed: [] });
      return pools.dachi
        .filter((it) => it.authorName === name && o.now - it.createdAt < 88 * 3600_000)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((it) => ({ id: it.id, title: it.title, cover: it.image, price: it.price ?? null, publishedAt: it.createdAt }));
    },
  };
}
