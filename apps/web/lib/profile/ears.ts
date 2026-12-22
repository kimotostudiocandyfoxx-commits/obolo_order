/**
 * The ear sets (owner 2026-12-22): exactly 8 animals. Ids are the profile field `earsId`. Drawn as inline SVG (components/profile/Glasses.tsx EarsShape);
 * sheep carries its curly horns with the ears. (These are not the avatar animals: that list is separate.)
 */
export const EARS = [
  { id: 'dog', ja: 'いぬ' }, { id: 'cat', ja: 'ねこ' }, { id: 'bear', ja: 'くま' }, { id: 'rabbit', ja: 'うさぎ' },
  { id: 'squirrel', ja: 'りす' }, { id: 'sheep', ja: 'ひつじ' }, { id: 'wolf', ja: 'おおかみ' }, { id: 'fox', ja: 'きつね' },
] as const;
export type EarId = (typeof EARS)[number]['id'];
export const EAR_IDS: readonly EarId[] = EARS.map((e) => e.id);
export const isEarId = (s: unknown): s is EarId => typeof s === 'string' && (EAR_IDS as readonly string[]).includes(s);
