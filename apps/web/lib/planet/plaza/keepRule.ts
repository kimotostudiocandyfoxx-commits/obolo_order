/**
 * HOW A WORK MET OUTSIDE IS KEPT, on every planet (owner 2027-01-02: "as Jupiter, automatic"):
 *   the card shows for 3 s, then the work is kept by itself; a tap keeps at once; any swipe throws it away; a for-sale work is never kept by itself; no undo.
 *   With sound the 3 s count from the end of the voice or sample. A game, film or book started from the card: the count waits, and closing it keeps the work.
 * Lab only: ?keep=tap = nothing is kept without a tap.
 */
export type KeepRule = 'auto' | 'tap';
export const keepRuleOf = (search = ''): KeepRule => (new URLSearchParams(search).get('keep') === 'tap' ? 'tap' : 'auto');

/** the beat before the auto-keep (ms; owner 2026-12-19: 3 s), shorter with reduced motion */
export const AUTO_KEEP_MS = 3000, AUTO_KEEP_CALM_MS = 2000;
/** a for-sale work's card: it is never kept or bought by itself, it closes */
export const SALE_CARD_MS = 5000;
/** the maker's small figure stays this long after its card has gone, so the second tap is easy to reach */
export const MINI_LINGER_MS = 2200;
/** ?keep=tap: a card nobody touches closes by itself */
export const TAP_CARD_MS = 6000;
/** the kept card flies to the pouch for this long */
export const KEEP_FLY_MS = 650;
