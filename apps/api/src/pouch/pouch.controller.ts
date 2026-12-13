import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put, Query, UseGuards } from '@nestjs/common';
import { PLANET_WORK_KINDS, POUCH_SWITCH_KEY, PouchBuyBody, PouchGuardianBody, PouchPriceBody, PouchTestChargeBody, type Me, type PlanetWorkKind } from '@obolo/shared';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { apiError } from '../common/errors';
import { parseBody } from '../common/validate';
import { Database } from '../db/db';
import { users } from '../db/schema';
import { isTester } from '../users/tester';
import { toMe } from '../users/users.service';
import { PouchService } from './pouch.service';

const TesterPouchBody = z.object({ on: z.boolean() });

/**
 * Client 2026-12-13 (design/pouch/DESIGN.md): the ポーチ and the 8-yen market. Off (POUCH=off) for everyone but a tester
 * who turned on their own 〔ポーチ〕; every write here refuses with POUCH_OFF otherwise.
 */
@Controller('pouch')
@UseGuards(AuthGuard)
export class PouchController {
  constructor(
    private readonly pouch: PouchService,
    private readonly db: Database,
  ) {}

  /** the pouch: what is in it, 売上 (private), the last moves */
  @Get()
  view(@UserId() userId: string) {
    return this.pouch.view(userId);
  }

  /** testers only: a gem's worth with no money */
  @Post('test-charge')
  @HttpCode(200)
  testCharge(@UserId() userId: string, @Body() body: unknown) {
    return this.pouch.testCharge(userId, parseBody(PouchTestChargeBody, body).gem);
  }

  /** testers only, until the real 「保護者の同意」 flow exists (client 2026-12-13): set or clear one's own guardian consent */
  @Post('test-guardian')
  @HttpCode(200)
  testGuardian(@UserId() userId: string, @Body() body: unknown) {
    return this.pouch.testGuardian(userId, parseBody(PouchGuardianBody, body).on);
  }

  /** 〔8円で観る〕
  @Post('buy')
  @HttpCode(200)
  buy(@UserId() userId: string, @Body() body: unknown) {
    const b = parseBody(PouchBuyBody, body);
    return this.pouch.buy(userId, b.kind, b.workId, { confirm: b.confirm });
  }

  /** the maker: on sale (8 yen) / free */
  @Put('price')
  price(@UserId() userId: string, @Body() body: unknown) {
    const b = parseBody(PouchPriceBody, body);
    return this.pouch.setPrice(userId, b.kind, b.workId, b.paid);
  }

  /** of `ids` (comma separated), the ones this member may play in full */
  @Get('owned')
  async owned(@UserId() userId: string, @Query('kind') kind: string, @Query('ids') ids: string) {
    if (!(PLANET_WORK_KINDS as readonly string[]).includes(kind)) throw apiError(HttpStatus.BAD_REQUEST, 'BAD_KIND', 'kind');
    const list = (ids ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter((x) => /^[0-9a-f-]{36}$/i.test(x))
      .slice(0, 100);
    return { ids: await this.pouch.owned(userId, kind as PlanetWorkKind, list) };
  }

  /** the maker's PRIVATE 売上 page */
  @Get('sales')
  sales(@UserId() userId: string) {
    return this.pouch.sales(userId);
  }

  /** a tester's own 〔ポーチ〕 switch (kept as sys.pouch, read by the app from me.story) */
  @Post('tester')
  @HttpCode(200)
  async tester(@UserId() userId: string, @Body() body: unknown): Promise<Me> {
    const { on } = parseBody(TesterPouchBody, body);
    const [u] = await this.db.write.select().from(users).where(eq(users.id, userId));
    if (!u || !isTester(u)) throw apiError(HttpStatus.FORBIDDEN, 'NOT_TESTER', 'testers only');
    const j = { ...((u.onboardingJson ?? {}) as Record<string, string>) };
    if (on) j[POUCH_SWITCH_KEY] = '1';
    else delete j[POUCH_SWITCH_KEY];
    const [nu] = await this.db.write.update(users).set({ onboardingJson: j, updatedAt: new Date() }).where(eq(users.id, userId)).returning();
    return toMe(nu);
  }
}
