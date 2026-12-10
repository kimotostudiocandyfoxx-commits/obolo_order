import { Controller, Headers, HttpCode, Inject, Injectable, Ip, Logger, OnModuleDestroy, OnModuleInit, Post, Query } from '@nestjs/common';
import { and, eq, gt, isNotNull, sql } from 'drizzle-orm';
import { assertAdmin } from '../admin/admin.guard';
import { rateLimit } from '../common/rate-limit';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { mediaObjects, users } from '../db/schema';
import type { KvStore } from '../infra/kv';
import type { JobQueue } from '../infra/queue';
import { KV, QUEUE } from '../infra/tokens';
import { MediaService } from '../media/media.service';
import { KEPT_KEY, keptOf, type KeptSets, type LookSet } from './kept';
import { isFullBodyFigure, LOOK_BACK_CUTFAIL } from './look.service';
import { storedTalk } from './talk';

/**
 * Client 2026-12-10: between R74's deploy (LOOK_GEN=v1plus became the default) and R75's (the prompt fix), a member
 * who picked a full-body gacha look still had its standee, chibi, back view and talk pictures painted from the Neo
 * prompts (hood, cloak, round sunglasses) — so their chat figure is a restyled Neo, not their outfit. This one-time
 * repair clears those derived pictures for exactly those members, so the talk job paints them again with the fixed
 * prompts (a full-body look now stands as it is). Conservative: only a member who pulled the gacha, whose worn look
 * is a full-body figure, and whose worn standee was painted (not the look itself) inside the window. Idempotent: a
 * marker on the account; the old files are left in storage (nothing else is deleted). Logs counts only.
 */
export const R74_DEPLOYED = new Date('2026-12-09T23:23:18Z');
export const R75_DEPLOYED = new Date('2026-12-09T23:59:51Z');
/** onboardingJson marker: this account was looked at by the repair (fixed or not) */
export const REPAINT_R75_KEY = 'look.repaint.r75';
const GACHA_KEY = 'gacha.self';
const SETS: LookSet[] = ['standee', 'chibi', 'back', 'talk'];

/** the story with the worn look's derived pictures cleared (worn slots, kept copies, their tries, a back cut fail) */
export function clearDerived(j: Record<string, string>, look: string): Record<string, string> {
  const out: Record<string, string> = { ...j };
  for (const k of ['standee', 'chibi', 'back'] as const) {
    if (out[`look.${k}.of`] === look) {
      delete out[`look.${k}`];
      delete out[`look.${k}.of`];
    }
  }
  if (storedTalk(out, 'me', look)) delete out['talk.me'];
  try {
    const cf = out[LOOK_BACK_CUTFAIL] ? (JSON.parse(out[LOOK_BACK_CUTFAIL]) as { of?: string }) : null;
    if (cf?.of === look) delete out[LOOK_BACK_CUTFAIL];
  } catch {
    /* not ours to fix */
  }
  const store = keptOf(out);
  const e = store[look];
  if (e) {
    const next: KeptSets = { ...e };
    for (const s of SETS) delete next[s];
    if (next.tries) {
      const tries = { ...next.tries };
      for (const s of SETS) delete tries[s];
      next.tries = tries;
    }
    out[KEPT_KEY] = JSON.stringify({ ...store, [look]: next });
  }
  return out;
}

/** whether the account is one the repair is for (before the picture check): the worn standee painted, not the look */
export function paintedStandee(j: Record<string, string>, look: string | null): string | null {
  if (!look || !j[GACHA_KEY]) return null;
  const s = j['look.standee'];
  return s && j['look.standee.of'] === look && s !== look ? s : null;
}

@Injectable()
export class RepaintR75Service implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('RepaintR75');
  private first: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Inject(QUEUE) private readonly queue: JobQueue,
    @Inject(KV) private readonly kv: KvStore,
    @Inject(CONFIG) private readonly cfg: AppConfig,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    // once across all instances, a few minutes after the deploy
    this.first = setTimeout(() => void this.once(), 180_000);
  }

  onModuleDestroy() {
    if (this.first) clearTimeout(this.first);
  }

  async once(): Promise<void> {
    try {
      if ((await this.kv.incr('look-repaint-r75:once', 30 * 86400)) !== 1) return;
      const r = await this.run();
      this.log.log(`look repaint r75: checked ${r.checked}, fixed ${r.fixed}`);
    } catch (e) {
      this.log.error(`look repaint r75 failed: ${String(e)}`);
    }
  }

  /** the repair; `dry`: count only */
  async run(o: { dry?: boolean; from?: Date; to?: Date } = {}): Promise<{ checked: number; fixed: number }> {
    const from = o.from ?? R74_DEPLOYED;
    const to = o.to ?? R75_DEPLOYED;
    const origin = this.cfg.PUBLIC_API_URL ?? this.cfg.JOBS_TARGET_URL ?? '';
    let checked = 0;
    let fixed = 0;
    let after: string | null = null;
    for (;;) {
      const rows: { id: string; avatarUrl: string | null; onboardingJson: Record<string, string> }[] = await this.db.write
        .select({ id: users.id, avatarUrl: users.avatarUrl, onboardingJson: users.onboardingJson })
        .from(users)
        .where(and(isNotNull(users.avatarUrl), sql`${users.onboardingJson} ? ${GACHA_KEY}`, sql`${users.onboardingJson} ? 'look.standee'`, sql`NOT (${users.onboardingJson} ? ${REPAINT_R75_KEY})`, after ? gt(users.id, after) : undefined))
        .orderBy(users.id)
        .limit(200);
      if (!rows.length) break;
      for (const u of rows) {
        after = u.id;
        const j = (u.onboardingJson ?? {}) as Record<string, string>;
        const look = u.avatarUrl;
        const standee = paintedStandee(j, look);
        if (!look || !standee) continue;
        checked++;
        const [m] = await this.db.write
          .select({ createdAt: mediaObjects.createdAt })
          .from(mediaObjects)
          .where(and(eq(mediaObjects.userId, u.id), eq(mediaObjects.url, standee)))
          .limit(1);
        if (!m?.createdAt || m.createdAt < from || m.createdAt >= to) continue;
        const png = await this.media.bytesByUrl(u.id, look).catch(() => null);
        if (!png || !(await isFullBodyFigure(png).catch(() => false))) continue;
        fixed++;
        if (o.dry) continue;
        const next = { ...clearDerived(j, look), [REPAINT_R75_KEY]: '1' };
        // only if the look worn is still the same
        const done = await this.db.write
          .update(users)
          .set({ onboardingJson: next, updatedAt: new Date() })
          .where(and(eq(users.id, u.id), eq(users.avatarUrl, look)))
          .returning({ id: users.id });
        if (!done.length) {
          fixed--;
          continue;
        }
        await this.queue.enqueue('talk.look', { userId: u.id, origin, who: 'me' }, { dedupeKey: `talk-me-${u.id}-${look}-r75` }).catch(() => undefined);
      }
      if (rows.length < 200) break;
    }
    return { checked, fixed };
  }
}

/** POST /admin/look/repaint-r75?dry=1 → { checked, fixed } (admin token); the deploy runs it once by itself */
@Controller('admin')
export class RepaintR75Controller {
  constructor(
    private readonly svc: RepaintR75Service,
    @Inject(CONFIG) private readonly cfg: AppConfig,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  @Post('look/repaint-r75')
  @HttpCode(200)
  async repaint(@Headers('x-admin-token') token: string | undefined, @Ip() ip: string, @Query('dry') dry?: string) {
    await rateLimit(this.kv, `admin:${ip}`, 120, 600);
    assertAdmin(this.cfg, token);
    return this.svc.run({ dry: dry === '1' || dry === 'true' });
  }
}
