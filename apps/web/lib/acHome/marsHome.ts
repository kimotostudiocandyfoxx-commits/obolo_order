import type { HomePerson } from '@/lib/planetTemplate/people';
import { marsMufo } from '@/lib/player/trip';

/**
 * Client 2026-12-14 (火星のホームも UFO サイズのミニに): who stands on the Mars home is a ~2-head mini riding their own
 * little UFO (ムーフォー), like the other planets' minis — no longer the full-size rider on a glowing disc.
 * - the cast: their painted ムーフォー (the Mars trip's, design/style-ac/tripq/mufo — the chibi already in its saucer)
 * - a member: their Mars planet figure (planetFigurePrompt('mars'): their chibi on a saucer in their outfit's colours,
 *   painted with every look by look.figures — the same pipeline as the other planets' minis)
 * - a member whose figure is not painted yet: the empty ムーフォー of their colour (their seat waits for them)
 * null: no work to tell (the home's usual stand-in then)
 */
export function marsHomeFigure(p: Pick<HomePerson, 'figure' | 'works'>): string | null {
  const w = p.works[0] ?? null;
  const mufo = w ? marsMufo(w) : null;
  if (mufo && /\/cast-[a-z]+\.webp$/.test(mufo)) return mufo;
  return p.figure ?? mufo;
}
