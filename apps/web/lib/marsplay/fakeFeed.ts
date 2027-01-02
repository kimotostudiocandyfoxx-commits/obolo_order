import { MARS_GENRES, WALL, type MarsGenreId } from './config';
import { getPlazaProvider } from '@/lib/planet/plazas';
import type { MarsFilm, MarsSource } from './types';

const TITLES: Record<MarsGenreId, string[]> = {
  anime: ['さくらの砂の道', 'ちいさな映写技師', 'テントのねこ'], film: ['夕やけの座席', 'ひみつのフィルム', '風のてがみ'], travel: ['岩山をこえて', '砂漠の一日', 'ランタンの町'], dance: ['砂のワルツ', 'ポップコーンステップ', 'くるくるリボン'],
  mv: ['ももいろの空', 'ランプのうた', '花びらパレード'], daily: ['朝のテント', 'クッションの午後', 'おさんぽ日記'], food: ['ポップコーンの作りかた', '砂漠のおべんとう', 'いちごの日'], comedy: ['なくしたリール', '三つめの椅子', 'まちがえた上映'],
};
/** the shared lab members (lib/planet/plazas.ts), so that a maker can be visited */
const WHO = ['mio', 'sola', 'haru', 'mina', 'yuki', 'riku'], NAMES = ['ミオ', 'ソラ', 'ハル', 'ミナ', 'ユキ', 'リク'];
const HOUR = 3_600_000;
export const POSTERS = 8, CLIPS = 8, WINDOW_H = 88;
const film = (i: number, genre: MarsGenreId, own: boolean, now: number): MarsFilm => { const g = MARS_GENRES.findIndex((x) => x.id === genre); const k = (i * 3 + g * 2) % POSTERS; return { id: `${own ? 'own' : 'oshi'}-${genre}-${i}`, title: TITLES[genre][i % 3], genre, author: { userId: own ? 'me' : WHO[i % 6], displayName: own ? 'わたし' : NAMES[i % NAMES.length] }, poster: `/mars/poster-${k}.webp`, src: `/mars/clip-${k % CLIPS}.mp4`, seconds: 8, postedAt: now - (own ? (WINDOW_H + (i < 2 ? 3 + i * 5 : i * 48)) * HOUR : i * 6 * HOUR) }; };
export const fakePast = (n: number, now = Date.UTC(2027, 0, 2)): MarsFilm[] => Array.from({ length: Math.max(0, Math.min(n, WALL.cap)) }, (_, i) => film(i, MARS_GENRES[i % 8].id, true, now));
/** friends / oshi only while the film flies: posted less than 88 hours ago */
export const flying = (f: MarsFilm, now: number): boolean => now - f.postedAt < WINDOW_H * HOUR && now >= f.postedAt;
export function fakeSource(o: { past?: number; empty?: boolean; now?: number; /** films in every genre's pool (QA) */ gallery?: number } = {}): MarsSource & { kept: string[] } {
  const kept: string[] = []; const now = o.now ?? Date.UTC(2027, 0, 2); const many = (n: number, g: (i: number) => MarsGenreId) => Array.from({ length: n }, (_, i) => film(i, g(i), false, now)).filter((f) => flying(f, now));
  return {
    kept, ownPast: async (who) => (o.empty ? [] : !who ? fakePast(o.past ?? 88, now) : fakePast(Math.max(1, getPlazaProvider().get(who, 'mars')?.worksCount ?? 1), now).map((f) => ({ ...f, id: `${who}-${f.id}`, author: { userId: who, displayName: getPlazaProvider().get(who, 'mars')?.displayName ?? who } }))),
    gallery: async (g) => (o.empty ? [] : Array.from({ length: o.gallery ?? 130 }, (_, i): MarsFilm => { const f = film(i, g, false, now); return { ...f, id: `past-${f.id}`, postedAt: now - (WINDOW_H + 9 + i * 31) * HOUR, keeps: (i * 37) % 101 }; }).concat(many(5, () => g))),
    around: async (limit, host) => (o.empty ? [] : many(14, (i) => MARS_GENRES[i % 8].id).filter((f) => f.author.userId !== host).map((f) => (host ? { ...f, id: `${host}-${f.id}` } : f)).slice(0, limit)),
    flying: async (g, limit) => (o.empty ? [] : many(5, () => g).slice(0, limit)),
    keep: async (id) => { if (!kept.includes(id)) kept.push(id); },
  };
}
