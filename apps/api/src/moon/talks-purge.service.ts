import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { TalksService } from './talks.service';

const HOUR = 3600_000;
/** a page of the purge, and at most this many pages a run (as the old workflow: 40 × 5000) */
export const PURGE_PAGE = 5000;
export const PURGE_MAX_PAGES = 40;

/**
 * Client 2026-12-09: {bati}'s talks are kept 88 days on the server (docs/privacy/room-bookmarks.md) — and that has to
 * hold every day, not only when a member opens their talk list. The GitHub cron that used to call the admin purge only
 * fires from the default branch, so the purge now runs inside the deployed API, like the mana-ledger check: a few
 * times a day each instance tries, and a day key in Redis lets exactly one run per day. Pages of 5000 rows until a
 * page comes back short (at most 40 a run). The admin endpoint and the per-member purge on read stay as they were.
 */
@Injectable()
export class TalksPurgeService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('TalksPurge');
  private timer: ReturnType<typeof setInterval> | null = null;
  private first: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly talks: TalksService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.first = setTimeout(() => void this.daily(), 120_000);
    this.timer = setInterval(() => void this.daily(), 6 * HOUR);
  }

  onModuleDestroy() {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  /** once a day across all instances (the day key), then the purge */
  async daily(now = new Date()): Promise<number | null> {
    try {
      const day = now.toISOString().slice(0, 10);
      if ((await this.kv.incr(`bati-talks-purge:${day}`, 2 * 86400)) !== 1) return null;
      const removed = await this.run(now);
      this.log.log(`bati talks purge: ${removed} message(s) older than 88 days removed`);
      return removed;
    } catch (e) {
      this.log.error(`bati talks purge failed: ${String(e)}`);
      return null;
    }
  }

  /** pages of the purge until one comes back short */
  async run(now = new Date()): Promise<number> {
    let total = 0;
    for (let i = 0; i < PURGE_MAX_PAGES; i++) {
      const { removed } = await this.talks.purge(PURGE_PAGE, now);
      total += removed;
      if (removed < PURGE_PAGE) break;
    }
    return total;
  }
}
