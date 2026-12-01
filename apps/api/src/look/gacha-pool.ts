import { LOOK_GACHA_AT_ONCE, LOOK_GACHA_AT_ONCE_FALLBACK } from '@obolo/shared';

/** Runware refuses a burst while the account's reserved credit is used up (R22, generation test run 3) */
export const isConcurrencyRefusal = (e: unknown): boolean => /concurrentRequestLimitExceeded/i.test(String(e));

/**
 * Client 2026-12-01 (the own-look gacha paints the planet's 8 at once): a small pool for the paintings — LOOK_GACHA_AT_ONCE
 * (8) at first; when Runware refuses a burst (after the provider's own retries, packages/ai images.ts) the pool narrows to
 * LOOK_GACHA_AT_ONCE_FALLBACK (4) for the rest of the pull and the refused painting waits for a place and is asked again
 * (`retries` times at most). Any other error is the caller's.
 */
export class AdaptivePool {
  private running = 0;
  private readonly waiting: (() => void)[] = [];
  /** the pool was narrowed by a refusal */
  narrowed = false;
  constructor(
    public limit: number = LOOK_GACHA_AT_ONCE,
    private readonly fallback: number = LOOK_GACHA_AT_ONCE_FALLBACK,
    private readonly pauseMs = 1500,
  ) {}
  get active(): number {
    return this.running;
  }
  private async acquire() {
    while (this.running >= this.limit) await new Promise<void>((go) => this.waiting.push(go));
    this.running++;
  }
  private release() {
    this.running--;
    // wake every waiter: each checks the (maybe narrowed) limit again, the ones without a place wait again
    for (const go of this.waiting.splice(0)) go();
  }
  async run<X>(fn: () => Promise<X>, retries = 2): Promise<X> {
    for (let k = 0; ; k++) {
      await this.acquire();
      let refused: unknown = null;
      try {
        return await fn();
      } catch (e) {
        if (k >= retries || !isConcurrencyRefusal(e)) throw e;
        refused = e;
        if (this.limit > this.fallback) {
          this.limit = this.fallback;
          this.narrowed = true;
        }
      } finally {
        this.release();
      }
      if (refused && this.pauseMs > 0) await new Promise((r) => setTimeout(r, this.pauseMs));
    }
  }
}

/**
 * every item made at once (`one(item, attempt)`), each told to `onReady` as soon as it is there; an item that failed
 * (threw or came back null) is made once more (attempt 1), then left out. The results in the items' order.
 */
export async function eachOnceMore<T, R>(items: readonly T[], one: (item: T, attempt: number) => Promise<R | null>, onReady?: (r: R, item: T) => void, warn?: (item: T, attempt: number, e: unknown) => void): Promise<R[]> {
  const got = await Promise.all(
    items.map(async (item): Promise<{ r: R } | null> => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = await one(item, attempt);
          if (r != null) {
            try {
              onReady?.(r, item);
            } catch {
              /* a listener that went away (a closed stream) never stops the pull */
            }
            return { r };
          }
          warn?.(item, attempt, null);
        } catch (e) {
          warn?.(item, attempt, e);
        }
      }
      return null;
    }),
  );
  return got.flatMap((g) => (g ? [g.r] : []));
}
