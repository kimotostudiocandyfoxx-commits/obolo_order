/**
 * Client playtest 2026-11-29: after the words are heard, a tap on them (the caret) or on 〔けす〕 changed the layout and
 * the mic slid under the finger — the next press started a recording by accident. The mic now stands in a fixed bar
 * (components/onboarding/VoiceChoice.tsx, StoryExtras VoiceField), and as a second guard a tap on the mic that STARTS
 * listening is ignored for a moment after the layout changed (the heard words appeared, grew, were cleared, the
 * keyboard opened) or after the words / 〔けす〕 were touched. A tap that stops a recording always goes through.
 * No DOM here (components/mic/useMicTapGuard.ts wires it to the page). Tests: tapGuard.test.ts.
 */

/** how long after a layout change / a touch on the words a mic tap is ignored */
export const MIC_TAP_GUARD_MS = 400;

export interface TapGuard {
  /** the layout just changed, or the words / 〔けす〕 were touched: the mic waits a moment */
  arm: () => void;
  /** may a tap start the mic now? */
  allow: () => boolean;
  /** the tap handler, ignored while the guard is armed (a stop — `listening` — always passes) */
  guard: <A extends unknown[]>(fn: (...a: A) => void, listening?: () => boolean) => (...a: A) => void;
}

export function createTapGuard(now: () => number = () => Date.now(), ms = MIC_TAP_GUARD_MS): TapGuard {
  let until = -Infinity;
  const arm = () => {
    until = now() + ms;
  };
  const allow = () => now() >= until;
  const guard =
    <A extends unknown[]>(fn: (...a: A) => void, listening?: () => boolean) =>
    (...a: A) => {
      if (!listening?.() && !allow()) return;
      fn(...a);
    };
  return { arm, allow, guard };
}
