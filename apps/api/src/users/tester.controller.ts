import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { TesterBatiAcBody, TesterAcPersonaBody, TesterChapterBody, TesterJumpBody } from '@obolo/shared';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { parseBody } from '../common/validate';
import { TesterService } from './tester.service';

const origin = (req: Request) => `${req.protocol}://${req.get('host')}`;

/**
 * The tester entrance (docs/本番の状態.md): login required, and only accounts on the server's allowlist
 * (TESTER_EMAILS / TESTER_ACCOUNT_IDS) — 403 for everyone else. The web's TesterBar calls these.
 */
@Controller('me/tester')
@UseGuards(AuthGuard)
export class TesterController {
  constructor(private readonly tester: TesterService) {}

  /** 〔全部ひらく〕: every Moon atelier kind, {bati}, Bluena, the ダチ */
  @Post('unlock-all')
  @HttpCode(200)
  unlockAll(@UserId() userId: string, @Req() req: Request) {
    return this.tester.unlockAll(userId, origin(req));
  }

  /** 〔マナ +88〕 */
  @Post('mana')
  @HttpCode(200)
  mana(@UserId() userId: string) {
    return this.tester.mana(userId);
  }

  /** 〔ペルソナを作り直す〕 */
  @Post('look-again')
  @HttpCode(200)
  lookAgain(@UserId() userId: string) {
    return this.tester.lookAgain(userId);
  }

  /** 〔N日目〕 / 〔会員N〕: { day: 1..8 | 'm1' | 'm2' | 'm3' } */
  @Post('jump')
  @HttpCode(200)
  async jump(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    // who first (a non-tester gets 403 whatever the body), then the body
    await this.tester.guard(userId);
    return this.tester.jump(userId, parseBody(TesterJumpBody, body).day, origin(req));
  }

  /** 〔N章〕 / 〔コスモス後〕: { chapter: 1..16 | 'cosmos' } — shared/chapters.ts */
  @Post('chapter')
  @HttpCode(200)
  async chapter(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await this.tester.guard(userId);
    return this.tester.chapter(userId, parseBody(TesterChapterBody, body).chapter, origin(req));
  }

  /** 〔バティを新しい絵で〕: { on } — this tester's own {bati} / {bati2} births in the AC world touch */
  @Post('bati-ac')
  @HttpCode(200)
  async batiAc(@UserId() userId: string, @Body() body: unknown) {
    await this.tester.guard(userId);
    return this.tester.batiAc(userId, parseBody(TesterBatiAcBody, body).on);
  }

  /** client 2026-12-13 〔新しいペルソナ〕: { on } — this tester's own persona v7 at the Day 2 profile step */
  @Post('persona7')
  @HttpCode(200)
  async persona7(@UserId() userId: string, @Body() body: unknown) {
    await this.tester.guard(userId);
    return this.tester.persona7(userId, parseBody(TesterBatiAcBody, body).on);
  }

  /** client 2026-12-14 〔声のバンク〕: { on } — chat read aloud in our stock voices (shared bankVoice.ts) */
  @Post('bank-voice')
  @HttpCode(200)
  async bankVoice(@UserId() userId: string, @Body() body: unknown) {
    await this.tester.guard(userId);
    return this.tester.bankVoice(userId, parseBody(TesterBatiAcBody, body).on);
  }

  /** client 2026-12-14 〔8タイプ〕: { on } — the 16 persona types instead of the start look (KIMORIN's hood) */
  @Post('p7-types')
  @HttpCode(200)
  async p7Types(@UserId() userId: string, @Body() body: unknown) {
    await this.tester.guard(userId);
    return this.tester.p7Types(userId, parseBody(TesterBatiAcBody, body).on);
  }

  /** client 2026-12-12 〔ACペルソナ〕: { on, again? } — this tester's own AC persona (painted for the look worn now) */
  @Post('ac-persona')
  @HttpCode(200)
  async acPersona(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await this.tester.guard(userId);
    const b = parseBody(TesterAcPersonaBody, body);
    return this.tester.acPersona(userId, b.on, !!b.again, origin(req));
  }

  /** 〔次の日へ〕: the next day now */
  @Post('next')
  @HttpCode(200)
  next(@UserId() userId: string, @Req() req: Request) {
    return this.tester.next(userId, origin(req));
  }

  /** 〔最初から〕: back to before day 1 (the account and the login stay) */
  @Post('reset')
  @HttpCode(200)
  reset(@UserId() userId: string) {
    return this.tester.reset(userId);
  }
}
