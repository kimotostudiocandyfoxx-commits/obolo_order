import { NEPTUNE_GENRES, SHELF, type NeptuneGenreId } from './config';
import type { NeptuneGame, NeptuneSource } from './types';

const TITLES: Record<NeptuneGenreId, string[]> = {
  action: ['あわジャンプ', 'くらげバウンド', 'サンゴをのぼれ'], puzzle: ['まるいパズル', 'しんじゅならべ', 'かいがらブロック'], race: ['うみのレース', 'ペンギンダッシュ', 'かめさんレース'], rhythm: ['あわのリズム', 'かいがらドラム', 'なみのおんぷ'],
  shooting: ['ほしのあわうち', 'クラゲシューター', 'ふかうみ砲'], quiz: ['うみのクイズ', 'さかなあて', 'かいがらクイズ'], story: ['しんかいのぼうけん', 'まいごのタツノオトシゴ', 'ひみつのほらあな'], sim: ['さかな牧場', 'あわのカフェ', 'サンゴのおうち'],
};
const TAGS: readonly (readonly string[])[] = [[], ['retro', 'pixel'], ['together'], ['horror'], ['retro'], []];
const NAMES = ['もも', 'ゆず', 'そら', 'りん', 'はる', 'みお'];
function game(i: number, genre: NeptuneGenreId, own: boolean, now: number): NeptuneGame {
  return { id: `${own ? 'own' : 'oshi'}-${genre}-${i}`, title: TITLES[genre][i % 3], genre, author: { userId: own ? 'me' : `u${i % 6}`, displayName: own ? 'わたし' : NAMES[i % NAMES.length] }, tags: TAGS[i % TAGS.length], mine: own, postedAt: now - (own ? (i + 1) * 36 : (i % 80) + 1) * 3_600_000 };
}
export function fakePast(n: number, now = Date.UTC(2027, 0, 1)): NeptuneGame[] { return Array.from({ length: Math.min(n, SHELF.cap) }, (_, i) => game(i, NEPTUNE_GENRES[i % 8].id, true, now)); }
/** the lab's fake source: `past` own games, a shelf of up to 8 per genre, `empty` = nothing anywhere */
export function fakeSource(o: { past?: number; empty?: boolean; now?: number } = {}): NeptuneSource & { kept: string[] } {
  const kept: string[] = []; const now = o.now ?? Date.UTC(2027, 0, 1);
  return {
    kept,
    ownPast: async () => (o.empty ? [] : fakePast(o.past ?? 24, now)),
    shelf: async (g, limit) => (o.empty ? [] : Array.from({ length: Math.min(limit, 8) }, (_, i) => game(i, g, false, now))),
    // my own flying games (< 88 h: 1 in 5) mixed with the friends' / oshi's, newest first
    around: async (limit) => (o.empty ? [] : Array.from({ length: limit }, (_, i) => { const mine = i % 5 === 2; const g = game(i, NEPTUNE_GENRES[(i * 3) % 8].id, mine, now); return mine ? { ...g, postedAt: now - (i + 1) * 3_600_000 } : g; })),
    keep: async (id) => { if (!kept.includes(id)) kept.push(id); },
  };
}
