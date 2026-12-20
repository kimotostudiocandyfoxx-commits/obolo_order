import { jupiterMockPools, LAB_DACHI } from '@/lib/showtime/jupiterProvider';
import type { ContentProvider, ProviderCtx, ShowPools } from '@/lib/showtime/types';
import { isCorePlanet, type CorePlazaProvider } from './corePlazaProvider';
import { showItemOf } from './mapping';
import { CoreApiError } from './client';

/**
 * Showtime's content for a planet the core serves. The friends' pool ('dachi': the posts flying round My Tree, the same people the meadow
 * lets fly round) comes from the core: each person's flying works (younger than 88 h). A person whose plaza is ダチのみ and not yours has
 * none to show you (the core answers 403 FRIENDS_ONLY, which is the rule, not an error). The oshi and oshi-tree pools are not in M1 and
 * stay the mock's. Other planets keep the mock provider.
 */
export function createCoreContentProvider(planet: string, plazas: CorePlazaProvider, mock: ContentProvider): ContentProvider {
  if (!isCorePlanet(planet)) return mock;
  return {
    planet,
    async load(ctx: ProviderCtx): Promise<ShowPools> {
      const base = jupiterMockPools(ctx);
      const people = ctx.dachi?.length ? ctx.dachi : LAB_DACHI;
      const dachi: ShowPools['dachi'] = [];
      for (const d of people) {
        const u = plazas.get(`u:${d.name}`, planet); // the person by display name
        if (!u) continue;
        let works;
        try {
          works = await plazas.loadFlying(u.userId, planet);
        } catch (e) {
          if (e instanceof CoreApiError) continue; // one person failing must not empty the sofa
          throw e;
        }
        for (const w of works) dachi.push(showItemOf(w, { authorId: d.id, gardenKey: u.userId }));
      }
      return { ...base, dachi };
    },
  };
}
