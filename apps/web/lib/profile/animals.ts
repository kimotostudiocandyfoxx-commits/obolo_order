/**
 * The ready-made faces for members who do not use a photo (elementary / junior-high: required; everyone else: optional).
 * 12 painted animals for now (public/lab/profile/animals/<id>.webp, cut from the 33 painted Bati-2 species bases in apps/api/assets/bati2-bases).
 * Masks come later: the ids of the faces are an open list.
 */
export const ANIMALS = [
  { id: 'cat', ja: 'ねこ' }, { id: 'dog', ja: 'いぬ' }, { id: 'fox', ja: 'きつね' }, { id: 'rabbit', ja: 'うさぎ' },
  { id: 'bear', ja: 'くま' }, { id: 'panda', ja: 'パンダ' }, { id: 'penguin', ja: 'ペンギン' }, { id: 'owl', ja: 'ふくろう' },
  { id: 'otter', ja: 'かわうそ' }, { id: 'koala', ja: 'コアラ' }, { id: 'red-panda', ja: 'レッサーパンダ' }, { id: 'hedgehog', ja: 'はりねずみ' },
] as const;
export type AnimalId = (typeof ANIMALS)[number]['id'];
export const ANIMAL_IDS: readonly AnimalId[] = ANIMALS.map((a) => a.id);
export const isAnimalId = (s: unknown): s is AnimalId => typeof s === 'string' && (ANIMAL_IDS as readonly string[]).includes(s);
export const animalUrl = (id: AnimalId) => `/lab/profile/animals/${id}.webp`;
export const animalJa = (id: AnimalId) => ANIMALS.find((a) => a.id === id)?.ja ?? '';
