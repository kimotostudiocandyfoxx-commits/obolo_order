import { primeMedia } from './mediaPool';
import { unlockAudio } from '@/lib/onboarding/audio';
import { SongDeck } from './songDeck';

/**
 * Client 2026-12-08 (ホームの設計): a show started from a thing on the home (the seat, the vehicle) skips its picker, and
 * starts a moment later, after the little scene — outside the tap. What an iPhone only allows inside a tap is done here,
 * in the tap itself: the kept media elements, the audio clock, and Mercury's song lanes (made now, taken by the show).
 */
let deck: SongDeck | null = null;

export function armShowStart(planet: string): void {
  try {
    primeMedia();
  } catch {
    /* no media: the show still runs */
  }
  try {
    unlockAudio();
  } catch {
    /* no Web Audio */
  }
  if (planet === 'mercury' && typeof window !== 'undefined') {
    deck ??= new SongDeck();
    deck.prime();
  }
}

/** Mercury's show takes the lanes unlocked in the tap (null: none — it makes its own) */
export function takeArmedDeck(): SongDeck | null {
  const d = deck;
  deck = null;
  return d;
}

/** a show asked to start in one of its two modes */
export type ShowAuto = 'watch' | 'play';
