/**
 * M-R405 (client 2026-12-03): day 8's first picture book as 「A＋B」 (P05m/c01.md M-PLUTO-S003).
 *  - A (food): {bati} asks for a food that was good or bad lately, then how it was and with whom; the book is made from
 *    both answers. Someone who does not know what to say may say 「わかんない」: a gentle food story is made anyway.
 *  - B (continue, only with earlier works): any work kept in Bluena is the seed of the next story (a link, not a copy).
 * Both give what StoryWrite takes: `story_seed` (the said words, ≤ 400 for the server) and `story_cards` (the spell cards).
 */
export type BookFrom = 'food' | 'continue';

/** an earlier work in Bluena, as the seed of a continued story */
export type SeedWork = { key: string; kind: string; title: string; text: string; image?: string | null };

const SEED_MAX = 400;
/** 「わかんない」 and the like: nothing to tell */
const UNSURE = /^(わかんない|わからない|わかんねー|わかりません|知らない|しらない|ない|なし|特にない|とくにない|うーん|えーと|んー)[。、！!？?…・〜ー\s]*$/;
export const unsure = (said: string | undefined | null): boolean => {
  const t = (said ?? '').trim();
  return !t || UNSURE.test(t);
};

/** words → spell cards: the phrases of what was said, then the tail (7 at most, 16 characters each) */
export function seedCards(said: string, tail: readonly string[]): string[] {
  const parts = said
    .split(/[、。,.！!？?\s　「」『』]+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 1)
    .map((x) => x.slice(0, 16));
  return [...new Set([...parts.slice(0, 5), ...tail])].slice(0, 7);
}

const GENTLE = 'ほかほかのおにぎりを、だれかと半分こして食べたら、心まであったかくなった';

/** A: the food and how it was → the book's seed (a gentle food story when neither was told) */
export function foodSeed(food: string | undefined, detail: string | undefined): { story_seed: string; story_cards: string } {
  const f = unsure(food) ? '' : (food ?? '').trim();
  const d = unsure(detail) ? '' : (detail ?? '').trim();
  const said = !f && !d ? `${GENTLE}。` : [f && `食べ物：${f}`, d && `そのとき：${d}`].filter(Boolean).join('。') + '。';
  const story_seed = `${said}この話から、やさしくて楽しい、短い絵本に。`.slice(0, SEED_MAX);
  const cards = seedCards(!f && !d ? GENTLE : `${f}、${d}`, ['食べ物のお話', '短い絵本']);
  return { story_seed, story_cards: cards.join('|') };
}

/** B: an earlier work → the next story's seed (its link kept as `story_from_work`) */
export function continueSeed(w: SeedWork, kindWord: string): { story_seed: string; story_cards: string; story_from_work: string } {
  const name = w.title.trim() || kindWord;
  const about = w.text.trim();
  const story_seed = `前の作品『${name}』の、続きのお話。${about ? `前の作品：${about}。` : ''}この続きを、やさしくて楽しい、短い絵本に。`.slice(0, SEED_MAX);
  const cards = seedCards(`${name}、${about}`, ['つづきのお話', '短い絵本']);
  return { story_seed, story_cards: cards.join('|'), story_from_work: w.key.slice(0, 80) };
}

/**
 * M-R407 (client 2026-12-04): the eight-day book is best made from what was made on Mars — the default source is the
 * Mars movie's story (D07-S004, lib/onboarding/movieStory.ts), then the Mercury song's lyrics, then the food talk (A).
 * The default is offered first when it is there; food and 〔前の作品の続きにする〕 stay.
 */
export type BookDefault = 'movie' | 'lyrics' | 'food';
export function bookDefault(o: { moviePlan?: string | null; lyrics?: string | null }): BookDefault {
  if (o.moviePlan?.trim()) return 'movie';
  if (o.lyrics?.trim()) return 'lyrics';
  return 'food';
}

/** the Mars movie's story (movieStory.ts planText) → the book's seed: its はじまり and おわり, made into a picture book */
export function movieSeed(planText: string): { story_seed: string; story_cards: string } {
  const story_seed = `火星で作ったムービーの物語。${planText.trim()}。この物語をふくらませて、やさしくて楽しい、短い絵本に。`.slice(0, SEED_MAX);
  const cards = seedCards(planText.replace(/はじまり：|おわり：|直したい所：/g, '、'), ['ムービーのお話', '短い絵本']);
  return { story_seed, story_cards: cards.join('|') };
}

/** the Mercury song's lyrics → the book's seed */
export function lyricsSeed(lyrics: string): { story_seed: string; story_cards: string } {
  const words = lyrics.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  const story_seed = `水星で作った曲の歌詞：${words}。この歌の世界を、やさしくて楽しい、短い絵本に。`.slice(0, SEED_MAX);
  const cards = seedCards(words, ['歌のお話', '短い絵本']);
  return { story_seed, story_cards: cards.join('|') };
}
