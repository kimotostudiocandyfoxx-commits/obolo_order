import { songGenreOf, spellWords, type GenreFamily, type SongLyrics, type SpellKind, type SpellTag, type SpellView } from '@obolo/shared';
import type { AtelierKind } from '@/lib/atelier/unlock';

/**
 * R11 (client): before anything that spends mana {bati} lays out the スペル (spell) it will cast — 「じゃあ、こういうスペルに
 * なるね」 and its talismans floating over the bowl, each in Japanese (the English behind them is never shown), then
 * 「このスペルで作る？　それとも、どこか変える？」. No buttons: the member says yes in words (「OK」「いいよ」「作って」) or
 * changes it in words (「ピアノも足して」「暗いのは外して」). The yes is tied to exactly that tag set, and the work is made from it.
 */
export type Genre = 'pop' | 'rock' | 'hiphop' | 'ballad' | 'edm';
export type Plan = {
  kind: AtelierKind;
  tags: SpellTag[];
  /** what the last change put on / took off (the card animates them) */
  added: SpellTag[];
  removed: SpellTag[];
  /** the song design's genre (from the genre tag) */
  genre?: Genre;
  /** the Japanese words the making is asked with (what it is about; else the whole spell) */
  words: string;
  /** R13: a song's second part — the lyrics with metatags (the yes covers them; the song is sung from them) */
  lyrics?: SongLyrics;
};

const GENRE: Record<string, Genre> = {
  pop: 'pop',
  rock: 'rock',
  ballad: 'ballad',
  'hip hop': 'hiphop',
  'dance, EDM': 'edm',
  // R13 fix: the genre talismans added with the client's 「EDM系にして」 (the song design's nearest)
  'EDM, electronic dance music': 'edm',
  'house music, four-on-the-floor': 'edm',
  techno: 'edm',
  'trance, euphoric synth': 'edm',
  'dubstep, heavy wobble bass': 'edm',
  'vocaloid-style j-pop, fast synth lines': 'edm',
  'k-pop': 'pop',
  '1980s city pop': 'pop',
  'anime song, j-pop': 'rock',
  'heavy metal': 'rock',
  'punk rock': 'rock',
  'r&b, soul': 'hiphop',
  'classical, orchestral': 'ballad',
};
const FAMILY: Record<GenreFamily, Genre> = { electronic: 'edm', band: 'rock', pop: 'pop', acoustic: 'ballad', jazz: 'ballad', urban: 'hiphop', orchestral: 'ballad', traditional: 'ballad', chill: 'ballad' };
/** the kinds whose making is a spell */
export const spellKindOf = (kind: AtelierKind): SpellKind | null => (kind === 'song' || kind === 'art' || kind === 'video' || kind === 'look' || kind === 'bati' || kind === 'novel' || kind === 'game' ? kind : null);

/** the plan for a spell as it is now */
export function planOf(kind: AtelierKind, v: SpellView): Plan {
  const about = v.tags.filter((t) => t.group === 'theme' || t.group === 'wear');
  const g = v.tags.find((t) => t.group === 'genre');
  // R14: the ~50 genres of songGenres.ts — the song design's nearest by family when not one of the named ones
  const genre = GENRE[g?.en ?? ''] ?? (g ? FAMILY[songGenreOf(g)?.family ?? 'pop'] : undefined);
  return { kind, tags: v.tags, added: v.added, removed: v.removed, genre, words: (about.length ? spellWords(about) : spellWords(v.tags)).slice(0, 60) };
}

/**
 * Client 2026-12-09: 「そのスペルで作るから作ってみて。」 was read as a change, so {bati} asked again — every time. The
 * member's answer to 「このスペルで作る？」 is read as one of four:
 *   yes     — yes-words, words that only point at this spell or this kind (その/このスペル, 画像, 曲…), the spell's own
 *             words, and filler (から, ね, じゃあ…), in any order: 「そのスペルで作るから作ってみて」「それで！」「ナシレマで作って」
 *   edit    — a change: 足して / 外して / 変えて / もっと / 〜にして / 〜じゃなくて / 明るく… or new content words
 *   cancel  — やめ / いらない / やっぱりいい / 作らない / キャンセル / ううん …
 *   unclear — none of these (「うーん」): {bati} asks once; the next answer that is not a change or a no casts.
 * Voice-heard words come without punctuation and with small slips, so nothing depends on punctuation, and a
 * leftover of one or two characters next to a yes still counts as a yes.
 */
export type SpellReply = 'yes' | 'edit' | 'cancel' | 'unclear';

const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[、。,.!?〜~\s♪・「」『』"'…()（）]/g, '');

const CANCEL = /^(やめ|止め|ストップ|すとっぷ|stop|キャンセル|きゃんせる|cancel|いらない|要らない|いらん|作らない|つくらない|やっぱ(り)?(いい|いらない|やめ|なし)|いいや|またこんど|また今度|ううん|いいえ|いや(?!し)|だめ|ダメ|no$|やだ)/;
const EDIT = /(変え|かえて|かえる|足し|たして|追加|入れ|いれて|外し|はずし|消し|けして|抜い|ぬいて|減らし|へらし|増やし|ふやし|もっと|もう少し|もうちょっと|にして|に変|を変|じゃなく|ではなく|じゃない|っぽく|みたいに|風に|ふうに|なしで|抜きで|ぬきで|変更|直し|なおし|明るく|暗く|速く|遅く|ゆっくりに|大きく|小さく|強く|弱く|かわいく|可愛く|かっこよく|カッコよく)/;
/** the words that carry the yes */
const CORE = /(作|つく|唱|となえ|お願|おねが|ok|おっけ|オッケ|オーケ|おけ|いい|良い|うん|はい|ええ|よし|go|ゴー|頼|たの|よろしく|やって|進め|すすめ|いこう|行こう|ばっちり|完璧|かんぺき|最高|さいこう|大丈夫|だいじょうぶ|了解|りょうかい|決定|けってい|それで|これで|このまま|そのまま|かけて|かけちゃ|はじめ|始め|スタート)/;
/** what a yes may be wrapped in (longest first when matched) */
const FILLER = [
  'このスペル', 'そのスペル', 'あのスペル', 'スペル', 'すぺる', 'じゅもん', '呪文', 'このまま', 'そのまま', 'この感じ', 'その感じ', 'このかんじ', 'そのかんじ',
  '作っちゃって', '作ってみて', 'つくってみて', '作ってほしい', 'つくってほしい', '作りたい', 'つくりたい', '作ろう', 'つくろう', '作って', 'つくって', '作る', 'つくる', '作り', 'つくり',
  '唱えて', 'となえて', '唱える', 'となえる', '魔法', 'まほう', 'かけて', 'かけちゃって', 'やってみて', 'やって', '進めて', 'すすめて', 'いこう', '行こう', 'はじめて', '始めて', 'スタート',
  'お願いします', 'おねがいします', 'お願い', 'おねがい', 'ください', '下さい', 'ちょうだい', '頼む', 'たのむ', 'よろしく',
  'オッケー', 'おっけー', 'オーケー', 'okay', 'ok', 'おけ', 'gogo', 'go', 'ゴー', 'いいよ', 'いいね', 'いいです', 'いい', '良い', 'うん', 'はい', 'ええ', 'よし', 'じゃあ', 'じゃ', 'では', 'それじゃ',
  'ばっちり', '完璧', 'かんぺき', '最高', 'さいこう', '大丈夫', 'だいじょうぶ', '了解', 'りょうかい', '決定', 'けってい', 'それで', 'これで', 'あれで', 'これ', 'それ', 'あれ',
  '画像', '絵', 'イラスト', '曲', '歌', 'うた', '動画', 'ムービー', '小説', '本', 'ゲーム', '声', 'コロリン', '作品', '見た目', 'ラジオ',
  'から', 'ので', 'です', 'ます', 'しよう', 'しちゃって', 'して', 'みて', 'ね', 'よ', 'な', 'さ', 'わ', 'ー', 'で', 'を', 'が', 'は', 'に', 'も', 'と', 'の',
].sort((a, b) => b.length - a.length);

/** the answer to 「このスペルで作る？」; `spellWords` are the spell's own words (said again, they are a yes) */
export function spellReply(text: string, spellWords: string[] = []): SpellReply {
  const t = norm(text);
  if (!t) return 'unclear';
  if ((CANCEL.test(t) && !/^(いいよ|いいね|いいです)/.test(t)) || /(作らなくて(いい|大丈夫)|つくらなくて(いい|大丈夫)|いらない|やめて|やめる|やめよう|キャンセル)/.test(t)) return 'cancel';
  if (EDIT.test(t)) return 'edit';
  const own = spellWords.map(norm).filter((w) => w.length >= 2).sort((a, b) => b.length - a.length);
  let rest = t;
  for (const w of own) rest = rest.split(w).join('');
  for (let guard = 0; guard < 40 && rest; guard++) {
    const w = FILLER.find((f) => rest.includes(f));
    if (!w) break;
    rest = rest.split(w).join('');
  }
  if (CORE.test(t)) return rest.length <= 2 ? 'yes' : 'edit';
  if (!rest) return 'unclear';
  return rest.length <= 6 ? 'unclear' : 'edit';
}

/** the member's yes in words (「OK」「いいよ」「作って」「うん、お願い！」「そのスペルで作るから作ってみて」) */
export function isYes(text: string): boolean {
  return spellReply(text) === 'yes';
}
