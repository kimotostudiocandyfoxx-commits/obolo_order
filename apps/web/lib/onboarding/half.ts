import type { HalfScene } from '@obolo/shared';
import { HALF_S003, HALF_S005, HALF_S007 } from './halfMagics';
import { HALF_S002, HALF_S004, HALF_S006 } from './halfSounds';
import { HALF_CLOCK_FIRST, HALF_S010 } from './halfEnd';
import type { Step } from './script';

/**
 * 半月編 (story P06/c01.md, M-R493〜M-R500; shared/halfMoon.ts): the scenes' steps, one entry per HALF scene.
 *
 * H0 (2026-12-11) imports the script (public/story/P06.json) and leaves this empty: a scene that is not here yet is
 * listed by story-sync as 「まだ作っていない」 and not counted. When a package (H1〜H6, the ownership map in the plan) adds
 * its scene here, story-sync checks that scene's lines word for word like the first trip's days (and counts them).
 * Each package adds only its own scenes (append only).
 */
export const HALF_STORIES: Partial<Record<HalfScene, Step[]>> = {
  // H3 / H4: the 中級 voice, song and radio (lib/onboarding/halfSounds.ts)
  'HALF-S002': HALF_S002,
  'HALF-S004': HALF_S004,
  'HALF-S006': HALF_S006,
  // H2: the 中級 art, movie and book (lib/onboarding/halfMagics.ts)
  'HALF-S003': HALF_S003,
  'HALF-S005': HALF_S005,
  'HALF-S007': HALF_S007,
  // H6: ハーフムーンになった, and the clock's first words
  'HALF-S010': HALF_S010,
  'HALF-CLOCK': HALF_CLOCK_FIRST,
};

/** the scenes built so far (story-sync checks these; the rest are pending) */
export const halfBuilt = (): HalfScene[] => Object.keys(HALF_STORIES) as HalfScene[];
