import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { bati2Line, HALF_READY_LINE, HALF_STEPS, type Bati2Tone } from '@obolo/shared';
import { and, gt, gte, isNull, lt, lte } from 'drizzle-orm';
import { Database } from '../db/db';
import { users } from '../db/schema';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { PushService, type PushPayload } from '../push/push.service';
import { HALF_KEY, readHalfJson } from './half.service';

/** how often the clock is looked at, and how far back a missed opening is still told (an instance asleep a while) */
export const HALF_NOTIFY_EVERY_MS = 60_000;
export const HALF_NOTIFY_LOOKBACK_MS = 15 * 60_000;

/** the notice when the next 中級 magic opens: {bati2}'s 「次の魔法、覚えられるよ。」 in its egg's tone (HALF-CLOCK, H6) */
export function halfReadyPush(tone: Bati2Tone | null | undefined): PushPayload {
  return { title: 'Obolo Order', body: bati2Line(HALF_READY_LINE, tone), url: '/', tag: 'half-ready' };
}

/**
 * 半月編 HALF-CLOCK (story P06 note 2, H6): when a member's 88 minutes are up (users.half_next_at, the server's time),
 * {bati2}'s one line comes as a notification — even with the app closed (Web Push; nothing when the member has no
 * device subscribed). Every minute each instance looks at the openings of the last 15 minutes; a key per member and
 * step in Redis lets exactly one notice go (any instance, once). In the app, the glowing card does the same
 * (components/half/HalfClock).
 */
@Injectable()
export class HalfNotifyService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('HalfNotify');
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly db: Database,
    private readonly push: PushService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), HALF_NOTIFY_EVERY_MS);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** the members whose next magic opened in the last 15 minutes, each told once */
  async tick(now = new Date()): Promise<number> {
    try {
      const from = new Date(now.getTime() - HALF_NOTIFY_LOOKBACK_MS);
      const rows = await this.db.read
        .select({ id: users.id, step: users.halfStep, json: users.onboardingJson })
        .from(users)
        .where(and(gt(users.halfNextAt, from), lte(users.halfNextAt, now), gte(users.halfStep, 1), lt(users.halfStep, HALF_STEPS), isNull(users.deletedAt)))
        .limit(500);
      let sent = 0;
      for (const r of rows) {
        if ((await this.kv.incr(`half-ready:${r.id}:${r.step}`, 2 * 86400)) !== 1) continue;
        await this.push.notify(r.id, halfReadyPush(readHalfJson(r.json?.[HALF_KEY]).egg));
        sent++;
      }
      if (sent) this.log.log(`half moon: ${sent} member(s) told the next magic is open`);
      return sent;
    } catch (e) {
      this.log.error(`half moon notice failed: ${String(e)}`);
      return 0;
    }
  }
}
