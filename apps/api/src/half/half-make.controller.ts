import { Body, Controller, HttpCode, Inject, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { HalfArtBody, HalfBookBody, HalfBookPageBody, HalfAnimateBody, HalfCutsBody, HalfMovieBody } from '@obolo/shared';
import type { Request } from 'express';
import { z } from 'zod';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { HalfMakeService } from './half-make.service';

const origin = (req: Request) => `${req.protocol}://${req.get('host')}`;
/** {bati2}'s picture rides along with the art (one of the member's own files; the service reads only those) */
const ArtWithBati2 = HalfArtBody.and(z.object({ bati2Image: z.string().url().max(600).nullish() }));

/**
 * 半月編 H2 (story P06): the tutorial's 中級 art, movie and book — each made once while its step is open, charged as
 * usual (HalfMakeService, HALF_MANA). The step itself is learned with POST /me/half/learned/:n once the work is made.
 */
@Controller('me/half')
@UseGuards(AuthGuard)
export class HalfMakeController {
  constructor(
    private readonly make: HalfMakeService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  /** HALF-S003: the place and the angle → one Sunburst picture */
  @Post('art')
  @HttpCode(200)
  async art(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `half-make:${userId}`, 12, 3600);
    return this.make.art(userId, parseBody(ArtWithBati2, body), origin(req));
  }

  /** HALF-S005: the 中級 song's MV the usual way (a background job) */
  @Post('movie')
  @HttpCode(202)
  async movie(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `half-make:${userId}`, 12, 3600);
    return this.make.movie(userId, parseBody(HalfMovieBody, body).songId, origin(req));
  }

  /** HALF-S005: one or two cuts again at the 中級 quality, each with its angle (a background job) */
  @Post('movie/:id/cuts')
  @HttpCode(202)
  async cuts(@UserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `half-make:${userId}`, 12, 3600);
    return this.make.cuts(userId, id, parseBody(HalfCutsBody, body), origin(req));
  }

  /** M-D001: the 中級ムービー魔法 — the painted cut turned into real film (a background job) */
  @Post('movie/:id/animate')
  @HttpCode(202)
  async animate(@UserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `half-make:${userId}`, 12, 3600);
    return this.make.animate(userId, id, parseBody(HalfAnimateBody, body), origin(req));
  }

  /** HALF-S007: the manga pages added before or after the MV */
  @Post('book')
  @HttpCode(200)
  async book(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `half-make:${userId}`, 12, 3600);
    return this.make.book(userId, parseBody(HalfBookBody, body), origin(req));
  }

  /** HALF-S007 〔1ページだけ中級にする〕 */
  @Post('book/page')
  @HttpCode(200)
  async bookPage(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `half-make:${userId}`, 12, 3600);
    return this.make.bookPage(userId, parseBody(HalfBookPageBody, body).prompt, origin(req));
  }
}
