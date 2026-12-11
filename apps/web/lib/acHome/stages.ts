import type { HomePlanet } from '@obolo/shared';

/**
 * Client 2026-12-11 (AC art, design/style-ac/LAYOUT.md): every home is one painted stage looked up at, with the members
 * on it by one rule — 3 standing in depth (very large in front, medium, small), 2–3 flying, and one special member in the
 * planet's own portrait form (the Moon: a crystal stained-glass window; Jupiter: a constellation). Each member's open
 * palm holds the planet's magic.
 *
 * This table is the only place a planet's stage is named: the finals from the homes run (design/style-ac/homes) drop in
 * here. `live`: shown to everyone (else only in the tester's sample, lib/acHome/sample.ts).
 */
export type AcPlace = 'moon' | HomePlanet;

/** how the special member is shown: a stained-glass window, a constellation from their outline, or a glowing framed portrait (the default) */
export type AcPortraitForm = 'stained' | 'constellation' | 'portrait';

export type AcStage = {
  src: string;
  live: boolean;
  portrait: AcPortraitForm;
  /** the planet's magic over each open palm (a placeholder glyph and glow until the items are designed — step 4) */
  item: { glyph: AcGlyph; glow: string };
  /** where the special member's portrait sits on the stage (fractions of the stage box): a window, a patch of sky */
  portraitBox: { x: number; y: number; w: number; h: number };
};

export type AcGlyph = 'crystal' | 'leaf' | 'note' | 'star' | 'ring' | 'flame' | 'drop' | 'spark';

export const AC_STAGES: Partial<Record<AcPlace, AcStage>> = {
  // the crystal temple (client 2026-12-11: B) — design/style-ac/temple2/stage/crystal-b.jpg
  moon: { src: '/ac/stage/moon.webp', live: true, portrait: 'stained', item: { glyph: 'crystal', glow: '#b9c8ff' }, portraitBox: { x: 0.04, y: 0.27, w: 0.3, h: 0.3 } },
  // the pattern run's forest stage until the homes run's final (design/style-ac/patterns/stage/jupiter-forest-c.jpg)
  jupiter: { src: '/ac/stage/jupiter.webp', live: false, portrait: 'constellation', item: { glyph: 'leaf', glow: '#ffd889' }, portraitBox: { x: 0.03, y: 0.2, w: 0.42, h: 0.36 } },
};

/** the item for a planet without its own yet */
export const DEFAULT_ITEM: AcStage['item'] = { glyph: 'star', glow: '#ffe7a8' };

/**
 * NEXT_PUBLIC_AC_HOMES (read at build): `off` — no AC home anywhere (the homes of before); `all` — every planet with a
 * stage in the table, live or not; unset — the table's `live` ones.
 */
export type AcHomesEnv = string | undefined;
export const AC_HOMES_ENV: AcHomesEnv = process.env.NEXT_PUBLIC_AC_HOMES;

/** the stage this visit shows, or null (the home of before): `sample` — the tester's sample is on */
export function acStageFor(place: AcPlace, sample = false, env: AcHomesEnv = AC_HOMES_ENV): AcStage | null {
  const st = AC_STAGES[place];
  if (!st || env === 'off') return null;
  return st.live || sample || env === 'all' ? st : null;
}
