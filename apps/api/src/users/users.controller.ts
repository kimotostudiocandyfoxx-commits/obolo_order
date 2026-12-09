import { z } from 'zod';
import { Body, Controller, Get, Headers, HttpCode, Inject, NotFoundException, Optional, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { AdvanceJourneyBody, AtelierLayout, ConsentBody, CompleteJourneyDayBody, CompleteLap2Body, AdminJumpBody, MEMBERS_DAYS, UpdateProfileBody } from '@obolo/shared';
import { AppConfig, CONFIG } from '../config';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { parseBody } from '../common/validate';
import { OrderPassService } from '../billing/order-pass.service';
import { LookService } from '../look/look.service';
import { LineVoiceService } from '../voice/line-voice.service';
import { MvPosesService } from '../look/mv-poses.service';
import { UsersService } from './users.service';

/** SYS-S002's flags (short keys, short values) */
const DjBoothBody = z.object({
  mode: z.enum(['easy', 'normal', 'pro']),
  done: z.array(z.number().int().min(1).max(9)).max(9),
  stars: z.record(z.string().regex(/^[a-z0-9]{1,16}$/i), z.number().int().min(1).max(3)).optional(),
  asked: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});
const SysStoryBody = z.object({ answers: z.record(z.string().regex(/^[a-z_]{1,40}$/), z.string().max(40)).refine((a) => Object.keys(a).length <= 10) });

@Controller('me')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(
    private readonly users: UsersService,
    @Inject(CONFIG) private readonly cfg: AppConfig,
    /** client 2026-11-25: the first look confirmed (and its full profileLook taken) when day 2 is finished */
    @Optional() private readonly look?: LookService,
    /** client 2026-11-29: an Order pass's months whose day has come are granted when the member opens the app */
    @Optional() private readonly passes?: OrderPassService,
    /** M-R357: a new name or reading — all of the member's {name} lines are voiced again in the background */
    @Optional() private readonly lineVoices?: LineVoiceService,
    /** client 2026-12-03: the hands of the MV's pose cut-outs (the pompoms) */
    @Optional() private readonly mvPoses?: MvPosesService,
  ) {}

  @Get()
  async me(@UserId() userId: string) {
    await this.passes?.catchUp(userId).catch(() => 0);
    return this.users.getMe(userId);
  }

  /** M-R352 (D04-S007): the one who invited you, as they walk across the Moon plaza — their name and space look */
  @Get('inviter')
  inviter(@UserId() userId: string) {
    return this.users.inviter(userId);
  }

  /**
   * client 2026-12-03 (the Saturn MV's pompoms): the hands of your pose cut-outs and your inviter's that were made before
   * hands were looked for — found now (once each; nothing more is spent on a second call). Returns the counts looked at.
   */
  @Post('mv-hands')
  @HttpCode(200)
  async mvHands(@UserId() userId: string) {
    if (!this.mvPoses) return { me: 0, inviter: 0 };
    const me = await this.mvPoses.fillHands(userId).catch(() => 0);
    const by = await this.users.inviterId(userId).catch(() => null);
    const inviter = by ? await this.mvPoses.fillHands(by).catch(() => 0) : 0;
    return { me, inviter };
  }

  @Patch()
  async update(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    const b = parseBody(UpdateProfileBody, body);
    const me = await this.users.updateMe(userId, b);
    // M-R357: the name given on day 1 (on Earth) or changed in the profile, or its reading: every {name} line of the
    // journey is queued now, in the background (lines already made for this name are skipped)
    if (b.displayName !== undefined || b.nameReading !== undefined)
      void this.lineVoices?.queueAllNameLines(userId, `${req.protocol}://${req.get('host')}`).catch(() => 0);
    return me;
  }

  /** M-R247 / M-R252: the start-of-app agreement (terms, privacy, photos and voice), with the start screen's branch and birth year */
  @Post('consent')
  @HttpCode(200)
  consent(@UserId() userId: string, @Body() body: unknown) {
    const b = parseBody(ConsentBody, body);
    return this.users.consent(userId, b.version, b.guardian ?? false, { media: b.media, birthYear: b.birthYear });
  }

  /** Uranus: your atelier (second journey, from ORDER) */
  @Get('atelier')
  atelier(@UserId() userId: string) {
    return this.users.getAtelier(userId);
  }

  @Put('atelier')
  saveAtelier(@UserId() userId: string, @Body() body: unknown) {
    return this.users.saveAtelier(userId, parseBody(AtelierLayout, body));
  }

  /** client 2026-12-09: the Moon DJ booth's mode and finished lessons, per member */
  @Get('dj-booth')
  djBooth(@UserId() userId: string) {
    return this.users.getDjBooth(userId);
  }

  @Put('dj-booth')
  saveDjBooth(@UserId() userId: string, @Body() body: unknown) {
    return this.users.saveDjBooth(userId, parseBody(DjBoothBody, body));
  }

  @Post('journey/complete')
  @HttpCode(200)
  async completeDay(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    const b = parseBody(CompleteJourneyDayBody, body);
    const me = await this.users.completeJourneyDay(userId, b);
    // client 2026-11-25: the night of day 2 confirms the profile look — its full price from the gem (once per member)
    if (b.day !== 2 || !this.look) return me;
    return (await this.look.confirmFirstLook(userId, `${req.protocol}://${req.get('host')}`)).me;
  }

  /** SYS-S002 from the settings (becoming Obolo Order early): its flags, kept as sys.<key> */
  @Post('story/sys')
  @HttpCode(200)
  saveSysStory(@UserId() userId: string, @Body() body: unknown) {
    return this.users.saveSysStory(userId, parseBody(SysStoryBody, body).answers);
  }

  /** the second journey: a chapter finished (shared/lap2.ts) */
  @Post('lap2/complete')
  @HttpCode(200)
  completeLap2(@UserId() userId: string, @Body() body: unknown) {
    return this.users.completeLap2(userId, parseBody(CompleteLap2Body, body));
  }

  /** Operator testing from /lab: needs the admin token (404 otherwise). */
  @Post('journey/jump')
  @HttpCode(200)
  jump(@UserId() userId: string, @Body() body: unknown, @Headers('x-admin-token') token?: string) {
    const expected = this.cfg.ADMIN_TOKEN;
    const ok = !!expected && !!token && token.length === expected.length && timingSafeEqual(Buffer.from(token), Buffer.from(expected));
    if (!ok) throw new NotFoundException();
    const { day } = parseBody(AdminJumpBody, body);
    // 1–10: that journey day from its start; 'm1'〜'm3': a members' day (天王星・冥王星・海王星), the wait before it over
    if (typeof day === 'string') return this.users.jumpMembersDay(userId, MEMBERS_DAYS.indexOf(day) + 1 as 1 | 2 | 3);
    return this.users.jumpJourney(userId, day);
  }

  @Post('journey/advance')
  @HttpCode(200)
  advance(@UserId() userId: string, @Body() body: unknown) {
    return this.users.advanceJourney(userId, parseBody(AdvanceJourneyBody, body ?? {}).skip);
  }
}
