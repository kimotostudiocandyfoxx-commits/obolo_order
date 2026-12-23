import { coreRequest } from '@/lib/core/request';
import { emptyDoc, ROT_STEPS, type PlacedItem, type PlacementDoc, type Reason } from './itemPlacement';
import type { PlacementStore } from './placementStore';

/**
 * The placement store over the core (GET / PUT / DELETE /v1/me/placements, apps/core/src/placement): the member's own placed items live on the server, not in localStorage.
 * Same four calls as the mock (`PlacementStore`), so the plaza and the edit UI do not change. Own items only: the core has no owner in the path, and `others` stays empty
 * (the first release draws only the viewer's own items, PLACEMENT.md). A refused placement comes back as `check: { ok: false, reason }` with the same reasons the web's rules give.
 * One retry on 409 STALE_VERSION (another device edited the layout): reload, apply again.
 */
type Fetcher = { fetchImpl?: typeof fetch; baseUrl?: string; token?: () => string | null; devUser?: () => string | null };
type CoreDoc = { v: 2; version: number; items: { spot: string; item: string; rot: number; at: number }[] };
const REASONS: Reason[] = ['no-spot', 'no-item', 'quota', 'too-big', 'budget', 'bad-item'];

export function createCorePlacementStore(o: Fetcher = {}): PlacementStore {
  let version: number | null = null;
  const toDoc = (owner: string, d: CoreDoc): PlacementDoc => {
    version = d.version;
    const items: PlacedItem[] = d.items.map((i) => ({ spot: i.spot, item: i.item, owner, rot: ((Math.round(i.rot) % ROT_STEPS) + ROT_STEPS) % ROT_STEPS, at: i.at }));
    return { ...emptyDoc(owner), items };
  };
  const ifm = () => (version != null ? { 'if-match': String(version) } : undefined);
  const list = async (owner: string): Promise<PlacementDoc> => {
    const r = await coreRequest<CoreDoc>('GET', '/v1/me/placements', undefined, o);
    if (!r.ok) throw new Error(r.error.code);
    return toDoc(owner, r.value);
  };
  return {
    list,
    async place(owner, spot, item, rot) {
      for (let tries = 0; tries < 2; tries++) {
        const r = await coreRequest<{ doc: CoreDoc }>('PUT', `/v1/me/placements/${spot}`, { item, rot: ((Math.round(rot) % ROT_STEPS) + ROT_STEPS) % ROT_STEPS }, { ...o, headers: ifm() });
        if (r.ok) return { doc: toDoc(owner, r.value.doc), check: { ok: true } };
        if (r.error.code === 'STALE_VERSION' && tries === 0) { await list(owner); continue; }
        const reason = REASONS.find((x) => x === r.error.reason);
        if (reason) return { doc: await list(owner), check: { ok: false, reason } };
        throw new Error(r.error.code);
      }
      throw new Error('STALE_VERSION');
    },
    async remove(owner, spot) {
      for (let tries = 0; tries < 2; tries++) {
        const r = await coreRequest<CoreDoc>('DELETE', `/v1/me/placements/${spot}`, undefined, { ...o, headers: ifm() });
        if (r.ok) return toDoc(owner, r.value);
        if (r.error.code === 'STALE_VERSION' && tries === 0) { await list(owner); continue; }
        throw new Error(r.error.code);
      }
      throw new Error('STALE_VERSION');
    },
    others: async () => [],
  };
}
