import type { NeptuneGenreId } from '../config';
import { BubbleJump } from './action';
import { PearlMatch } from './puzzle';
import { TurtleRace } from './race';
import { ShellBeat } from './rhythm';
import type { MiniGame } from './types';

/**
 * The real small games, one per genre. Until member-made games exist every cover in the lab plays the REAL game of its genre (a cover's title is only a label). A genre without a game yet maps to null and the console shows its placeholder.
 */
export const REAL_GAMES: Readonly<Record<NeptuneGenreId, (() => MiniGame) | null>> = {
  action: () => new BubbleJump(), puzzle: () => new PearlMatch(), race: () => new TurtleRace(), rhythm: () => new ShellBeat(), shooting: null, quiz: null, story: null, sim: null,
};
export const realGameOf = (genre: NeptuneGenreId): MiniGame | null => REAL_GAMES[genre]?.() ?? null;
export const realGameCount = (): number => Object.values(REAL_GAMES).filter(Boolean).length;
