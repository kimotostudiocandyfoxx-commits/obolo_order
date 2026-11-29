import { Body, Controller, Get, Headers, HttpCode, Inject, Ip, NotFoundException, Optional, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AcceptInviteBody, AdminCreateInviteBody, ConfirmInviteGiftBody, CreateInviteBody, INVITE_CODE_RE } from '@obolo/shared';
import { timingSafeEqual } from 'node:crypto';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { AppConfig, CONFIG } from '../config';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { LineVoiceService } from '../voice/line-voice.service';
import { InvitesService } from './invites.service';

function checkCode(code: string) {
  if (!INVITE_CODE_RE.test(code)) throw new NotFoundException();
  return code;
}

@Controller()
export class InvitesController {
  constructor(
    private readonly invites: InvitesService,
    @Inject(KV) private readonly kv: KvStore,
    @Inject(CONFIG) private readonly cfg: AppConfig,
    /** M-R357: the name just given — all of the new member's {name} lines are voiced in the background */
    @Optional() private readonly lineVoices?: LineVoiceService,
  ) {}

  @Get('invites/:code')
  async get(@Param('code') code: string, @Ip() ip: string) {
    await rateLimit(this.kv, `invite-get:${ip}`, 60, 600);
    return this.invites.get(checkCode(code));
  }

  @Post('invites/:code/accept')
  @HttpCode(200)
  async accept(@Param('code') code: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request) {
    const { displayName, birthYear, nameReading } = parseBody(AcceptInviteBody, body);
    await rateLimit(this.kv, `invite-accept:${ip}`, 20, 3600);
    const r = await this.invites.accept(checkCode(code), displayName, birthYear, nameReading);
    // M-R357: right after the day-1 name is given, every {name} line of the journey (days 1–11) is queued now, in the
    // background — OBOLON's 「{name}、、、か。」 comes through POST /voice/lines/now as before
    void this.lineVoices?.queueAllNameLines(r.user.id, `${req.protocol}://${req.get('host')}`).catch(() => 0);
    return r;
  }

  @Get('invites')
  @UseGuards(AuthGuard)
  mine(@UserId() userId: string) {
    return this.invites.listMine(userId);
  }

  @Post('invites')
  @UseGuards(AuthGuard)
  create(@UserId() userId: string, @Body() body: unknown) {
    const b = parseBody(CreateInviteBody, body);
    return this.invites.createByMember(userId, b.email, b.message, b.voiceMediaId ? { mediaId: b.voiceMediaId, seconds: b.voiceSeconds ?? null } : undefined, b.pay);
  }

  /** M-R355: Embedded Checkout completed for an invitation's gift: the invitation becomes usable (once) */
  @Post('invites/gift/confirm')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  confirmGift(@UserId() userId: string, @Body() body: unknown) {
    return this.invites.confirmGift(userId, parseBody(ConfirmInviteGiftBody, body).sessionId);
  }

  /** M-R355: take back an unused invitation; a paid gift comes back as 88 mana */
  @Post('invites/:code/cancel')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  cancel(@UserId() userId: string, @Param('code') code: string) {
    return this.invites.cancel(userId, checkCode(code));
  }

  /** Operator endpoint to issue the first invitations. Disabled unless ADMIN_TOKEN is set. */
  @Post('admin/invites')
  async adminCreate(@Headers('x-admin-token') token: string | undefined, @Body() body: unknown, @Ip() ip: string) {
    await rateLimit(this.kv, `admin:${ip}`, 30, 600);
    const expected = this.cfg.ADMIN_TOKEN;
    const ok =
      !!expected && !!token && token.length === expected.length && timingSafeEqual(Buffer.from(token), Buffer.from(expected));
    if (!ok) throw new NotFoundException();
    const { email, inviterName, message } = parseBody(AdminCreateInviteBody, body);
    return this.invites.createByAdmin(email, inviterName, message);
  }
}
