import type { MarsGenreId } from './config';

/** a film as the scene sees it (the core's work of kind `video`, later; the lab uses the fake feed) */
export type MarsFilm = { id: string; title: string; genre: MarsGenreId; author: { userId: string; displayName: string }; /** still picture */ poster: string; /** the video file */ src: string; seconds: number; postedAt: number };
/** where the films come from: the lab's `fakeSource` now, the core behind the closed flag later */
export interface MarsSource {
  /** inside My Theatre: my own films older than 88 h, newest first, at most the 88 cap */
  ownPast(): Promise<MarsFilm[]>;
  /** inside one oshi theatre: films of that genre by friends / oshi (never strangers), older than 88 h (the newer ones float outside), newest first */
  shelf(genre: MarsGenreId, limit: number): Promise<MarsFilm[]>;
  /** friends' and oshi's films posted within 88 h, newest first: they float round My Theatre */
  around(limit: number): Promise<MarsFilm[]>;
  /** that genre's films by friends / oshi within 88 h, newest first: they float over its theatre */
  flying(genre: MarsGenreId, limit: number): Promise<MarsFilm[]>;
  keep(id: string): Promise<void>;
}
