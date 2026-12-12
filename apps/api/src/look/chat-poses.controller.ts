import { Body, Controller, Get, HttpCode, Inject, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { rateLimit } from '../common/rate-limit';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { ChatPosesService } from './chat-poses.service';

const origin = (req: Request) => `${req.protocol}://${req.get('host')}`;

/** client 2026-12-13: the chat's 演出 styles (アニメ / 神々しい / バトル漫画) and their poses — ChatPosesService */
@Controller('me')
@UseGuards(AuthGuard)
export class ChatPosesController {
  constructor(
    private readonly poses: ChatPosesService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  /** body { ids: string[] } → { people: { [id]: { style, poses: { 1?: url, 2?: url, 3?: url } } } } (never paints) */
  @Post('chat-poses')
  @HttpCode(200)
  async ask(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `chat-poses:${userId}`, 30, 60);
    return this.poses.ask(userId, ((body ?? {}) as { ids?: unknown }).ids);
  }

  @Get('chat-style')
  state(@UserId() userId: string) {
    return this.poses.state(userId);
  }

  /** body { style: 'anime' | 'divine' | 'manga' } (a style bought, or アニメ) */
  @Put('chat-style')
  async choose(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `chat-style:${userId}`, 30, 60);
    return this.poses.choose(userId, ((body ?? {}) as { style?: unknown }).style);
  }

  /** body { style: 'divine' | 'manga' } — charged the style's price, its poses painted */
  @Post('chat-style/buy')
  @HttpCode(200)
  async buy(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `chat-style-buy:${userId}`, 5, 60);
    return this.poses.buy(userId, ((body ?? {}) as { style?: unknown }).style, origin(req));
  }

  /** body { style } — the poses painted again (free after a give-up, the paintings' cost after a new look) */
  @Post('chat-style/repaint')
  @HttpCode(200)
  async repaint(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `chat-style-buy:${userId}`, 5, 60);
    return this.poses.repaint(userId, ((body ?? {}) as { style?: unknown }).style, origin(req));
  }
}
