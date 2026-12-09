import { describe, expect, it } from 'vitest';
import { PURGE_MAX_PAGES, PURGE_PAGE, TalksPurgeService } from './talks-purge.service';
import type { TalksService } from './talks.service';

function kvOf() {
  const m = new Map<string, number>();
  return { incr: async (k: string) => (m.set(k, (m.get(k) ?? 0) + 1), m.get(k)!) } as never;
}

describe('Bati talks purge runs daily inside the API (client 2026-12-09)', () => {
  it('pages until a short page, once per day across instances', async () => {
    const pages = [PURGE_PAGE, PURGE_PAGE, 12];
    let calls = 0;
    const talks = { purge: async () => ({ removed: pages[calls++] ?? 0 }) } as unknown as TalksService;
    const kv = kvOf();
    const a = new TalksPurgeService(talks, kv);
    const b = new TalksPurgeService(talks, kv);
    const day = new Date('2026-12-10T03:00:00Z');
    expect(await a.daily(day)).toBe(PURGE_PAGE * 2 + 12);
    expect(await b.daily(day)).toBeNull();
    expect(calls).toBe(3);
  });

  it('stops after the page cap and survives a failing purge', async () => {
    let calls = 0;
    const full = { purge: async () => (calls++, { removed: PURGE_PAGE }) } as unknown as TalksService;
    expect(await new TalksPurgeService(full, kvOf()).run()).toBe(PURGE_PAGE * PURGE_MAX_PAGES);
    expect(calls).toBe(PURGE_MAX_PAGES);
    const bad = { purge: async () => Promise.reject(new Error('db down')) } as unknown as TalksService;
    expect(await new TalksPurgeService(bad, kvOf()).daily()).toBeNull();
  });
});
