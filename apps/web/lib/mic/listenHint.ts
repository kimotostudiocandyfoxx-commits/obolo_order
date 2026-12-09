/**
 * Client 2026-12-09: the big mic shows it is listening (components/dachi/ListenAura.tsx). After a stretch of quiet the
 * pulsing 「きいてるよ…」 settles into a tiny hint on how to finish. Pure, so the timing is tested.
 */

/** PROVISIONAL wording (the story chat confirms) */
export const LISTEN_WORDS = {
  listening: 'きいてるよ…',
  hint: '話しおわったら、もう一度タップ',
} as const;

/** below this eased level the voice counts as quiet */
export const QUIET_LEVEL = 0.08;
/** this long quiet → the hint */
export const QUIET_MS = 2000;

/** one check: when the quiet began (null while speaking) and whether the hint shows */
export function listenHint(quietSince: number | null, level: number, now: number): { quietSince: number | null; hint: boolean } {
  if (level >= QUIET_LEVEL) return { quietSince: null, hint: false };
  const since = quietSince ?? now;
  return { quietSince: since, hint: now - since >= QUIET_MS };
}
