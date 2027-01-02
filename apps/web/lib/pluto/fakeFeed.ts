import { PLUTO_GENRES, SHELF, type PlutoGenreId } from './config';
import type { PlutoBook, PlutoSource } from './types';

const TITLES: Record<PlutoGenreId, string[]> = {
  fantasy: ['星をひろう旅', 'ねむりの森の地図', 'ちいさな竜のしごと'], romance: ['雪の日のてがみ', 'となりの席', 'ひみつのしおり'], mystery: ['消えた灯台守', '図書室の足あと', '三つ目のかぎ'],
  poem: ['ゆきのおと', 'まどべの詩', 'はるをまつ'], essay: ['おすすめの一冊', 'ねこと本だな', '読書ノートより'], picture: ['ゆきだるまのおつかい', 'くまのパンやさん', 'おほしさまのベッド'],
  horror: ['夜の本だな', 'ふりむかないで', '階段のとなり'], manga: ['図書委員の一日', 'ひみつ基地ノート', 'ゆき合戦'],
};
const NAMES = ['もも', 'ゆず', 'そら', 'りん', 'はる', 'みお'];
const DAY = 86_400_000;
const bodyOf = (t: string) => `${t}\nむかしむかし、雪のふる夜のことです。\n小さな図書館に、あかりがひとつ、ともっていました。\n\n` + '本のページをめくると、あたたかい声が聞こえてきます。'.repeat(14);
function book(i: number, genre: PlutoGenreId, own: boolean, now: number): PlutoBook {
  const t = TITLES[genre][i % 3]; const image = genre === 'picture' || genre === 'manga';
  return { id: `${own ? 'own' : 'oshi'}-${genre}-${i}`, title: t, genre, author: { userId: own ? 'me' : `u${i % 6}`, displayName: own ? 'わたし' : NAMES[i % NAMES.length] }, text: image ? null : bodyOf(t), imagePages: image ? 12 : 0, pages: image ? 12 : 3 + (i % 9), postedAt: now - (own ? (i + 1) * 2 * DAY : i * 6 * 3_600_000) };
}
export function fakePast(n: number, now = Date.UTC(2027, 0, 1)): PlutoBook[] { return Array.from({ length: Math.min(n, SHELF.cap) }, (_, i) => book(i, PLUTO_GENRES[i % 8].id, true, now)); }
/** the lab's fake source: `past` own books, a shelf of up to 8 per genre, `empty` = nothing anywhere */
export function fakeSource(o: { past?: number; empty?: boolean; now?: number } = {}): PlutoSource & { kept: string[] } {
  const kept: string[] = []; const now = o.now ?? Date.UTC(2027, 0, 1);
  return {
    kept,
    ownPast: async () => (o.empty ? [] : fakePast(o.past ?? 24, now)),
    room: async (g, limit) => (o.empty ? [] : Array.from({ length: Math.min(limit, 90) }, (_, i) => { const b = book(i, g, false, now); return { ...b, id: `oshi-${g}-r${i}`, postedAt: now - (i + 4) * 1.1 * DAY }; })),
    shelf: async (g, limit) => (o.empty ? [] : Array.from({ length: Math.min(limit, 8) }, (_, i) => book(i, g, false, now))),
    around: async (limit) => (o.empty ? [] : Array.from({ length: limit }, (_, i) => book(i, PLUTO_GENRES[i % 8].id, false, now))),
    keep: async (id) => { if (!kept.includes(id)) kept.push(id); },
  };
}
