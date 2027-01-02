import { VENUS_GENRES, type VenusGenreId } from './config';
import type { PastWork, RadioOrb, VenusSource } from './types';

/** the lab's fake radio feed: deterministic, no network, no audio. Titles are working words only (no real people). */
/** the demo people of every plaza (lib/planet/plazas.ts), so a tap on the maker goes to their real demo plaza */
const PEOPLE = [['mio', 'ミオ', '#f4a3b5'], ['sola', 'ソラ', '#9bd0e8'], ['haru', 'ハル', '#c7b4ec'], ['mina', 'ミナ', '#f5cc7a'], ['yuki', 'ユキ', '#9fd8b4'], ['riku', 'リク', '#f0a58f']] as const;
const TITLES: Record<VenusGenreId, string[]> = {
  late: ['ねむれない夜に', 'よふかしの話', '三時のひとりごと'],
  love: ['はじめての気持ち', 'ドキドキ相談室', 'すれちがいの日'],
  advice: ['きょうの小さなお悩み', 'ききます、こたえます', 'あしたへの一歩'],
  chat: ['なんでもない話', 'おやつの時間', '週末のはなし'],
  fan: ['きょうの推しを語る', 'ライブの帰り道', 'わたしの沼'],
  scary: ['ふるい家の話', '夜道の音', 'となりの部屋'],
  study: ['いっしょに勉強', '十分だけ集中', 'テスト前の夜'],
  sleep: ['おやすみの声', 'ゆっくり息をして', 'あしたもいい日'],
};
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export function fakeOrb(genre: VenusGenreId, i: number, now = 1_700_000_000_000): RadioOrb {
  const h = hash(`${genre}:${i}`); const g = VENUS_GENRES.findIndex((x) => x.id === genre), who = PEOPLE[(h >>> 3) % 6];
  return { workId: `fake-${genre}-${i}`, genre, title: TITLES[genre][i % 3], author: { userId: who[0], displayName: who[1], colour: who[2] }, durationSec: 12 + (h % 20), postedAt: now - (h % 80) * 3600_000, source: i % 2 ? 'oshi' : g % 2 ? 'friend' : 'genre' };
}
export function fakePast(n: number, now = 1_700_000_000_000): PastWork[] { return Array.from({ length: n }, (_, i) => { const g = VENUS_GENRES[(i * 3 + 1) % 8].id; const w = fakeOrb(g, 100 + i, now); return { workId: `own-${i}`, genre: g, title: w.title, durationSec: 300 + ((i * 97) % 1500), postedAt: now - (i + 1) * 31 * 3600_000 }; }); }
export function fakeSource(o: { empty?: boolean; past?: number; /** someone else's plaza: their own programmes float round their hall and stand inside it */ host?: { userId: string; displayName: string } } = {}): VenusSource & { kept: string[]; log: string[] } {
  const counters = new Map<string, number>(); const kept: string[] = []; const log: string[] = [];
  return {
    mode: 'fake', kept, log,
    async ownPast() { return o.empty ? [] : fakePast(Math.min(88, o.past ?? 24)).map((w, i) => (o.host ? { ...w, workId: `${o.host.userId}-past-${i}`, genre: VENUS_GENRES[(i * 5 + o.host.userId.length) % 8].id } : w)); },
    async next(genre, n) {
      if (o.empty) return [];
      const out: RadioOrb[] = []; const key = genre ?? 'mix';
      for (let j = 0; j < n; j++) { const c = counters.get(key) ?? 0; counters.set(key, c + 1); const w = fakeOrb(genre ?? VENUS_GENRES[c % 8].id, c, Date.now()); out.push(o.host && !genre ? { ...w, workId: `${o.host.userId}-${w.workId}`, source: 'friend', author: { ...w.author, ...o.host } } : w); }
      return out;
    },
    async seen(id, a) { log.push(`${a}:${id}`); },
    async keep(id) { kept.push(id); return { ok: true }; },
  };
}
