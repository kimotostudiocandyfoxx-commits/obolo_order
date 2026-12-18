/**
 * The tap card's reveal styles. The client rejected the first six (comic / stamp / scroll ...) as off-mood, so the picker now holds six NEW
 * brush + magic-circle styles; the old six stay reachable as `?card=old1..old6` (not in `random`). `?card=1..6` fixes a style, `?card=random` picks
 * one per tap (never the same twice in a row). Default (no param) = random over the polished three (1 alchemy, 3 lotus, 6 ensō); the other numbers stay
 * selectable. Pure; tested in cardStyle.test.ts.
 *   1 alchemy circle   2 constellation   3 lotus bloom   4 talisman orbit   5 sun-moon dial   6 ensō seal
 */
export const CARD_STYLES = [1, 2, 3, 4, 5, 6] as const;
export type CardStyle = (typeof CARD_STYLES)[number];
export const OLD_STYLES = ['old1', 'old2', 'old3', 'old4', 'old5', 'old6'] as const;
export type OldStyle = (typeof OLD_STYLES)[number];
export type AnyStyle = CardStyle | OldStyle;
export const CARD_STYLE_NAME: Record<CardStyle, string> = { 1: '錬成陣', 2: '星座の輪', 3: '蓮の花ひらき', 4: 'お札のまわり', 5: '日月のダイヤル', 6: '円相のはんこ' };
/** the default tap card: the winged round wooden frame zooms up (components/frame); the magic-circle reveals stay behind ?card=1..6 / ?card=old1..6 / ?card=random */
export type CardMix = AnyStyle | 'random' | 'frame';
/** the mix `random` draws from: the three polished styles */
export const RANDOM_POOL: readonly CardStyle[] = [1, 3, 6];

export function cardMixOf(search: string): CardMix {
  const v = new URLSearchParams(search).get('card');
  if (v === 'random') return 'random';
  if (v == null || v === 'frame') return 'frame';
  if ((OLD_STYLES as readonly string[]).includes(v ?? '')) return v as OldStyle;
  const n = Number(v);
  return (CARD_STYLES as readonly number[]).includes(n) ? (n as CardStyle) : 'frame';
}

/** the style of this tap: the fixed one, or random (the polished three only) without repeating `last` */
export function pickCardStyle(mix: CardMix, last: AnyStyle | 'frame' | null, rand: () => number = Math.random): AnyStyle | 'frame' {
  if (mix !== 'random') return mix;
  const pool = RANDOM_POOL.filter((s) => s !== last);
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

/** which existing sound plays at which ms (the beat of each style: brush, chime, whoosh, confirm ...) */
export type Beat = [ms: number, id: 'tap' | 'confirm' | 'cancel' | 'swipe' | 'appear' | 'reward' | 'cutin' | 'transition' | 'toast'];
export const CARD_BEATS: Record<AnyStyle | 'frame', Beat[]> = {
  frame: [[0, 'swipe'], [330, 'appear']],
  1: [[0, 'transition'], [260, 'appear'], [720, 'confirm']],
  2: [[0, 'appear'], [380, 'toast'], [820, 'transition']],
  3: [[0, 'swipe'], [300, 'appear'], [680, 'toast']],
  4: [[0, 'swipe'], [460, 'tap'], [680, 'confirm']],
  5: [[0, 'transition'], [420, 'appear'], [820, 'confirm']],
  6: [[0, 'transition'], [430, 'tap'], [720, 'appear']],
  old1: [[0, 'swipe'], [330, 'appear'], [560, 'confirm']],
  old2: [[0, 'transition'], [260, 'tap'], [520, 'appear']],
  old3: [[0, 'swipe'], [220, 'transition'], [560, 'toast']],
  old4: [[40, 'confirm'], [300, 'toast']],
  old5: [[0, 'appear'], [320, 'transition'], [760, 'confirm']],
  old6: [[0, 'swipe'], [330, 'confirm'], [520, 'tap']],
};
/** when the title ribbon starts to unroll (s): after the circle has completed */
export const TITLE_DELAY: Record<AnyStyle | 'frame', number> = { frame: 0.3, 1: 1.0, 2: 1.0, 3: 0.95, 4: 0.95, 5: 1.0, 6: 0.95, old1: 0.5, old2: 0.6, old3: 0.75, old4: 0.5, old5: 0.9, old6: 0.55 };
