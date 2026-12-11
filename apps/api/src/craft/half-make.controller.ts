import { Body, Controller, HttpCode, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { HalfCraftMakeBody, HalfGameMakeBody } from '@obolo/shared';
import type { Request } from 'express';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { HalfMakeService } from './half-make.service';

/** 半月編 H5 (HALF-S008 / HALF-S009): the 中級 game and craft — paid with the member's 〔使う〕, made once each */
@Controller('me/half/make')
@UseGuards(AuthGuard)
export class HalfMakeController {
  constructor(
    private readonly make: HalfMakeService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  @Post('game')
  @HttpCode(200)
  async game(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `half-make:${userId}`, 10, 600);
    return this.make.game(userId, parseBody(HalfGameMakeBody, body));
  }

  @Post('craft')
  @HttpCode(200)
  async craft(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `half-make:${userId}`, 10, 600);
    return this.make.craft(userId, parseBody(HalfCraftMakeBody, body), `${req.protocol}://${req.get('host') ?? ''}`);
  }
}
