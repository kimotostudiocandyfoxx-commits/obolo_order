/**
 * The ear sets (owner 2026-12-22): 8 animals (dog cat bear rabbit sheep wolf deer tiger; squirrel and fox were dropped from the adult menu) (squirrel was dropped from the adult list; the id stays valid in core-types for compatibility). Ids are the profile field `earsId`. Drawn as inline SVG (components/profile/Glasses.tsx EarsShape);
 * sheep carries its curly horns with the ears. (These are not the avatar animals: that list is separate.)
 */
export const EARS = [
  { id: 'dog', ja: 'いぬ' }, { id: 'cat', ja: 'ねこ' }, { id: 'bear', ja: 'くま' }, { id: 'rabbit', ja: 'うさぎ' },
  { id: 'sheep', ja: 'ひつじ' }, { id: 'wolf', ja: 'おおかみ' }, { id: 'deer', ja: 'こじか' }, { id: 'tiger', ja: 'とら' },
] as const;
/** the big animal shown on the animal step: a file per id (placeholders = the painted cut-outs; the plush / our-world art swaps in by replacing the file, nothing else) */
export const earArt = (id: string) => `/lab/profile/animals/${id}.webp`;
export type EarId = (typeof EARS)[number]['id'];
export const EAR_IDS: readonly EarId[] = EARS.map((e) => e.id);
/** ids dropped from the adult menu (squirrel, fox, panda: replaced by the fawn deer 2026-12-24) that stay VALID for compatibility (core-types keeps them) */
export const LEGACY_EAR_IDS = ['squirrel', 'fox', 'panda'] as const;
export const isEarId = (s: unknown): s is EarId => typeof s === 'string' && ((EAR_IDS as readonly string[]).includes(s) || (LEGACY_EAR_IDS as readonly string[]).includes(s));
