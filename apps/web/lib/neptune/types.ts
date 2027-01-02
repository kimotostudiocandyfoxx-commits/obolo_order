import type { NeptuneGenreId } from './config';

/** a game work as the scene sees it (the core's work of kind `game`, later; the lab uses the fake feed) */
export type NeptuneGame = { /** a MEMBER-MADE game made from the game maker's template of this id (played as the maker's own game page in the console); absent = one of the built-in sample games (lib/neptune/games) */ template?: 'catch' | 'dodge' | 'runner' | 'shooter' | 'match' | 'quiz' | 'rhythm' | 'maze'; id: string; title: string; genre: NeptuneGenreId; author: { userId: string; displayName: string }; /** hidden tags that give a game its small icon (not places): retro, horror, together, pixel */ tags: readonly string[]; /** one of MY OWN games that is still flying (< 88 h): it floats round My Bubble with a small ribbon, like the friends' */ mine: boolean; postedAt: number };
/** where the games come from. The lab uses `fakeSource`; the real one reads the core behind the closed flag */
export interface NeptuneSource {
  /** my own posted games, newest first, at most the 88 cap */
  ownPast(): Promise<NeptuneGame[]>;
  /** the games at an oshi bubble: that genre among friends / oshi with a game flying (< 88 h), newest first */
  shelf(genre: NeptuneGenreId, limit: number): Promise<NeptuneGame[]>;
  /** the games of an oshi building kept INSIDE it (older than 88 h, that genre, oshi and friends, never strangers), newest first */
  oshiPast(genre: NeptuneGenreId, limit: number): Promise<NeptuneGame[]>;
  /** games posted within 88 h (flying), newest first, MINE (mine: true) and friends' / oshi's mixed: they float round My Bubble (no strangers) */
  around(limit: number): Promise<NeptuneGame[]>;
  keep(id: string): Promise<void>;
  /** 推す: the one heart for an oshi building (by its genre), optional in the lab */
  push?(genre: NeptuneGenreId): Promise<void>;
}
