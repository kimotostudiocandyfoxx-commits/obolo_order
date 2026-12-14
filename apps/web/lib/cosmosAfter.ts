/**
 * 〔コスモス後〕 on this browser (client 2026-12-13): the account is the base the client builds on — every finished part at
 * its newest and on, no story. The account's own marker is `sys.cosmos` (shared isCosmosAfter); lib/auth.tsx copies it here
 * so the switches kept in the browser (Mars film mode: lib/player/marsFilm.ts, 筆 chat: lib/talk/chatStyle.ts) read it
 * without the member.
 *
 * Client 2026-12-14 (「ところどころ古いかも…コスモス後で遊んでるからそこに反映させて」): ONE switch for "the newest" —
 * `newestHere()` — that every browser-kept gate reads, and a reset of this browser's old per-device choices (a Mars film
 * mode switched off while comparing, the old chat style kept from before 筆, the 8-sample AC home) the first time this
 * browser sees 〔コスモス後〕 at NEWEST_VERSION. Bump NEWEST_VERSION when a new "newest" lands whose old choice should go.
 */
export const COSMOS_AFTER_HERE_KEY = 'obolo.cosmosAfter';
/** the newest-reset this browser has had */
export const NEWEST_SEEN_KEY = 'obolo.newest.v';
export const NEWEST_VERSION = '2026-12-14';

/**
 * this browser's old per-device choices that would keep an old version on in 〔コスモス後〕: [key, the old value | null for
 * any value]. Removed once per NEWEST_VERSION; after that a tester's own switch is theirs again (to compare).
 */
export const NEWEST_RESETS: readonly (readonly [string, string | null])[] = [
  ['obolo.marsFilm', '0'], // 火星の映画モード switched off on this device → the old UFO chase instead of 火星の旅
  ['obolo.chatStyle', 'anime'], // the chat style kept from before 筆 existed → 筆 is the newest default
  ['obolo.acSample', null], // the 8 synthetic sample personas in every home → the members themselves
];

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function storage(): Store | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** drop this browser's old choices once per NEWEST_VERSION (true when anything was removed) */
export function applyNewestReset(s: Store | null = storage()): boolean {
  if (!s) return false;
  try {
    if (s.getItem(NEWEST_SEEN_KEY) === NEWEST_VERSION) return false;
    let changed = false;
    for (const [k, old] of NEWEST_RESETS) {
      const v = s.getItem(k);
      if (v != null && (old == null || v === old)) {
        s.removeItem(k);
        changed = true;
      }
    }
    s.setItem(NEWEST_SEEN_KEY, NEWEST_VERSION);
    return changed;
  } catch {
    return false;
  }
}

export function setCosmosAfterHere(on: boolean, s: Store | null = storage()): void {
  if (!s) return;
  try {
    if (on) {
      s.setItem(COSMOS_AFTER_HERE_KEY, '1');
      applyNewestReset(s);
    } else {
      s.removeItem(COSMOS_AFTER_HERE_KEY);
      s.removeItem(NEWEST_SEEN_KEY);
    }
  } catch {
    /* storage unavailable */
  }
}

export function cosmosAfterHere(): boolean {
  try {
    return storage()?.getItem(COSMOS_AFTER_HERE_KEY) === '1';
  } catch {
    return false;
  }
}

/** THE switch for "show the newest version" in this browser: 〔コスモス後〕 (every browser-kept feature gate reads this) */
export const newestHere = (): boolean => cosmosAfterHere();
