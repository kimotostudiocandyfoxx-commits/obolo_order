import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Inject, Ip, Post, Put, Query } from '@nestjs/common';
import { fxMonth, type ManaPrices } from '@obolo/shared';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { assertAdmin } from '../admin/admin.guard';
import { rateLimit } from '../common/rate-limit';
import { outstandingMana } from '../billing/outstanding';
import { AppConfig, CONFIG } from '../config';
import { Database } from '../db/db';
import { genCosts } from '../db/schema';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { CostService } from './cost.service';
import { notTester, testerUserIds } from './testers';
import { ManaCheckService } from './mana-check.service';

const FxBody = z.object({
  /** YYYY-MM (Japan time); default: next month */
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  usdJpy: z.number().min(50).max(500),
  note: z.string().max(200).optional(),
});

/** the month after `now` (Japan time) */
export function nextMonth(now = new Date()): string {
  const [y, m] = fxMonth(now).split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** The team's mana tools (admin token only; otherwise this does not exist). */
@Controller('admin/mana')
export class ManaAdminController {
  constructor(
    private readonly check: ManaCheckService,
    private readonly costs: CostService,
    @Inject(CONFIG) private readonly cfg: AppConfig,
    @Inject(KV) private readonly kv: KvStore,
    private readonly db: Database,
  ) {}

  /**
   * client 2026-11-29: the unused mana of every member — purchased (an upper bound), the paid months' mana and the
   * granted rest — for the ¥10M prepaid-instrument threshold (billing/outstanding.ts)
   */
  @Get('outstanding')
  async outstanding(@Headers('x-admin-token') token: string | undefined, @Ip() ip: string) {
    await this.admin(token, ip);
    return outstandingMana(this.db);
  }

  private async admin(token: string | undefined, ip: string) {
    await rateLimit(this.kv, `admin:${ip}`, 120, 600);
    assertAdmin(this.cfg, token);
  }

  @Post('check')
  @HttpCode(200)
  async run(@Headers('x-admin-token') token: string | undefined, @Ip() ip: string) {
    await this.admin(token, ip);
    await rateLimit(this.kv, 'admin:mana-check', 6, 3600);
    const r = await this.check.run();
    return { ...r, problems: r.problems.slice(0, 200), problemCount: r.problems.length };
  }

  /** the daily check's report: mana taken vs cost + Stripe's fee per kind, the kinds under 8% and the suggested prices */
  @Get('margins')
  async margins(@Headers('x-admin-token') token: string | undefined, @Ip() ip: string, @Query('days') days?: string) {
    await this.admin(token, ip);
    const d = Math.min(90, Math.max(1, Number(days) || 1));
    return this.costs.report(d);
  }

  /**
   * what one kind's makings were spent on (client 2026-12-04: 「内訳を教えて」): per making (job), each provider and model
   * with how many calls and their yen, the dearest makings first — read-only, no member ids in it
   */
  @Get('breakdown')
  async breakdown(@Headers('x-admin-token') token: string | undefined, @Ip() ip: string, @Query('kind') kind?: string, @Query('days') days?: string, @Query('testers') testers?: string) {
    await this.admin(token, ip);
    if (!kind || !/^[A-Za-z]{2,40}$/.test(kind)) throw new BadRequestException('kind is needed');
    const d = Math.min(90, Math.max(1, Number(days) || 1));
    const since = new Date(Date.now() - d * 86_400_000);
    // client 2026-12-04: testers left out unless asked for (?testers=1)
    const t = testers === '1' ? [] : await testerUserIds(this.db).catch(() => []);
    const rows = await this.db.read
      .select({
        job: genCosts.job,
        provider: genCosts.provider,
        model: genCosts.model,
        calls: sql<number>`count(*)`,
        jpy: sql<number>`sum(${genCosts.costJpy})`,
        first: sql<string>`min(${genCosts.createdAt})`,
        last: sql<string>`max(${genCosts.createdAt})`,
      })
      .from(genCosts)
      .where(and(eq(genCosts.kind, kind), gte(genCosts.createdAt, since), notTester(genCosts.userId, t)))
      .groupBy(genCosts.job, genCosts.provider, genCosts.model)
      .orderBy(desc(sql`sum(${genCosts.costJpy})`))
      .limit(500);
    const jobs = new Map<string, { jpy: number; first: string; last: string; parts: { provider: string; model: string; calls: number; jpy: number }[] }>();
    rows.forEach((r, i) => {
      // the job key holds the member's id: shown only as its order
      const key = r.job ?? `(no job ${i})`;
      const j = jobs.get(key) ?? { jpy: 0, first: r.first, last: r.last, parts: [] };
      j.jpy += Number(r.jpy);
      if (r.first < j.first) j.first = r.first;
      if (r.last > j.last) j.last = r.last;
      j.parts.push({ provider: r.provider, model: r.model, calls: Number(r.calls), jpy: Math.round(Number(r.jpy) * 100) / 100 });
      jobs.set(key, j);
    });
    return {
      kind,
      days: d,
      jobs: [...jobs.values()]
        .sort((a, b) => b.jpy - a.jpy)
        .slice(0, 20)
        .map((j, n) => ({ making: n + 1, jpy: Math.round(j.jpy * 100) / 100, first: j.first, last: j.last, parts: j.parts.sort((a, b) => b.jpy - a.jpy) })),
    };
  }

  /** refine the prices from the recorded costs now (the daily check does it too) */
  @Post('refine')
  @HttpCode(200)
  async refine(@Headers('x-admin-token') token: string | undefined, @Ip() ip: string): Promise<{ refined: Record<string, number>; prices: ManaPrices }> {
    await this.admin(token, ip);
    const refined = await this.costs.refine();
    return { refined, prices: await this.costs.prices() };
  }

  /** this month's USD→JPY and the prices it gives */
  @Get('fx')
  async fx(@Headers('x-admin-token') token: string | undefined, @Ip() ip: string) {
    await this.admin(token, ip);
    return { month: fxMonth(), next: nextMonth(), fx: await this.costs.fx(), prices: await this.costs.prices() };
  }

  /** set a month's USD→JPY (the monthly review: next month's rate, before it starts; a conservative = weak-yen rate) */
  @Put('fx')
  async setFx(@Headers('x-admin-token') token: string | undefined, @Ip() ip: string, @Body() body: unknown) {
    await this.admin(token, ip);
    const b = FxBody.safeParse(body);
    if (!b.success) throw new BadRequestException('month (YYYY-MM) and usdJpy (50–500) are needed');
    const set = await this.costs.setFx(b.data.month ?? nextMonth(), b.data.usdJpy, b.data.note ?? null);
    return { ...set, fx: await this.costs.fx(), prices: await this.costs.prices() };
  }
}
