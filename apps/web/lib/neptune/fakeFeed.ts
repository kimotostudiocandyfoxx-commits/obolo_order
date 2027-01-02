import { NEPTUNE_GENRES, SHELF, type NeptuneGenreId } from './config';
import type { NeptuneGame, NeptuneSource } from './types';

const TITLES: Record<NeptuneGenreId, string[]> = {
  action: ['あわジャンプ', 'くらげバウンド', 'サンゴをのぼれ'], puzzle: ['まるいパズル', 'しんじゅならべ', 'かいがらブロック'], race: ['うみのレース', 'ペンギンダッシュ', 'かめさんレース'], rhythm: ['あわのリズム', 'かいがらドラム', 'なみのおんぷ'],
  shooting: ['ほしのあわうち', 'クラゲシューター', 'ふかうみ砲'], quiz: ['うみのクイズ', 'さかなあて', 'かいがらクイズ'], story: ['しんかいのぼうけん', 'まいごのタツノオトシゴ', 'ひみつのほらあな'], sim: ['さかな牧場', 'あわのカフェ', 'サンゴのおうち'],
};
const TAGS: readonly (readonly string[])[] = [[], ['retro', 'pixel'], ['together'], ['horror'], ['retro'], []];
const NAMES = ['もも', 'ゆず', 'そら', 'りん', 'はる', 'みお'];
/** the lab's stand-ins for MEMBER-MADE games: every other fake game is one made from a game-maker template of its genre (played as the maker's own page); the rest are the built-in sample games */
const TEMPLATE_OF: Record<NeptuneGenreId, NonNullable<NeptuneGame['template']>> = { action: 'dodge', puzzle: 'match', race: 'runner', rhythm: 'rhythm', shooting: 'shooter', quiz: 'quiz', story: 'maze', sim: 'catch' };
function game(i: number, genre: NeptuneGenreId, own: boolean, now: number): NeptuneGame {
  return { ...(i % 2 === 0 ? { template: TEMPLATE_OF[genre] } : {}), id: `${own ? 'own' : 'oshi'}-${genre}-${i}`, title: TITLES[genre][i % 3], genre, author: { userId: own ? 'me' : `u${i % 6}`, displayName: own ? 'わたし' : NAMES[i % NAMES.length] }, tags: TAGS[i % TAGS.length], mine: own, postedAt: now - (own ? (i + 1) * 36 : (i % 80) + 1) * 3_600_000 };
}
export function fakePast(n: number, now = Date.UTC(2027, 0, 1)): NeptuneGame[] { return Array.from({ length: Math.min(n, SHELF.cap) }, (_, i) => game(i, NEPTUNE_GENRES[i % 8].id, true, now)); }
/** the lab's fake source: `past` own games, a shelf of up to 8 per genre, `empty` = nothing anywhere */
export function fakeSource(o: { past?: number; empty?: boolean; now?: number } = {}): NeptuneSource & { kept: string[] } {
  const kept: string[] = []; const now = o.now ?? Date.UTC(2027, 0, 1);
  return {
    kept,
    ownPast: async () => (o.empty ? [] : fakePast(o.past ?? 24, now)),
    /* a real source returns the building's 88 by lib/oshi/gallery.ts bestAndRotating (posts past 88 h only); the lab makes 40 older ones */
    oshiPast: async (g, limit) => (o.empty ? [] : Array.from({ length: Math.min(limit, 40) }, (_, i) => game(i + 8, g, false, now - 100 * 3600 * 1000))),
    push: async () => undefined,
    shelf: async (g, limit) => (o.empty ? [] : Array.from({ length: Math.min(limit, 8) }, (_, i) => game(i, g, false, now))),
    // my own flying games (< 88 h: 1 in 5) mixed with the friends' / oshi's, newest first
    around: async (limit) => (o.empty ? [] : Array.from({ length: limit }, (_, i) => { const mine = i % 5 === 2; const g = game(i, NEPTUNE_GENRES[(i * 3) % 8].id, mine, now); return mine ? { ...g, postedAt: now - (i + 1) * 3_600_000 } : g; })),
    keep: async (id) => { if (!kept.includes(id)) kept.push(id); },
  };
}
