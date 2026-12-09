import { Body, Controller, Get, HttpCode, Inject, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { AccountService } from './account.service';

/** the second step of 〔アカウントをけす〕: the member types (or taps) this word — a slip of the finger never deletes */
export const DELETE_WORD = 'けす';
export const DeleteAccountBody = z.object({ confirm: z.literal(DELETE_WORD) });

/**
 * client 2026-12-09: 〔データをうけとる〕 and 〔アカウントをけす〕 on the settings screen. Signed-in member only, their
 * own account only. Export at most 3 times a day; deletion tried at most 3 times an hour.
 */
@Controller('me')
@UseGuards(AuthGuard)
export class AccountController {
  constructor(
    private readonly account: AccountService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  @Get('export')
  async exportData(@UserId() userId: string, @Res({ passthrough: true }) res: Response) {
    await rateLimit(this.kv, `export:${userId}`, 3, 86400);
    const data = await this.account.exportData(userId);
    res.setHeader('Content-Disposition', `attachment; filename="obolo-data-${data.exportedAt.slice(0, 10)}.json"`);
    res.setHeader('Cache-Control', 'no-store');
    return data;
  }

  @Post('delete')
  @HttpCode(200)
  async deleteAccount(@UserId() userId: string, @Body() body: unknown) {
    parseBody(DeleteAccountBody, body);
    await rateLimit(this.kv, `delete-account:${userId}`, 3, 3600);
    return this.account.deleteAccount(userId);
  }
}
