import { createContext, useContext } from 'react';
import { ANIMALS } from '@/lib/profile/animals';
import { GLASSES } from '@/lib/profile/glasses';
import { MASKS } from '@/lib/profile/masks';

/**
 * The menus the screens render. DATA-DRIVEN: the screens show whatever is in these lists, so a longer list (from the server options, or more art) needs no UI change.
 * Ids the art does not know are skipped by the caller (`pickLists`). Default = everything drawn today: 8 glasses, 12 animals (also the ear sets), 8 full-face masks.
 */
export type Lists = { glasses: typeof GLASSES[number][]; animals: typeof ANIMALS[number][]; ears: typeof ANIMALS[number][]; masks: typeof MASKS[number][] };
export const DEFAULT_LISTS: Lists = { glasses: [...GLASSES], animals: [...ANIMALS], ears: [...ANIMALS], masks: [...MASKS] };
export type ListIds = { glasses?: readonly string[]; animals?: readonly string[]; ears?: readonly string[]; masks?: readonly string[] };
export function pickLists(ids?: ListIds): Lists {
  if (!ids) return DEFAULT_LISTS;
  const f = <T extends { id: string }>(all: T[], want?: readonly string[]) => { if (!want) return all; const r = want.map((w) => all.find((a) => a.id === w)).filter(Boolean) as T[]; return r.length ? r : all; };
  return { glasses: f(DEFAULT_LISTS.glasses, ids.glasses), animals: f(DEFAULT_LISTS.animals, ids.animals), ears: f(DEFAULT_LISTS.ears, ids.ears), masks: f(DEFAULT_LISTS.masks, ids.masks) };
}
export const ListsCtx = createContext<Lists>(DEFAULT_LISTS);
export const useLists = () => useContext(ListsCtx);
