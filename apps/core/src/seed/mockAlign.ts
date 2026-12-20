/**
 * The seeded plazas are shaped so that the web in core mode looks the same as the web's own lab mock for the same six people
 * (apps/web/lib/planet/plazas.ts, lib/interior/mock.ts plazaRoom, lib/showtime/jupiterProvider.ts): same number of works inside, same pictures,
 * same times, same rings, same for-sale marks, same flying works. This file mirrors those few rules (test data only; production data never
 * passes through here). If the web mock changes, the acceptance run (M1-PLAN section 8) shows it as a visible difference.
 */
export const CAST_KEYS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const KINDS = ['art', 'jacket-2', 'book-1'];
/** the title of each cast member's art picture (apps/web/lib/trip3d/artTitles.ts, kind art) */
const ART_TITLE: Record<string, string> = {
  croco: '氷のお城', ebi: 'うみのエビ', freezy: 'オーロラの海', hatg: 'ひかりのステージ', kaiser: '木星とかぶ畑', longg: 'なぎさのマイク',
  monban: 'ふしぎな門', onimonk: 'しんかいの街', sapon: 'ひかりの魚', shari: 'ゆうやけの棚田', bossg: '森のゴリラ', kimorin: 'きつねの絵かき',
};
const TITLE_BY_KIND: Record<string, Record<string, string>> = {
  croco: { 'jacket-2': 'ワニの女王', 'book-1': 'ワニのお茶会' }, ebi: { 'jacket-2': 'ゆけむりエビ', 'book-1': 'ぷかぷかエビ' },
  freezy: { 'jacket-2': 'こおりの王さま', 'book-1': 'ゆきの紳士' }, hatg: { 'jacket-2': 'ゴリラのライブ', 'book-1': 'うたうゴリラ' },
  kaiser: { 'jacket-2': 'かぶのいかずち', 'book-1': 'かぶの王さま' }, longg: { 'jacket-2': 'おどるDJ', 'book-1': '山のぼり' },
  monban: { 'jacket-2': 'やみの門番', 'book-1': '金の扉' }, onimonk: { 'jacket-2': 'ラジカセおに', 'book-1': 'まどべのおに' },
  sapon: { 'jacket-2': 'サーモンダンス', 'book-1': 'すなはまの午後' }, shari: { 'jacket-2': 'しゃりのひかり', 'book-1': 'おすしの台所' },
  bossg: { 'jacket-2': 'ボスのバナナ', 'book-1': '森のおさんぽ' }, kimorin: { 'jacket-2': 'きつねの舞', 'book-1': 'きつねの工房' },
};
const RING_NAMES = ['お気に入り', 'さいしん', 'らくがき', 'キャラ', 'ふうけい', 'たからもの', 'れんしゅう', 'きせつ'];

/** the web mock's FNV-1a string hash */
export function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** lib/work/sale mockPriceOf: which numbered picture is for sale (a flat 8) */
export const mockPriceOf = (n: number): number => (((Math.imul(n * 2 + 1, 2654435761) >>> 8) % 6) === 0 ? 8 : 0);

export type PlanetKey = 'jupiter' | 'mercury';
/** the song titles of the record jackets (apps/web/lib/planetTemplate/castSongsMore.json: cast -> [{ n, title }]); set by the seed when the file is at hand */
let songTitles: Record<string, { n: number; title: string }[]> = {};
export const setSongTitles = (t: typeof songTitles): void => void (songTitles = t);
const jacketTitle = (cast: string, file: string): string | null => songTitles[cast]?.find((x) => `jacket-${x.n}` === file)?.title ?? null;
export interface Pic { rel: string; title: string | null }
/** lib/interior/mock castArt (Jupiter: art / jacket-2 / book-1) and lib/planet/covers castCover (Mercury: jacket-2 / jacket-3) */
export function castPic(n: number, planet: PlanetKey): Pic {
  const k = ((n % 36) + 36) % 36;
  const cast = CAST_KEYS[k % CAST_KEYS.length];
  const idx = Math.floor(k / CAST_KEYS.length);
  if (planet === 'mercury') { const f = idx % 2 ? 'jacket-3' : 'jacket-2'; return { rel: `planets/cast/${cast}/${f}.webp`, title: jacketTitle(cast, f) }; }
  const kind = KINDS[idx];
  return { rel: `planets/cast/${cast}/${kind}.webp`, title: kind === 'art' ? ART_TITLE[cast] : TITLE_BY_KIND[cast][kind] };
}
/** the Showtime pictures (jupiterProvider artOf: the art picture of cast n%12, or its second/third kind) */
export function showPic(n: number, planet: PlanetKey): Pic {
  const cast = CAST_KEYS[((n % 12) + 12) % 12];
  const idx = Math.floor(n / 12);
  if (planet === 'mercury') { const f = idx % 2 ? 'jacket-3' : 'jacket-2'; return { rel: `planets/cast/${cast}/${f}.webp`, title: jacketTitle(cast, f) }; }
  return { rel: `planets/cast/${cast}/art.webp`, title: ART_TITLE[cast] };
}

/** works inside = the mock's worksCount per user (apps/web/lib/planet/plazas.ts USERS) */
export const INSIDE_COUNT: Record<string, number> = { mio: 42, sola: 9, haru: 88, mina: 3, yuki: 20, riku: 14 };
/** the order of the mock's lab dachi (jupiterProvider LAB_DACHI): their index decides which flying works they have */
export const LAB_ORDER = ['mio', 'sola', 'haru', 'mina', 'yuki', 'riku'];
const DACHI_H = [0.5, 7, 26, 61, 92, 140];
/** the friends' flying works (the posts of jupiterMockPools younger than 88 h): hours ago + the numbered picture */
export function flyingPlan(key: string): { hoursAgo: number; n: number }[] {
  const i = LAB_ORDER.indexOf(key);
  if (i < 0) return [];
  const seed = i + 1;
  const hs = DACHI_H.slice(i % 2, (i % 2) + 4 + (i % 3 === 0 ? 1 : 0));
  return hs.map((h, k) => ({ hoursAgo: h + i * 1.3, n: k === 0 ? seed : seed * 7 + k * 3 })).filter((x) => x.hoursAgo < 88);
}

/** the works inside a plaza room (lib/interior/mock plazaRoom): k-th work: hours ago, numbered picture, for sale on every 9th */
export function insidePlan(key: string, count: number): { hoursAgo: number; n: number; price: number; ring: number }[] {
  const h = hashStr(key);
  const rings = count <= 12 ? 1 : Math.min(4, Math.ceil(count / 22));
  return Array.from({ length: count }, (_, k) => {
    let ring = 0;
    for (let r = 0; r < rings; r++) if (k >= Math.floor((r * count) / rings) && k < Math.floor(((r + 1) * count) / rings)) ring = r;
    return { hoursAgo: 100 + k * 37 + (h % 30), n: (h % 36) + k * 7, price: k % 9 === 4 ? 8 : 0, ring };
  });
}
export const ringNameOf = (key: string, r: number): string => RING_NAMES[(hashStr(key) + r * 3) % RING_NAMES.length];
