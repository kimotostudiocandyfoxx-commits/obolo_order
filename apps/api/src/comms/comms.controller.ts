import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { FollowBody, ReportBody, SendDmBody } from '@obolo/shared';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { CommsService } from './comms.service';

/** Mail between ダチ (members; Bluena 〔通信〕). The phone went with the Earth contact room (M-R408). See docs/earth-comms.md. */
@Controller('comms')
@UseGuards(AuthGuard)
export class CommsController {
  constructor(
    private readonly comms: CommsService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  @Get('status')
  status(@UserId() userId: string) {
    return this.comms.status(userId);
  }

  @Get('find')
  find(@UserId() userId: string, @Query('handle') handle?: string) {
    return this.comms.find(userId, (handle ?? '').slice(0, 40)).then((person) => ({ person }));
  }

  @Post('follow/:id')
  @HttpCode(200)
  async follow(@UserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: unknown) {
    await rateLimit(this.kv, `comms-follow:${userId}`, 60, 600);
    return this.comms.follow(userId, id, parseBody(FollowBody, body).on);
  }

  @Post('block/:id')
  @HttpCode(200)
  block(@UserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: unknown) {
    return this.comms.block(userId, id, parseBody(FollowBody, body).on);
  }

  @Get('blocked')
  blocked(@UserId() userId: string) {
    return this.comms.blocked(userId);
  }

  @Post('report')
  @HttpCode(200)
  async report(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `report:${userId}`, 20, 3600);
    return this.comms.report(userId, parseBody(ReportBody, body));
  }

  @Get('contacts')
  contacts(@UserId() userId: string) {
    return this.comms.contacts(userId);
  }

  @Get('messages/:peer')
  messages(@UserId() userId: string, @Param('peer', new ParseUUIDPipe()) peer: string, @Query('after') after?: string) {
    return this.comms.messages(userId, peer, after && !Number.isNaN(Date.parse(after)) ? after : undefined);
  }

  @Post('messages/:peer')
  async send(@UserId() userId: string, @Param('peer', new ParseUUIDPipe()) peer: string, @Body() body: unknown) {
    await rateLimit(this.kv, `dm:${userId}`, 60, 600);
    return this.comms.send(userId, peer, parseBody(SendDmBody, body));
  }

  @Post('messages/:peer/read')
  @HttpCode(200)
  read(@UserId() userId: string, @Param('peer', new ParseUUIDPipe()) peer: string) {
    return this.comms.markRead(userId, peer);
  }

  @Post('firebase-token')
  @HttpCode(200)
  firebaseToken(@UserId() userId: string) {
    return this.comms.firebaseToken(userId);
  }
}
