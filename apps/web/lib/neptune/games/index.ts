import type { NeptuneGenreId } from '../config';
import { BubbleJump } from './action';
import { CosyTank } from './cosy';
import { PearlMatch } from './puzzle';
import { SeaQuiz } from './quiz';
import { TurtleRace } from './race';
import { ShellBeat } from './rhythm';
import { BubbleShoot } from './shooting';
import { SeaStory } from './story';
import type { MiniGame } from './types';

/**
 * The real small games, one per genre. Until member-made games exist every cover in the lab plays the REAL game of its genre (a cover's title is only a label). All eight genres have a game now; a genre without one would map to null and the console would show its placeholder.
 */
export const REAL_GAMES: Readonly<Record<NeptuneGenreId, (() => MiniGame) | null>> = {
  action: () => new BubbleJump(), puzzle: () => new PearlMatch(), race: () => new TurtleRace(), rhythm: () => new ShellBeat(), shooting: () => new BubbleShoot(), quiz: () => new SeaQuiz(), story: () => new SeaStory(), sim: () => new CosyTank(),
};
export const realGameOf = (genre: NeptuneGenreId): MiniGame | null => REAL_GAMES[genre]?.() ?? null;
export const realGameCount = (): number => Object.values(REAL_GAMES).filter(Boolean).length;
