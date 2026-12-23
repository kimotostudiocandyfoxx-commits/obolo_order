/**
 * Polling rules of the core chat (stage 4A). Cloud Run runs with min-instances=0 and a 300 s request limit, so a long-lived SSE stream would be cut and would keep an
 * instance (and its bill) alive for nobody; every poll here is one short request that the core answers with a 304 when nothing changed (ETag). Pure, tested.
 *  - open and looked at: every 1.5 s; nothing new for 20 ticks (30 s): every 5 s; for 60 ticks (about 3 minutes): every 12 s
 *  - tab hidden: 30 s (a push for unread is a later step)
 *  - errors: 2 s, doubling, at most 30 s (the screen shows its offline bar after two failures in a row)
 */
export const POLL = { baseMs: 1500, slowAfter: 20, slowMs: 5000, idleAfter: 60, idleMs: 12_000, hiddenMs: 30_000, errMs: 2000, errMaxMs: 30_000 } as const;

export function pollDelayMs(s: { idleTicks: number; failures: number; hidden: boolean }): number {
  if (s.failures > 0) return Math.min(POLL.errMaxMs, POLL.errMs * 2 ** Math.min(s.failures - 1, 10));
  if (s.hidden) return POLL.hiddenMs;
  if (s.idleTicks >= POLL.idleAfter) return POLL.idleMs;
  if (s.idleTicks >= POLL.slowAfter) return POLL.slowMs;
  return POLL.baseMs;
}

/**
 * The Idempotency-Key of one message the person sends: derived from the line's own key, so a retry (the same line again) sends the SAME key and the core answers with the first
 * message instead of a duplicate. 8-64 characters of letters, digits and _ . : - (the core's rule).
 */
export function sendKeyOf(entryKey: string): string {
  const k = `m.${entryKey}`.replace(/[^A-Za-z0-9_.:-]/g, '_');
  return k.length >= 8 ? k.slice(0, 64) : k.padEnd(8, '0');
}
