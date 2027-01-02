// A deterministic FAKE orb feed for the lab (no core, no audio files): fake authors across the 8 animals and 8 genres, fake short tone clips, and a fake store that follows the core's contract (picked / finished / skipped
// = mark only, collect = the explicit tap, oshi PUT replaces the set in the fixed genre order). Seeded: the same page number always gives the same rows.
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { SATURN_GENRES_LOCAL, type GenreId } from './config';
import type { CourseAwake, ExploreArgs, HeardResult, Orb, OrbPage, OrbRow, SaturnSource, SeenAction } from './types';

const NAMES = ['みどり', 'そら', 'ほのか', 'ことり', 'はる', 'ゆず', 'まめ', 'いろは', 'なぎ', 'りん', 'もも', 'あお'];
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hx = (x: number) => (Math.imul(x | 0, 2654435761) >>> 0).toString(16).padStart(8, '0');
const uuid = (n: number, k: number) => `${hx(n * 7 + k)}-${hx(n + 11).slice(0, 4)}-4${hx(k + 3).slice(0, 3)}-8${hx(n + k).slice(0, 3)}-${(hx(n * 131 + k) + hx(k + 9)).slice(0, 12)}`;
const LINES: Record<string, string[]> = { food: ['きょうのおひるは あたたかいスープ', 'あたらしい パンやさんを みつけたよ'], pet: ['うちの子が あくびしました', 'おさんぽで とりを みたよ'], vent: ['ちょっとだけ つかれた ひ', 'ねむれない よるの ひとりごと'], retire: ['あさの さんぽが たのしみ', 'はたけの トマトが あかくなったよ'], fan: ['ライブの ひかりが きれいだった', 'あたらしい グッズ かったよ'], game: ['ようやく ボスを たおした', 'ふたりで あそんだ きおく'], murmur: ['そらが きれいな ゆうがた', 'なんとなく うたいたくなった'], voiceplay: ['ちいさな ものがたりを よみます', 'ききなれた ことばを まねしてみた'] };
export const FAKE_NOW = Date.UTC(2026, 11, 29, 3, 0, 0);

/** a short fake clip: a little melody of sine blips, 16-bit mono WAV as a data URL (the seconds are real: the card's bar and the end event follow it) */
export function toneWavUrl(seed: number, seconds: number, rate = 8000): string {
  const n = Math.floor(seconds * rate), buf = new Uint8Array(44 + n * 2), dv = new DataView(buf.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
  const base = 330 + (seed % 7) * 40; const note = Math.max(1, Math.floor(rate * 0.28));
  for (let i = 0; i < n; i++) { const k = Math.floor(i / note), f = base * [1, 1.25, 1.5, 1.25, 2, 1.5][(k + seed) % 6], e = Math.sin((Math.PI * (i % note)) / note); dv.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * f * i) / rate) * e * 5200), true); }
  let bin = ''; for (let i = 0; i < buf.length; i += 0x2000) bin += String.fromCharCode(...buf.subarray(i, i + 0x2000));
  return 'data:audio/wav;base64,' + btoa(bin);
}

export function fakeOrb(n: number, k: number, oshi: readonly GenreId[] = []): Orb {
  const r = rng(n * 977 + k * 31 + 5); const a = (n * 3 + k) % PROFILE_ANIMAL_IDS.length;
  const animal = PROFILE_ANIMAL_IDS[(a + Math.floor(r() * 3)) % PROFILE_ANIMAL_IDS.length], colour = MEMBER_COLOR_IDS[Math.floor(r() * 8)];
  const genre = (oshi.length && r() < 0.45 ? oshi[Math.floor(r() * oshi.length)] : SATURN_GENRES_LOCAL[Math.floor(r() * 8)].id) as GenreId;
  const dur = [2.6, 4.2, 6.4][Math.floor(r() * 3)]; // short on purpose in the lab
  const source = (['friend', 'oshi', 'recent'] as const)[(k + n) % 3];
  return { workId: uuid(n, k), source, author: { userId: uuid(n + 100, k), displayName: NAMES[Math.floor(r() * NAMES.length)], avatarSpec: avatarSpecOf({ animal, colour, look: 'normal' }) }, genre, text: LINES[genre][Math.floor(r() * LINES[genre].length)], durationSec: dur, postedAt: FAKE_NOW - Math.floor(r() * 80 * 3600e3), flyUntil: FAKE_NOW + 8 * 3600e3, sizeClass: dur < 3 ? 1 : dur < 5 ? 2 : 3, mediaUrl: 'fake:' + Math.floor(dur * 10) + ':' + ((n + k) % 7) };
}
export const fakeAudioUrl = (o: Orb) => { const [, d, s] = o.mediaUrl.split(':'); return toneWavUrl(+s, +d / 10); };

/** the lab's OWN past voices for the house interior: newest first, about one every 1.4 days, all 8 genres, each with its text; `fake:<dur*10>:<seed>` urls play as short tones in the lab */
export function fakeOwnVoices(n = 24): import('./interiorLayout').OwnVoice[] {
  const out: import('./interiorLayout').OwnVoice[] = [];
  for (let i = 0; i < n; i++) { const r = rng(i * 131 + 17); const genre = SATURN_GENRES_LOCAL[(i * 3 + Math.floor(r() * 3)) % 8].id as GenreId; const lines = LINES[genre] ?? LINES.food; const dur = [2.2, 3.6, 5.2][Math.floor(r() * 3)];
    out.push({ id: uuid(900 + i, i), genre, text: lines[Math.floor(r() * lines.length)], durationSec: dur, postedAt: FAKE_NOW - Math.floor(i * 1.4 * 24 * 3600e3 + r() * 3600e3), mediaUrl: 'fake:' + Math.round(dur * 10) + ':' + (i % 7) }); }
  return out;
}
export const fakeOwnAudioUrl = (v: { mediaUrl: string }) => { const [, d, s] = v.mediaUrl.split(':'); return toneWavUrl(+s, +d / 10); };

/** the 7 public genre courses of the explore sky (no ぐち); two of them sleep in the fake (retire, murmur) to test the state */
export const FAKE_SLEEPING: readonly GenreId[] = ['retire', 'murmur'];
export const FAKE_FRIEND = 'fake-friend-1';
/** the fake halls' growth stages (sleeping genres = 0, the foundation only; the friend's own hall is FAKE_HOST_STAGE) */
export const FAKE_STAGE: Record<string, number> = { food: 7, pet: 5, retire: 0, fan: 8, game: 3, murmur: 0, voiceplay: 4 }; export const FAKE_HOST_STAGE = 5;
const gHash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
/** deterministic by (genre | host, course, page): the same page number always gives the same rows. A genre course serves orbs of that genre only; a friend's course all genres (the friend's own voices). */
export function fakeExploreRows(a: ExploreArgs, pages = 6): OrbPage {
  const n = a.cursor ? Number(a.cursor.replace('x', '')) : 0; if (n >= pages) return { rows: [], cursor: null };
  const seed = gHash((a.genre ?? 'host:' + (a.host ?? '')) + '|' + a.course) % 100000; const out: OrbRow[] = [];
  for (let i = 0; i < Math.min(a.rows, 3); i++) out.push({ rowId: `fx-${seed}-${n}-${i}`, orbs: [0, 1, 2].map((k) => { const o = fakeOrb(seed + n * 10 + i, k); return a.genre ? { ...o, genre: a.genre, source: 'genre' as const, text: LINES[a.genre][(n + i + k) % LINES[a.genre].length] } : { ...o, source: 'host' as const }; }) });
  return { rows: out, cursor: n + 1 >= pages ? null : 'x' + (n + 1) };
}
export type FakeLog = { seen: { id: string; action: SeenAction }[]; collected: string[] };
/** the lab's source: `pages` pages of 3 rows, then the calm end (cursor null). `bagFull` simulates a full bag on collect. */
export function fakeSource(opts: { pages?: number; oshi?: GenreId[]; delayMs?: number; bagFull?: boolean; /** how many own voices the house interior shows (0 = the empty state) */ own?: number; /** how many works each 推しの〜 holds inside */ inside?: number } = {}): SaturnSource & { log: FakeLog } {
  const pages = opts.pages ?? 5; let oshi: GenreId[] = [...(opts.oshi ?? [])]; const log: FakeLog = { seen: [], collected: [] };
  const wait = () => (opts.delayMs ? new Promise<void>((r) => setTimeout(r, opts.delayMs)) : Promise.resolve());
  return {
    mode: 'fake', log,
    async nextRows(cursor, rows): Promise<OrbPage> {
      await wait(); const n = cursor ? Number(cursor.replace('p', '')) : 0; if (n >= pages) return { rows: [], cursor: null };
      const out: OrbRow[] = []; for (let i = 0; i < Math.min(rows, 3); i++) out.push({ rowId: `fr-${n}-${i}`, orbs: [0, 1, 2].map((k) => fakeOrb(n * 10 + i, k, oshi)) });
      return { rows: out, cursor: n + 1 >= pages ? null : 'p' + (n + 1) };
    },
    async exploreRows(a: ExploreArgs): Promise<OrbPage> { await wait(); if (a.genre && FAKE_SLEEPING.includes(a.genre) && !a.course.startsWith('place-')) return { rows: [], cursor: null }; return fakeExploreRows(a, opts.pages ?? 6); },
    async exploreCourses(): Promise<CourseAwake[]> { await wait(); return SATURN_GENRES_LOCAL.filter((g) => g.id !== 'vent').map((g) => ({ genre: g.id as GenreId, awake: !FAKE_SLEEPING.includes(g.id as GenreId), stage: FAKE_STAGE[g.id] ?? 0 })); },
    async seen(id, action) { log.seen.push({ id, action }); },
    async collect(id): Promise<HeardResult> { if (opts.bagFull) return { collected: false, already: false, reason: 'BAG_FULL' }; const already = log.collected.includes(id); if (!already) log.collected.push(id); return { collected: !already, already }; },
    async ownVoices() { await wait(); return fakeOwnVoices(opts.own ?? 24); },
    async oshiWorks(genre) { await wait(); const seed = gHash('inside|' + genre) % 90000; return Array.from({ length: opts.inside ?? 40 }, (_, i) => { const o = fakeOrb(seed + i, i % 3); return { ...o, workId: uuid(seed + i, 7), genre, source: 'oshi' as const, text: LINES[genre][i % LINES[genre].length], postedAt: FAKE_NOW - (90 + i * 13) * 3600e3, keeps: (i * 37) % 50 }; }); },
    async getOshi() { return [...oshi]; },
    async putOshi(ids) { const set = new Set(ids); oshi = SATURN_GENRES_LOCAL.map((g) => g.id).filter((g) => set.has(g)) as GenreId[]; return [...oshi]; },
  };
}
