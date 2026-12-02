import { JOURNEY_DONE } from './journey';
import type { SpellBookKind } from './spellTools';

/**
 * M-R387 (client 2026-12-02; the story team put it in the script P02–P05m): the magics have names, and {bati} learns one
 * on each planet. M-R388: they are the pages of {bati}'s スペルブック (one page per magic, in this order; a magic not
 * learned yet is a 「？」 page). The one definition of a magic's name, its mark and colour, and the day / planet it is
 * learned — used by the story (the learning scene), the スペルブック and the make buttons of its kind.
 *
 *   ペルソナ魔法 (your own look) and サーチ魔法 (looking things up) are known from the start (day 2, when {bati} gets the
 *   book) · ボイス魔法 day 3 土星 · アート魔法 day 4 木星 · ソング魔法 day 5 水星 · ムービー魔法 day 6 火星 · ラジオ魔法 day 7
 *   金星 · ブック魔法 day 8 冥王星 · ゲーム魔法 day 9 海王星 · クラフト魔法 day 10 天王星.
 */
export const MAGIC_IDS = ['persona', 'search', 'voice', 'art', 'song', 'movie', 'radio', 'book', 'game', 'craft'] as const;
export type MagicId = (typeof MAGIC_IDS)[number];

/** the mark of a magic (its page in the スペルブック and the make buttons of its kind; inline SVG in the web app) */
export type MagicMark = 'mask' | 'magnifier' | 'wave' | 'brush' | 'note' | 'clapper' | 'mic' | 'book' | 'controller' | 'hammer';

/** the Moon atelier's kinds (apps/web lib/atelier/unlock AtelierKind), named here so the shared code needs no web type */
export type MagicMakeKind = 'look' | 'bati' | 'lookup' | 'image' | 'voice' | 'art' | 'song' | 'video' | 'radio' | 'novel' | 'game' | 'goods';
export type MagicPlanet = 'saturn' | 'jupiter' | 'mercury' | 'mars' | 'venus' | 'pluto' | 'neptune' | 'uranus';

export interface Magic {
  id: MagicId;
  /** 『ボイス魔法』 */
  name: string;
  mark: MagicMark;
  /** its colour (the page, the mark, the make button) */
  color: string;
  /** the journey day it is learned (2: known from the start, the day {bati} gets the book) */
  day: number;
  /** the planet it is learned on (null: known from the start) */
  planet: MagicPlanet | null;
  /** what it makes, as OBOLON says it the day before it is learned (「、、、{name}は、ついに、〇〇を、作れるようになる。」) */
  makes: string | null;
  /** the atelier kinds made with it (the first is the one its make button opens) */
  kinds: readonly MagicMakeKind[];
  /** the spells kept for it in the スペルブック (by the spell book's kind; none: a magic without a spell yet) */
  spellKinds: readonly SpellBookKind[];
  /** a page in {bati}'s スペルブック (M-R389: ペルソナ魔法 is OBOLON's — named, but no page) */
  book: boolean;
}

export const MAGICS: readonly Magic[] = [
  { id: 'persona', name: 'ペルソナ魔法', mark: 'mask', color: '#c9a2ff', day: 2, planet: null, makes: null, kinds: ['look', 'bati'], spellKinds: ['look', 'bati'], book: false },
  { id: 'search', name: 'サーチ魔法', mark: 'magnifier', color: '#8fd3c8', day: 2, planet: null, makes: null, kinds: ['lookup', 'image'], spellKinds: ['lookup'], book: true },
  { id: 'voice', name: 'ボイス魔法', mark: 'wave', color: '#e9c27a', day: 3, planet: 'saturn', makes: 'コロリン', kinds: ['voice'], spellKinds: ['voice'], book: true },
  { id: 'art', name: 'アート魔法', mark: 'brush', color: '#e0915a', day: 4, planet: 'jupiter', makes: 'アート', kinds: ['art'], spellKinds: ['art'], book: true },
  { id: 'song', name: 'ソング魔法', mark: 'note', color: '#6cc9f0', day: 5, planet: 'mercury', makes: '曲', kinds: ['song'], spellKinds: ['song'], book: true },
  { id: 'movie', name: 'ムービー魔法', mark: 'clapper', color: '#ff6e4e', day: 6, planet: 'mars', makes: '映像', kinds: ['video'], spellKinds: ['video'], book: true },
  { id: 'radio', name: 'ラジオ魔法', mark: 'mic', color: '#f6d84c', day: 7, planet: 'venus', makes: 'ラジオ', kinds: ['radio'], spellKinds: [], book: true },
  { id: 'book', name: 'ブック魔法', mark: 'book', color: '#c9d3e0', day: 8, planet: 'pluto', makes: '物語', kinds: ['novel'], spellKinds: ['novel'], book: true },
  { id: 'game', name: 'ゲーム魔法', mark: 'controller', color: '#7f8fff', day: 9, planet: 'neptune', makes: 'ゲーム', kinds: ['game'], spellKinds: ['game'], book: true },
  { id: 'craft', name: 'クラフト魔法', mark: 'hammer', color: '#7fe3e8', day: 10, planet: 'uranus', makes: 'グッズ', kinds: ['goods'], spellKinds: [], book: true },
];

export const MAGIC: Readonly<Record<MagicId, Magic>> = Object.fromEntries(MAGICS.map((m) => [m.id, m])) as Record<MagicId, Magic>;

/** the magic an atelier kind is made with */
export function magicOfKind(kind: string): Magic | null {
  return MAGICS.find((m) => (m.kinds as readonly string[]).includes(kind)) ?? null;
}
/** the スペルブック page a kept spell is on */
export function magicOfSpell(kind: string): Magic | null {
  return MAGICS.find((m) => (m.spellKinds as readonly string[]).includes(kind)) ?? null;
}

/**
 * Has {bati} learned this magic? It follows the journey day (no table of its own): the days before, yes; the day it is
 * learned, once OBOLON has told the day's kind (`told`: the story value f_make_told, set right before the learning
 * scene — lib/onboarding/workshop.ts TOLD). After the journey (or no day: a member from before the journey) all are
 * learned. Before day 2 (no {bati}, no book yet): none.
 */
export function magicLearned(m: Magic | MagicId, day: number | null | undefined, told = true): boolean {
  const g = typeof m === 'string' ? MAGIC[m] : m;
  if (day == null || day >= JOURNEY_DONE) return true;
  return day > g.day || (day === g.day && told);
}
/** the magics learned (in the book's order) */
export function magicsLearned(day: number | null | undefined, told = true): Magic[] {
  return MAGICS.filter((m) => magicLearned(m, day, told));
}
/** the pages of {bati}'s スペルブック (M-R389: {bati}'s own magics, サーチ〜クラフト; ペルソナ魔法 is OBOLON's) */
export const BOOK_MAGICS: readonly Magic[] = MAGICS.filter((m) => m.book);

/**
 * M-R389 (client 2026-12-02): the スペルブック first appears on day 4 (D05-S007, after the first art is in Bluena: it comes
 * out of {bati}'s palm, the pages of the サーチ魔法 and the ボイス魔法 already written, the アート魔法 printed in gold). The
 * spells cast before (day 2's lookups, day 3's kororin words) are kept quietly and are on their pages by then.
 * `shown`: on day 4 itself, the story has reached that scene (the story value SPELLBOOK_SHOWN).
 */
export const SPELLBOOK_DAY = 4;
export const spellBookGiven = (day: number | null | undefined, shown = true): boolean => day == null || day > SPELLBOOK_DAY || (day === SPELLBOOK_DAY && shown);

// --- the learning scene's words (the script P02–P05m) -----------------------------------------------------------------

/** OBOLON's line right after 「、、、{name}は、ついに、〇〇を、作れるようになる。」 (voiced per member: {bati} is in it) */
export const magicLearnedLine = (m: Magic | MagicId): string => `、、、{bati}が、『${(typeof m === 'string' ? MAGIC[m] : m).name}』を、覚えた。`;
/** the caption after it */
export const magicLearnedCaption = (m: Magic | MagicId): string => `{bati}が『${(typeof m === 'string' ? MAGIC[m] : m).name}』を覚えた`;
/** the direction of the learning scene (the script's 〔…〕) */
export const MAGIC_LEARN_DIRECTION = '{bati}の体が、ぽうっと光る。スペルブックに、新しい魔法がひとつ増える';
/** day 3 (D04-S004, the Moon water bowl): what the ボイス魔法 is */
export const VOICE_MAGIC_WHAT = '声を、、、歌う玉に、変える魔法だ。';
