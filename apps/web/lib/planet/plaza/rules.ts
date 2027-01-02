import { FRESH_H, GALLERY_MAX, HOUR, bestAndRotating, type OshiPost } from '@/lib/oshi/gallery';

/**
 * THE DATA RULES of every planet (JUPITER-REFERENCE.md section 3.0; recipe "What is the same as Jupiter"). Pure. Jupiter's own rules are used, not copied:
 *   younger than 88 h = floats outside; older = inside, at most 88; a 推しの〜 holds the 88 of `bestAndRotating` (lib/oshi/gallery.ts).
 * A planet keeps its own work type and says once how to read it (`WorkReader`).
 */
export type PlazaWork = {
  id: string; title: string;
  /** a picture of the work ('' = the planet draws it itself) */
  cover: string;
  /** when it was sent to the planet (ms) */
  postedAt: number;
  authorId: string; authorName: string;
  /** how many people kept it: only for choosing the 88, never shown */
  keeps?: number;
  /** 8 = for sale; null / missing = a normal work */
  price?: number | null;
};
export type WorkReader<W> = (w: W) => PlazaWork;

export const FRESH_MS = FRESH_H * HOUR;
export const PLACE_MAX = GALLERY_MAX;
/** still floating outside at `now` (87:59 yes, 88:00 no) */
export const isFresh = (postedAt: number, now: number): boolean => now - postedAt < FRESH_MS;

/** what floats outside: younger than 88 h, newest first */
export const outsideOf = <W>(works: readonly W[], read: WorkReader<W>, now: number): W[] => works.filter((w) => isFresh(read(w).postedAt, now)).sort((a, b) => read(b).postedAt - read(a).postedAt);

/** what a 推しの〜 holds: the 88 (44 most kept + 44 that passed 88 h last), best first. Never show a rank */
export function oshi88<W>(works: readonly W[], read: WorkReader<W>, now: number): W[] {
  const by = new Map<string, W>(), posts: OshiPost[] = [];
  for (const w of works) { const p = read(w); if (by.has(p.id)) continue; by.set(p.id, w); posts.push({ id: p.id, title: p.title, image: p.cover, authorName: p.authorName, createdAt: p.postedAt, keeps: p.keeps ?? 0, price: p.price ?? null }); }
  return bestAndRotating(posts, PLACE_MAX, now).map((p) => by.get(p.id)!);
}
