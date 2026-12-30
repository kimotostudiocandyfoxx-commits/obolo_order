import type { VenusGenreId } from './config';
/** one radio programme as the hall offers it (a floating orb) */
export type RadioOrb = { workId: string; genre: VenusGenreId; title: string; author: { userId: string; displayName: string; colour: string }; durationSec: number; postedAt: number; source: 'friend' | 'oshi' | 'genre' };
/** one of the member's OWN past programmes (the archive inside the house mushroom), newest first */
export type PastWork = { workId: string; genre: VenusGenreId; title: string; durationSec: number; postedAt: number };
export type VenusSource = {
  /** the member's own posted programmes, newest first (GET /v1/me/works?state=posted, kind radio; at most 88) */
  ownPast(): Promise<PastWork[]>;
  mode: 'fake' | 'real';
  /** the next orbs for the My Hall mix, or for one favourite hall's genre */
  next(genre: VenusGenreId | null, n: number): Promise<RadioOrb[]>;
  /** told to the core: picked (plays at once), kept (the explicit second tap), skipped */
  seen(workId: string, action: 'picked' | 'heard' | 'skipped'): Promise<void>;
  keep(workId: string): Promise<{ ok: boolean; full?: boolean }>;
};
