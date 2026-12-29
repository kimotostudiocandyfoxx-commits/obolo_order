import { listBluena, type BluenaEntry } from '@/lib/bluena/api';
import { mockHasPosted } from '@/lib/works/post';
import type { FlyItem } from './furniture';

/**
 * Where the furniture's picker gets the member's works: the Bluena shelf through lane B1's thin client (`lib/bluena/api.ts listBluena`: own works first, each with its flight state `fly`).
 * OWN works only (`source === 'made'`; a collected work is never listed: decision D3); a work flown before (`posted`: flying now or past its 88 hours) or taken back (`back`) is listed as
 * `posted` so the rules refuse it (a work posted once can never be posted again: D2). Pure mapping + one call, tested.
 */
export type LaunchItem = FlyItem & { title: string; /** the picture or the cover */ imageUrl?: string };
export type FurnitureSource = { list: () => Promise<LaunchItem[]> };

export const itemOfEntry = (e: BluenaEntry): LaunchItem => ({ id: e.id, kind: e.kind, mine: e.source === 'made', posted: e.fly === 'posted' || e.fly === 'back', title: e.title, imageUrl: e.imageUrl });

export const bluenaSource = (): FurnitureSource => ({
  list: async () => { const r = await listBluena(); return r.ok ? r.value.filter((e) => e.source === 'made').map(itemOfEntry) : []; },
});
/** a fixed list (the lab, tests, ?furndemo=1); what the mock core has already posted shows as posted */
export const fixedSource = (items: readonly LaunchItem[]): FurnitureSource => ({ list: async () => items.map((i) => ({ ...i, posted: i.posted || mockHasPosted(i.id) })) });
/** four demo works: two pictures, one song, one already flying (the lab and ?furndemo=1) */
export const DEMO_ITEMS: readonly LaunchItem[] = [
  { id: 'demo-art-1', kind: 'art', mine: true, title: 'あさやけ' },
  { id: 'demo-art-2', kind: 'art', mine: true, title: 'ねこのまち' },
  { id: 'demo-song-1', kind: 'song', mine: true, title: 'ゆうぐれ' },
  { id: 'demo-art-3', kind: 'art', mine: true, posted: true, title: 'とんでいる え' },
];
