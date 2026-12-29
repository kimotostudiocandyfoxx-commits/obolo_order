import type { CoreWork } from '@/lib/core/types';
import { mockHasPosted } from '@/lib/works/post';
import { worksStore } from '@/lib/works/store';
import type { FlyItem } from './furniture';

/**
 * Where the furniture's picker gets the member's works: the OWN works only (`GET /v1/me/works`, lib/works/store.ts: the mock in memory, the core with ?core=1). A collected work is never listed (decision D3);
 * a work posted before (flying now, past its 88 hours, or taken back) is listed as `posted` so the rules refuse it. Pure mapping + one fetch, tested.
 */
export type LaunchItem = FlyItem & { title: string; /** the picture or the cover */ imageUrl?: string };
export type FurnitureSource = { list: () => Promise<LaunchItem[]> };

export const itemOfWork = (w: CoreWork): LaunchItem => ({ id: w.id, kind: w.kind, mine: true, posted: w.publishedAt != null || w.planet != null || w.flying, title: w.title, imageUrl: w.cover || undefined });

export const worksSource = (): FurnitureSource => ({
  list: async () => { const r = await worksStore().list(); return r.ok ? r.value.items.map(itemOfWork) : []; },
});
/** a fixed list (the lab, tests, ?furndemo=1) */
export const fixedSource = (items: readonly LaunchItem[]): FurnitureSource => ({ list: async () => items.map((i) => ({ ...i, posted: i.posted || mockHasPosted(i.id) })) });
/** four demo works: two pictures, one song, one already flying (the lab and ?furndemo=1) */
export const DEMO_ITEMS: readonly LaunchItem[] = [
  { id: 'demo-art-1', kind: 'art', mine: true, title: 'あさやけ' },
  { id: 'demo-art-2', kind: 'art', mine: true, title: 'ねこのまち' },
  { id: 'demo-song-1', kind: 'song', mine: true, title: 'ゆうぐれ' },
  { id: 'demo-art-3', kind: 'art', mine: true, posted: true, title: 'とんでいる え' },
];
