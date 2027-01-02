// The web's copy of the core's Saturn orb feed shapes (packages/core-types/src/saturn.ts; the web does not depend on that package, so this is declared here, like lib/avatar/spec.ts).
import type { AvatarSpec } from '@/lib/avatar/spec';
import type { GenreId } from './config';

export type OrbSource = 'friend' | 'oshi' | 'recent' | 'genre' | 'host';
export type Orb = {
  workId: string; source: OrbSource;
  author: { userId: string; displayName: string; avatarSpec: AvatarSpec | null };
  genre: GenreId; /** the voice's own text (caption / transcript line): shown WITH the voice, always (owner 2026-12-29); null = the calm placeholder of its genre */ text?: string | null; durationSec: number; postedAt: number; flyUntil: number; sizeClass: 1 | 2 | 3; mediaUrl: string; /** how many people kept it: only chooses the 88, never shown */ keeps?: number;
};
export type OrbRow = { rowId: string; orbs: Orb[] };
export type OrbPage = { rows: OrbRow[]; cursor: string | null };
export type HeardResult = { collected: boolean; already: boolean; reason?: 'BAG_FULL' | 'SAVED_LIMIT' };
/** picked = the orb was driven into (play starts); finished = the voice reached its end; skipped = swiped away */
export type SeenAction = 'picked' | 'finished' | 'skipped';

export type ExploreArgs = { /** a public genre course (never 'vent') */ genre?: GenreId; /** a friend's course (mutual ダチ only) */ host?: string; /** the course instance id: seeds the shuffle only */ course: string; cursor: string | null; rows: number };
export type CourseAwake = { genre: GenreId; awake: boolean; /** the genre hall's growth stage 0..8 (a coarse size class of the works behind the course; never a count; absent = unknown) */ stage?: number };
/** where the scene gets its voices: the core (real) or a deterministic fake (the lab) */
export interface SaturnSource {
  mode: 'fake' | 'real';
  nextRows(cursor: string | null, rows: number): Promise<OrbPage>;
  /** EXPLORE (SATURN-EXPLORE-DESIGN 5.1): the rows of a genre course or of a friend's course */
  exploreRows(args: ExploreArgs): Promise<OrbPage>;
  /** EXPLORE (5.2): which of the 7 public genre courses are awake (booleans only, never counts) */
  exploreCourses(): Promise<CourseAwake[]>;
  /** remember only (picked / finished / skipped): never collects */
  seen(workId: string, action: SeenAction): Promise<void>;
  /** the explicit second tap (valid from pick on): put it into Bluena (POST …/orbs/:workId/collect) */
  collect(workId: string): Promise<HeardResult>;
  /** the member's OWN posted voices (the house interior), any order */
  ownVoices(): Promise<import('./interiorLayout').OwnVoice[]>;
  /** what a 推しの〜 holds INSIDE: the works of this genre that are past 88 h (the page picks the 88 with the shared rule, lib/planet/plaza/rules.ts oshi88). Absent = the server has no such query yet: the room uses what the genre feed gives */
  oshiWorks?(genre: GenreId): Promise<Orb[]>;
  getOshi(): Promise<GenreId[]>;
  putOshi(ids: GenreId[]): Promise<GenreId[]>;
}
