import { parseSaved, KEY, type Saved } from './persist';

/**
 * The REAL entry of the story (owner decision 2026-12-29, CONSISTENCY-PLAN G16): after the sign-in a NEW member goes gate -> MONBAN's reception -> hall -> fitting room -> rocket -> the Moon;
 * a member who already has a profile goes straight to the app and can come back to the fitting room with 「きがえる」. Pure rules + the per-member storage; the page only asks the browser and the core.
 *
 * Where the member is told apart (all pure, tested in entry.test.ts):
 *   - profile NOT complete (a new account)                     -> 'start'  (the saved progress of THIS member, if any, is what TempleStart resumes)
 *   - complete, the story was finished (launch marker)         -> 'app'
 *   - complete, an unfinished story of THIS member on this device (received, not launched) -> 'start' (resume: the reception's PUT already made the profile complete, so "complete" alone cannot say the
 *     fitting room was never reached)
 *   - complete, nothing stored                                 -> 'app'  (an existing member: no start flow)
 * The saved progress and the launch marker live in localStorage under a key WITH the member's id, so a second account on the same browser never inherits the first one's progress.
 */
export type EntryDecision = 'start' | 'app';
export type EntryProbe = { complete: boolean };

export const DONE_KEY = 'obolo.templestart.done.v1';
export const scopedKey = (base: string, userId: string): string => `${base}:${userId}`;

/** a Storage view whose keys carry the member's id (what TempleStart's `storage` prop takes) */
export function scopedStorage(userId: string, base: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null | undefined): Storage | null {
  if (!base) return null;
  const k = (key: string) => scopedKey(key, userId);
  return {
    getItem: (key: string) => base.getItem(k(key)),
    setItem: (key: string, v: string) => base.setItem(k(key), v),
    removeItem: (key: string) => base.removeItem(k(key)),
    clear: () => undefined,
    key: () => null,
    length: 0,
  } as Storage;
}

export const progressOf = (store: Pick<Storage, 'getItem'> | null | undefined, userId: string): Saved | null => {
  try { return parseSaved(store?.getItem(scopedKey(KEY, userId)) ?? null); } catch { return null; }
};
export const launchedOf = (store: Pick<Storage, 'getItem'> | null | undefined, userId: string): boolean => {
  try { return store?.getItem(scopedKey(DONE_KEY, userId)) === '1'; } catch { return false; }
};
/** the story reached the Moon: the marker is written and the progress is forgotten (a later sign-in goes straight to the app) */
export function markLaunched(store: Pick<Storage, 'setItem' | 'removeItem'> | null | undefined, userId: string): void {
  try { store?.setItem(scopedKey(DONE_KEY, userId), '1'); } catch { /* storage unavailable: a profile that is complete still goes to the app unless a progress is stored */ }
  try { store?.removeItem(scopedKey(KEY, userId)); } catch { /* nothing to do */ }
}

export function entryDecision(profile: EntryProbe, saved: Saved | null, launched: boolean): EntryDecision {
  if (!profile.complete) return 'start';
  if (launched) return 'app';
  return saved && saved.received ? 'start' : 'app';
}

/** where 「のる」 leads (MOON-ARRIVAL.md section 9): `/moon`, which is the plaza once the cutover is on; before it the plaza is /enter (the old /moon has no arrival) */
export function moonAfterLaunch(newWorld: boolean): string { return newWorld ? '/moon' : '/enter'; }
/** the address of the fitting-room revisit */
export const DRESS_PATH = '/temple/start?revisit=1';
