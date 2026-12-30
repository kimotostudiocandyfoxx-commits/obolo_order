import type { VenusGenreId } from './config';
/** one radio programme as the hall offers it (a floating orb) */
export type RadioOrb = { workId: string; genre: VenusGenreId; title: string; author: { userId: string; displayName: string; colour: string }; durationSec: number; postedAt: number; source: 'friend' | 'oshi' | 'genre' };
export type VenusSource = {
  mode: 'fake' | 'real';
  /** the next orbs for the My Hall mix, or for one favourite hall's genre */
  next(genre: VenusGenreId | null, n: number): Promise<RadioOrb[]>;
  /** told to the core: picked (plays at once), kept (the explicit second tap), skipped */
  seen(workId: string, action: 'picked' | 'heard' | 'skipped'): Promise<void>;
  keep(workId: string): Promise<{ ok: boolean; full?: boolean }>;
};
