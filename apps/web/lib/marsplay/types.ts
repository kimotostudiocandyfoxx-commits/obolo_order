import type { WorkReader } from '@/lib/planet/plaza/rules';
import type { MarsGenreId } from './config';

/** a film as the scene sees it (the core's work of kind `video`, later; the lab uses the fake feed) */
export type MarsFilm = { id: string; title: string; genre: MarsGenreId; author: { userId: string; displayName: string }; /** still picture */ poster: string; /** the video file */ src: string; seconds: number; postedAt: number; /** how many people kept it: only for choosing the 88 of an oshi theatre, never shown */ keeps?: number };
/** how the shared rules of every planet read a film (lib/planet/plaza) */
export const readFilm: WorkReader<MarsFilm> = (f) => ({ id: f.id, title: f.title, cover: f.poster, postedAt: f.postedAt, authorId: f.author.userId, authorName: f.author.displayName, keeps: f.keeps });
/** where the films come from: the lab's `fakeSource` now, the core behind the closed flag later */
export interface MarsSource {
  /** all my own posted films, also the young ones: the shared MyPlace keeps the 88 h rule, the 88 cap and my own order */
  ownPast(/** someone else's, for a visitor in their My Theatre */ userId?: string): Promise<MarsFilm[]>;
  /** the films of that genre by friends / oshi, never strangers: the shared rule (`oshi88`) picks the 88 that hang inside */
  gallery(genre: MarsGenreId): Promise<MarsFilm[]>;
  /** friends' and oshi's films posted within 88 h, newest first: they float round My Theatre */
  around(limit: number, /** whose plaza (none = mine): their friends' films */ host?: string): Promise<MarsFilm[]>;
  /** that genre's films by friends / oshi within 88 h, newest first: they float over its theatre */
  flying(genre: MarsGenreId, limit: number): Promise<MarsFilm[]>;
  keep(id: string): Promise<void>;
}
