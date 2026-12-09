import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Ip, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { assertAdmin } from '../admin/admin.guard';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import { AppConfig, CONFIG } from '../config';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { RoomIdParam, RoomsService, SaveRoomBody } from './rooms.service';
import { PushTalkBody, TalkIdParam, TalksService } from './talks.service';

const day = (d = new Date()) => d.toISOString().slice(0, 10);

/**
 * Client 2026-12-09 (「ロビーと魔法の部屋」): the magic rooms' bookmarks — GET /moon/rooms, PUT /moon/rooms/:id (create or
 * update; marks only move forward), DELETE /moon/rooms/:id — and {bati}'s talks kept 88 days for every device of the
 * account — GET /moon/talks, GET /moon/talks/:id, POST /moon/talks/:id (a page of messages, idempotent by id),
 * DELETE /moon/talks/:id. Signed-in members only, each their own (docs/privacy/room-bookmarks.md).
 */
@Controller('moon')
@UseGuards(AuthGuard)
export class RoomsController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly talks: TalksService,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  @Get('rooms')
  async list(@UserId() userId: string) {
    await rateLimit(this.kv, `rooms-list:${userId}`, 240, 3600);
    return this.rooms.list(userId);
  }

  @Put('rooms/:id')
  async save(@UserId() userId: string, @Param('id') id: string, @Body() body: unknown) {
    const rid = parseBody(RoomIdParam, id);
    await rateLimit(this.kv, `rooms-save:${userId}`, 600, 3600);
    return this.rooms.save(userId, rid, parseBody(SaveRoomBody, body));
  }

  @Delete('rooms/:id')
  async remove(@UserId() userId: string, @Param('id') id: string) {
    const rid = parseBody(RoomIdParam, id);
    await rateLimit(this.kv, `rooms-save:${userId}`, 600, 3600);
    // the room's talk goes with it
    await this.talks.remove(userId, rid);
    return this.rooms.remove(userId, rid);
  }

  @Get('talks')
  async talkList(@UserId() userId: string) {
    await rateLimit(this.kv, `talks-read:${userId}`, 600, 3600);
    return this.talks.list(userId);
  }

  @Get('talks/:id')
  async talkMessages(@UserId() userId: string, @Param('id') id: string) {
    const tid = parseBody(TalkIdParam, id);
    await rateLimit(this.kv, `talks-read:${userId}`, 600, 3600);
    return this.talks.messages(userId, tid);
  }

  @Post('talks/:id')
  @HttpCode(200)
  async talkPush(@UserId() userId: string, @Param('id') id: string, @Body() body: unknown) {
    const tid = parseBody(TalkIdParam, id);
    const b = parseBody(PushTalkBody, body);
    await rateLimit(this.kv, `talks-push:${userId}`, 600, 3600);
    const counted = await this.kv.incr(`talks-day:${userId}:${day()}`, 2 * 86400);
    return this.talks.push(userId, tid, b, counted);
  }

  @Delete('talks/:id')
  async talkRemove(@UserId() userId: string, @Param('id') id: string) {
    const tid = parseBody(TalkIdParam, id);
    await rateLimit(this.kv, `talks-push:${userId}`, 600, 3600);
    return this.talks.remove(userId, tid);
  }
}

/**
 * The daily purge of {bati}'s talks older than 88 days (admin token; called by .github/workflows/bati-talks-purge.yml):
 *   POST /admin/bati-talks/purge?limit=5000 → { removed } — run again while removed === limit.
 */
@Controller('admin')
export class BatiTalksPurgeController {
  constructor(
    private readonly talks: TalksService,
    @Inject(CONFIG) private readonly cfg: AppConfig,
    @Inject(KV) private readonly kv: KvStore,
  ) {}

  @Post('bati-talks/purge')
  @HttpCode(200)
  async purge(@Headers('x-admin-token') token: string | undefined, @Ip() ip: string, @Query('limit') limit?: string) {
    await rateLimit(this.kv, `admin:${ip}`, 120, 600);
    assertAdmin(this.cfg, token);
    return this.talks.purge(Math.max(1, Math.min(20000, Number(limit) || 5000)));
  }
}
