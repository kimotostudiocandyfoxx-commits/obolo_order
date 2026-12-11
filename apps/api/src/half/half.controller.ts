import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { HalfBornBody, HalfLearnParams, HalfResumeBody } from '@obolo/shared';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { parseBody } from '../common/validate';
import { HalfService } from './half.service';

/** 半月編 (story P06, shared/halfMoon.ts): the member's rank, step and the 88-minute clock */
@Controller('me/half')
@UseGuards(AuthGuard)
export class HalfController {
  constructor(private readonly half: HalfService) {}

  @Get()
  get(@UserId() userId: string) {
    return this.half.get(userId);
  }

  /** HALF-S001: the egg chosen, {bati2} born */
  @Post('born')
  @HttpCode(200)
  born(@UserId() userId: string, @Body() body: unknown) {
    return this.half.born(userId, parseBody(HalfBornBody, body));
  }

  /** a 中級 magic learned (1 = voice … 8 = craft) — the server checks the order and the 88 minutes */
  @Post('learned/:n')
  @HttpCode(200)
  learned(@UserId() userId: string, @Param() params: unknown) {
    return this.half.learned(userId, parseBody(HalfLearnParams, params).n);
  }

  @Post('resume')
  @HttpCode(200)
  resume(@UserId() userId: string, @Body() body: unknown) {
    return this.half.resume(userId, parseBody(HalfResumeBody, body).scene);
  }

  /** the review page: the wait over now (testers only) */
  @Post('skip-wait')
  @HttpCode(200)
  skipWait(@UserId() userId: string) {
    return this.half.skipWait(userId);
  }
}
