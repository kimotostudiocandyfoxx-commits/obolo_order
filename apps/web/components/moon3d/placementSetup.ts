import { DEFAULT_CATALOG } from '@/lib/moon3d/placementCatalog';
import { placeDemoOn, placeOn, type Catalog } from '@/lib/moon3d/itemPlacement';
import { createPlacementController, type PlacementController } from '@/lib/moon3d/placementController';
import { createCorePlacementStore } from '@/lib/moon3d/placementCoreStore';
import { coreActive } from '@/lib/core/flag';
import { browserKV, createLocalStore, createMockServerStore } from '@/lib/moon3d/placementStore';

/**
 * The single hook the plaza page needs for ?place=1: null (and nothing else runs) unless the flag is on. The store is the MOCK SERVER by default (a fake API in localStorage: swap in the real client here when
 * the API exists); ?placestore=local uses the plain local store. `owner` is the viewer's id (a fixed id until the real session id is wired in).
 */
export type PlacementSetup = { controller: PlacementController; catalog: Catalog };
export function createPlacementSetup(params: URLSearchParams, owner = 'me'): PlacementSetup | null {
  if (!placeOn(params.get('place'))) return null;
  const catalog = DEFAULT_CATALOG;
  const kv = browserKV();
  // core on (?core=1): the member's placed items are saved by the core (PLACE_CORE), not in localStorage; ?placestore=local still wins (a debugging aid)
  const store = params.get('placestore') === 'local' ? createLocalStore(kv, catalog) : coreActive() ? createCorePlacementStore() : createMockServerStore(kv, catalog, { latencyMs: 40, demo: placeDemoOn(params.get('placedemo')) });
  return { controller: createPlacementController({ store, catalog, owner }), catalog };
}
