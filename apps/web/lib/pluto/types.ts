import type { WorkReader } from '@/lib/planet/plaza/rules';
import type { PlutoGenreId } from './config';

/** a book work as the scene sees it (the core's work of kind `book`, later; the lab uses the fake feed) */
export type PlutoBook = {
  id: string; title: string; genre: PlutoGenreId;
  author: { userId: string; displayName: string };
  /** text works have `text`; picture books / manga have image pages (`imagePages` > 0) */
  text: string | null; imagePages: number; pages: number;
  postedAt: number;
};
/** where the books come from. The lab uses `fakeSource`; the real one reads the core (GET /v1/me/works, the oshi place feed) behind the closed flag */
export interface PlutoSource {
  /** my own posted books, newest first, at most the 88 cap */
  ownPast(): Promise<PlutoBook[]>;
  /** the books on an oshi place's shelf: that genre among friends / oshi with a work flying (< 88 h), newest first */
  shelf(genre: PlutoGenreId, limit: number): Promise<PlutoBook[]>;
  /** friends' and oshi's books posted within 88 h (flying), newest first: they float round My Library */
  around(limit: number): Promise<PlutoBook[]>;
  /** everything of a genre that an oshi library may hold (old and young; the 88 are chosen with oshi88, the young ones float outside): the reading room's source */
  room?(genre: PlutoGenreId, limit: number): Promise<PlutoBook[]>;
  keep(id: string): Promise<void>;
}
/** the book as the shared plaza layer reads it */
export const readBook: WorkReader<PlutoBook> = (b) => ({ id: b.id, title: b.title, cover: '', postedAt: b.postedAt, authorId: b.author.userId, authorName: b.author.displayName });
