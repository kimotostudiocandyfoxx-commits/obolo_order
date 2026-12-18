/**
 * Titles that match the lab's mock pictures (the cast's art, record jacket and book cover). Mock data everywhere (My Tree interior, oshi
 * gallery, meadow tap card, Showtime) names a picture through `titleForImage` so a title never describes a different picture.
 * Production: the real post titles.
 */
const T: Record<string, [string, string, string]> = {
  croco: ['氷のお城', 'ワニの女王', 'ワニのお茶会'],
  ebi: ['うみのエビ', 'ゆけむりエビ', 'ぷかぷかエビ'],
  freezy: ['オーロラの海', 'こおりの王さま', 'ゆきの紳士'],
  hatg: ['ひかりのステージ', 'ゴリラのライブ', 'うたうゴリラ'],
  kaiser: ['木星とかぶ畑', 'かぶのいかずち', 'かぶの王さま'],
  longg: ['なぎさのマイク', 'おどるDJ', '山のぼり'],
  monban: ['ふしぎな門', 'やみの門番', '金の扉'],
  onimonk: ['しんかいの街', 'ラジカセおに', 'まどべのおに'],
  sapon: ['ひかりの魚', 'サーモンダンス', 'すなはまの午後'],
  shari: ['ゆうやけの棚田', 'しゃりのひかり', 'おすしの台所'],
  bossg: ['森のゴリラ', 'ボスのバナナ', '森のおさんぽ'],
  kimorin: ['きつねの絵かき', 'きつねの舞', 'きつねの工房'],
};
const KIND: Record<string, number> = { art: 0, 'jacket-2': 1, 'book-1': 2 };
/** the title of a lab picture (/planets/cast/<who>/<kind>.webp); `fallback` (or '') when it is not one of them */
export function titleForImage(src: string, fallback = ''): string {
  const m = /\/planets\/cast\/([^/]+)\/([^/.]+)\.webp$/.exec(src);
  const row = m ? T[m[1]] : undefined;
  const k = m ? KIND[m[2]] : undefined;
  return row && k != null ? row[k] : fallback;
}
