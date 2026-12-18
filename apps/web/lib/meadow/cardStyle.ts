/**
 * The tap card's reveal styles (client 2026-12-18: several to compare, then decide one or a random mix). `?card=1..6` fixes a style,
 * `?card=random` picks one per tap (never the same twice in a row); default 1 (the gilded pop). Pure; tested in cardStyle.test.ts.
 *   1 gilded pop   2 ink splash   3 scroll unroll   4 comic burst   5 sparkle swirl   6 hanko stamp
 */
export const CARD_STYLES = [1, 2, 3, 4, 5, 6] as const;
export type CardStyle = (typeof CARD_STYLES)[number];
export const CARD_STYLE_NAME: Record<CardStyle, string> = { 1: '金のポン', 2: '墨しぶき', 3: '巻物ひらき', 4: 'マンガ爆発', 5: 'きらきらうず', 6: 'はんこ' };
export type CardMix = CardStyle | 'random';

export function cardMixOf(search: string): CardMix {
  const v = new URLSearchParams(search).get('card');
  if (v === 'random') return 'random';
  const n = Number(v);
  return (CARD_STYLES as readonly number[]).includes(n) ? (n as CardStyle) : 1;
}

/** the style of this tap: the fixed one, or random without repeating `last` */
export function pickCardStyle(mix: CardMix, last: CardStyle | null, rand: () => number = Math.random): CardStyle {
  if (mix !== 'random') return mix;
  const pool = CARD_STYLES.filter((s) => s !== last);
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

/** which existing sound plays at which ms (the beat of each style: a whoosh, the landing, a chime ...) */
export type Beat = [ms: number, id: 'tap' | 'confirm' | 'cancel' | 'swipe' | 'appear' | 'reward' | 'cutin' | 'transition' | 'toast'];
export const CARD_BEATS: Record<CardStyle, Beat[]> = {
  1: [[0, 'swipe'], [330, 'appear'], [560, 'confirm']],
  2: [[0, 'transition'], [260, 'tap'], [520, 'appear']],
  3: [[0, 'swipe'], [220, 'transition'], [560, 'toast']],
  4: [[40, 'confirm'], [300, 'toast']],
  5: [[0, 'appear'], [320, 'transition'], [760, 'confirm']],
  6: [[0, 'swipe'], [330, 'confirm'], [520, 'tap']],
};
/** when the title ribbon starts to unroll (s): after the card has landed */
export const TITLE_DELAY: Record<CardStyle, number> = { 1: 0.5, 2: 0.6, 3: 0.75, 4: 0.5, 5: 0.9, 6: 0.55 };
