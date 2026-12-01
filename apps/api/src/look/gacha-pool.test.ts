import { describe, expect, it } from 'vitest';
import { AdaptivePool, eachOnceMore, isConcurrencyRefusal } from './gacha-pool';

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

describe('the gacha’s painting pool (client 2026-12-01: the planet’s 8 at once)', () => {
  it('runs 8 at once; a refusal narrows it to 4 and the refused one is asked again', async () => {
    const pool = new AdaptivePool(8, 4, 0);
    let running = 0;
    let peak = 0;
    let peakAfter = 0;
    let refused = false;
    const job = async (k: number) =>
      pool.run(async () => {
        running++;
        peak = Math.max(peak, running);
        if (refused) peakAfter = Math.max(peakAfter, running);
        await tick();
        try {
          if (running > 5) {
            refused = true;
            throw new Error('runware [{"code":"concurrentRequestLimitExceeded"}]');
          }
          return k;
        } finally {
          running--;
        }
      });
    const got = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map(job));
    expect(got).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(peak).toBe(8);
    expect(pool.narrowed).toBe(true);
    expect(pool.limit).toBe(4);
    expect(peakAfter).toBeLessThanOrEqual(5);
    expect(pool.active).toBe(0);
  });
  it('another error is the caller’s, at once; a refusal past the retries too', async () => {
    const pool = new AdaptivePool(8, 4, 0);
    let calls = 0;
    await expect(pool.run(async () => (calls++, Promise.reject(new Error('400 bad prompt'))))).rejects.toThrow('bad prompt');
    expect(calls).toBe(1);
    calls = 0;
    await expect(pool.run(async () => (calls++, Promise.reject(new Error('concurrentRequestLimitExceeded'))), 2)).rejects.toThrow('concurrent');
    expect(calls).toBe(3);
    expect(pool.active).toBe(0);
    expect(isConcurrencyRefusal('x concurrentRequestLimitExceeded y')).toBe(true);
    expect(isConcurrencyRefusal(new Error('timeout'))).toBe(false);
  });
  it('each item once more after a failure, then left out; each told as soon as it is ready, results in order', async () => {
    const tries: Record<string, number> = {};
    const ready: string[] = [];
    const out = await eachOnceMore(
      ['a', 'b', 'c', 'd'],
      async (x, attempt) => {
        tries[x] = (tries[x] ?? 0) + 1;
        await tick(x === 'a' ? 20 : 2);
        if (x === 'b' && attempt === 0) throw new Error('once');
        if (x === 'c') return null;
        if (x === 'd') throw new Error('always');
        return x.toUpperCase();
      },
      (r) => ready.push(r),
    );
    expect(out).toEqual(['A', 'B']);
    expect(tries).toEqual({ a: 1, b: 2, c: 2, d: 2 });
    expect(ready).toEqual(['B', 'A']); // as they come, not in order
  });
});
