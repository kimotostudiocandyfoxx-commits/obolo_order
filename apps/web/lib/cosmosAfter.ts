/**
 * 〔コスモス後〕 on this browser (client 2026-12-13): the account is the base the client builds on — every finished part at
 * its newest and on, no story. The account's own marker is `sys.cosmos` (shared isCosmosAfter); lib/auth.tsx copies it here
 * so the switches kept in the browser (Mars film mode: lib/player/marsFilm.ts) read it without the member.
 */
export const COSMOS_AFTER_HERE_KEY = 'obolo.cosmosAfter';

export function setCosmosAfterHere(on: boolean): void {
  try {
    if (on) localStorage.setItem(COSMOS_AFTER_HERE_KEY, '1');
    else localStorage.removeItem(COSMOS_AFTER_HERE_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function cosmosAfterHere(): boolean {
  try {
    return typeof window !== 'undefined' && localStorage.getItem(COSMOS_AFTER_HERE_KEY) === '1';
  } catch {
    return false;
  }
}
