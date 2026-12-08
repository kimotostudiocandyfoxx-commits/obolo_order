import type { ChatMood } from './chatFx';
import { pickVariant, type Variant } from './variety';

/**
 * client 2026-12-09: the comic cut-in (ギャグ) gets a repertoire instead of one panel — each a manga device:
 *  - panel  : a tilted panel with colour rays, the face boinging in, the word stamped (the first one, kept)
 *  - focus  : 集中線 — black focus lines closing on the face, the word slammed along the bottom
 *  - gaan   : ガーン — dark-blue vertical gloom stripes, the face sinking, the word dripping down
 *  - pop    : pastel halftone with a starburst behind the word, the face bouncing (laughter)
 *  - split  : a diagonal two-colour split, the face peeking in from the side, the word on the slant
 *  - zoomin : a hard zoom into the eyes' strip (a cinematic gag stare), the word in a thin caption bar
 * Picked by the mood (each mood has its own short list) with no recent repeat. Pure: comicCut.test.ts.
 */
export const COMIC_CUTS = ['panel', 'focus', 'gaan', 'pop', 'split', 'zoomin'] as const;
export type ComicCutKind = (typeof COMIC_CUTS)[number];

const BY_MOOD: Partial<Record<ChatMood, ComicCutKind[]>> = {
  shock: ['gaan', 'zoomin', 'focus'],
  fail: ['gaan', 'pop', 'split'],
  angry: ['focus', 'zoomin', 'split'],
  awkward: ['pop', 'split', 'panel'],
  laugh: ['pop', 'panel', 'split', 'focus'],
  surprise: ['focus', 'zoomin', 'panel'],
};
const ALL: ComicCutKind[] = ['panel', 'pop', 'split', 'focus'];

/** the comic cut for a mood (no repeat of the last two) */
export function comicCutOf(mood: ChatMood, rand: () => number = Math.random): ComicCutKind {
  const list = BY_MOOD[mood] ?? ALL;
  const vs: Variant<ComicCutKind>[] = list.map((k) => ({ id: k, value: k }));
  return pickVariant(`comiccut:${mood}`, vs, 2, rand) ?? list[0];
}
