import type { FigureWings, HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { castOfWork } from '@/lib/planetTemplate/castWorks';
import { figureOfAuthor } from '@/lib/planetTemplate/people';

/** what ショータイム carries: one artwork per entry with its maker and the maker's close-up for the cut-in */
export interface ShowArtIn {
  id: string;
  name: string;
  face: string | null;
  /** the maker's own Jupiter butterfly figure (client 2026-12-07: the butterflies are the makers themselves); null: the generic butterfly */
  figure: string | null;
  /** the figure's wing cut, measured when it was painted (only when `figure` is that same picture) */
  wings: FigureWings | null;
  work: HomeWork;
}

/**
 * The maker's close-up for the cut-in: a resident's chibi; a member's chibi as the feed carries it (author.chibi), else
 * their face picture. Never someone else's.
 */
export function makerFace(person: Pick<HomePerson, 'chibi' | 'face'> | null, work: HomeWork): string | null {
  const cast = castOfWork(work)?.cast;
  if (cast) return `/planets/sample/chibi-${cast.key}.webp`;
  const a = work.author as HomeWork['author'] & { chibi?: string | null };
  return person?.chibi ?? a?.chibi ?? person?.face ?? a?.pic ?? null;
}

/** the maker's Jupiter butterfly figure: a resident's painted one; a member's as the feed carries it (author.figure) */
/** the measured wing cut of the maker's figure — only when the figure shown is the person's own painted one */
export function makerWings(person: Pick<HomePerson, 'figure' | 'wings'> | null, work: HomeWork, figure: string | null): FigureWings | null {
  if (castOfWork(work)?.cast || !figure) return null;
  if (person?.figure === figure) return person.wings ?? null;
  const a = work.author as (HomeWork['author'] & { wings?: FigureWings | null }) | undefined;
  return a?.wings ?? null;
}

export function makerFigure(person: Pick<HomePerson, 'figure'> | null, work: HomeWork): string | null {
  const cast = castOfWork(work)?.cast;
  if (cast) return `/planets/sample/fig-jupiter-${cast.key}.webp`;
  return person?.figure ?? (work.author ? figureOfAuthor(work.author, 'jupiter') : null);
}

/** the home's visitors' artworks, in the order they come around, each once (your own are not shown to you) */
export function showArtsOf(people: readonly HomePerson[]): ShowArtIn[] {
  const seen = new Set<string>();
  const out: ShowArtIn[] = [];
  for (const p of people) {
    if (p.rel === 'own') continue;
    for (const w of p.works) {
      if (seen.has(w.id)) continue;
      seen.add(w.id);
      const figure = makerFigure(p, w);
      out.push({ id: p.id, name: p.name, face: makerFace(p, w), figure, wings: makerWings(p, w, figure), work: w });
    }
  }
  return out;
}
