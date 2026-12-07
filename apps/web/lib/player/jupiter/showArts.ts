import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { castOfWork } from '@/lib/planetTemplate/castWorks';

/** what ショータイム carries: one artwork per entry with its maker and the maker's close-up for the cut-in */
export interface ShowArtIn {
  id: string;
  name: string;
  face: string | null;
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

/** the home's visitors' artworks, in the order they come around, each once (your own are not shown to you) */
export function showArtsOf(people: readonly HomePerson[]): ShowArtIn[] {
  const seen = new Set<string>();
  const out: ShowArtIn[] = [];
  for (const p of people) {
    if (p.rel === 'own') continue;
    for (const w of p.works) {
      if (seen.has(w.id)) continue;
      seen.add(w.id);
      out.push({ id: p.id, name: p.name, face: makerFace(p, w), work: w });
    }
  }
  return out;
}
