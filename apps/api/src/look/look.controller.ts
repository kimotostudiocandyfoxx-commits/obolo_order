import { Body, Controller, Delete, Get, Headers, HttpCode, HttpStatus, Inject, Optional, Post, Req, Res, UseGuards } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { HalfBati2Body, HalfBati2NameBody, HalfBati2PickBody, BatiForgetBody, BatiMemoryBody, BatiRoleBody, BatiEggBody, BatiIdBody, BatiPickBody, BatiNameBody, BatiNewHatchBody, BatiSpeechBody, BatiRestyleBody, BatiRestyleChooseBody, ChooseLookBody, LookBaseBody, LookGachaBody, LookRestoreBody, LookStepBody, LookWhoBody, ChoosePuniPicBody, NeoLookBody, PuniPicBody, RefineLookBody, StickerArtBody, P7WearBody } from '@obolo/shared';
import type { Request, Response } from 'express';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import { apiError } from '../common/errors';
import { AppConfig, CONFIG } from '../config';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { lookEndpointGone } from './lock';
import { LookService } from './look.service';
import { BatiMemoryService } from './memory.service';
import { LookStepsService } from './steps.service';
import { Persona7Service } from './persona7.service';

const origin = (req: Request) => `${req.protocol}://${req.get('host')}`;

@Controller('me')
@UseGuards(AuthGuard)
export class LookController {
  constructor(
    private readonly look: LookService,
    private readonly memory: BatiMemoryService,
    private readonly steps: LookStepsService,
    @Inject(KV) private readonly kv: KvStore,
    @Inject(CONFIG) private readonly cfg: AppConfig,
    /** client 2026-12-13: persona v7 */
    @Optional() private readonly p7?: Persona7Service,
  ) {}

  /** The operator's admin token lifts the try limits (for testing the generation). */
  private admin(token?: string) {
    const expected = this.cfg.ADMIN_TOKEN;
    return !!expected && !!token && token.length === expected.length && timingSafeEqual(Buffer.from(token), Buffer.from(expected));
  }

  @Post('look/candidates')
  @HttpCode(200)
  async candidates(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    await rateLimit(this.kv, `look:${userId}`, 4, 60);
    return this.look.candidates(userId, parseBody(NeoLookBody, body), origin(req), this.admin(token));
  }

  @Post('look/refine')
  @HttpCode(200)
  async refine(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    await rateLimit(this.kv, `look:${userId}`, 6, 60);
    return this.look.refine(userId, parseBody(RefineLookBody, body), origin(req), this.admin(token));
  }

  // client 2026-11-27 (story M-R334): a look changed step by step — {bati}'s 進化 and one's own 変身 (LookStepsService)
  @Get('look/steps')
  stepsInfo(@UserId() userId: string) {
    return this.steps.info(userId);
  }

  @Post('look/steps')
  @HttpCode(200)
  async stepLook(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    await rateLimit(this.kv, `look-step:${userId}`, 6, 60);
    return this.steps.step(userId, parseBody(LookStepBody, body), origin(req), this.admin(token));
  }

  /** client 2026-12-08: which generation the gacha paints ({ gen }); v3 asks for the animal before the planet */
  @Get('look/steps/gacha/gen')
  async gachaGen(@UserId() userId: string) {
    return { gen: await this.steps.gachaGenOf(userId) };
  }

  /** client 2026-12-01: one pull of the own-look planet gacha (D03-S004) — the planet's 8 looks, all at the end */
  @Post('look/steps/gacha')
  @HttpCode(200)
  async gacha(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    await rateLimit(this.kv, `look-gacha:${userId}`, 4, 60);
    return this.steps.gacha(userId, parseBody(LookGachaBody, body), origin(req), this.admin(token));
  }

  /** client 2026-12-01: one of the chosen planet's 8 looks as made (after a pull that could not be made): { archetype } */
  @Post('look/steps/gacha/preset')
  @HttpCode(200)
  async gachaPreset(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    const archetype = typeof (body as { archetype?: unknown })?.archetype === 'string' ? (body as { archetype: string }).archetype.slice(0, 64) : '';
    return this.steps.preset(userId, archetype, origin(req));
  }

  /**
   * The same pull written as it comes (Server-Sent Events; client 2026-12-01: the screen shows each look as it is ready):
   * `event: look` with one LookGachaCandidate as soon as it is painted, cut and stored, then `event: done` with the
   * LookGachaResult, or `event: error` with { code, message, status }. A comment line every 15 s keeps the line open.
   */
  @Post('look/steps/gacha/stream')
  async gachaStream(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Res() res: Response, @Headers('x-admin-token') token?: string) {
    const b = parseBody(LookGachaBody, body);
    await rateLimit(this.kv, `look-gacha:${userId}`, 4, 60);
    res.status(200);
    res.setHeader('content-type', 'text/event-stream; charset=utf-8');
    res.setHeader('cache-control', 'no-cache, no-transform');
    res.setHeader('x-accel-buffering', 'no');
    res.flushHeaders();
    let open = true;
    res.on('close', () => (open = false));
    const send = (event: string, data: unknown) => {
      if (open) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const beat = setInterval(() => open && res.write(': painting\n\n'), 15_000);
    try {
      const out = await this.steps.gacha(userId, b, origin(req), this.admin(token), (c) => send('look', c));
      send('done', out);
    } catch (err) {
      const e = err as { getStatus?: () => number; getResponse?: () => { error?: { code?: string; message?: string } } };
      const r = e.getResponse?.()?.error;
      send('error', { code: r?.code ?? 'LOOK_STEP_FAILED', message: r?.message ?? '', status: e.getStatus?.() ?? 502 });
    } finally {
      clearInterval(beat);
      res.end();
    }
  }

  /** client 2026-12-13 (persona v7): the personas made so far and the one worn */
  @Get('look/p7')
  p7Made(@UserId() userId: string) {
    if (!this.p7) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Not here');
    return this.p7.made(userId);
  }

  /**
   * client 2026-12-13 (persona v7) 決定 / a later free switch: the persona dressed (accent, face item painted in once,
   * the flying pose), made the member's look (the round's base, decided), its AC persona record written
   */
  @Post('look/p7/wear')
  @HttpCode(200)
  async p7Wear(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    const b = parseBody(P7WearBody, body);
    if (!this.p7) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Not here');
    await rateLimit(this.kv, `look-p7:${userId}`, 6, 60);
    const rec = await this.p7.record(userId);
    const bodyId = b.body ?? Object.entries(rec?.ids ?? {}).find(([, id]) => id === b.id)?.[0];
    if (!bodyId) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'That persona is not made');
    const photo = b.photo ? { data: Buffer.from(b.photo.data, 'base64'), mime: b.photo.mime } : null;
    const worn = await this.p7.wear(userId, origin(req), { body: bodyId, accent: b.accent, face: b.face ?? null, photo });
    await this.steps.base(userId, worn.stand.id);
    const fixed = await this.steps.fix(userId, 'self', origin(req), this.admin(token));
    await this.p7.recordAc(userId, worn, bodyId);
    const v = (p: { url: string; aspect: number; palm: [number, number] }) => ({ src: p.url, aspect: p.aspect, palm: p.palm });
    return { ...worn, me: { ...fixed.me, acPersona: { stand: v(worn.stand), fly: worn.fly ? v(worn.fly) : null } } };
  }

  @Post('look/steps/base')
  @HttpCode(200)
  stepBase(@UserId() userId: string, @Body() body: unknown) {
    return this.steps.base(userId, parseBody(LookBaseBody, body).mediaId);
  }

  @Post('look/steps/back')
  @HttpCode(200)
  stepBack(@UserId() userId: string, @Body() body: unknown, @Headers('x-admin-token') token?: string) {
    return this.steps.back(userId, parseBody(LookWhoBody, body).who, this.admin(token));
  }

  @Post('look/steps/fix')
  @HttpCode(200)
  stepFix(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    return this.steps.fix(userId, parseBody(LookWhoBody, body).who, origin(req), this.admin(token));
  }

  @Post('look/steps/open')
  @HttpCode(200)
  stepOpen(@UserId() userId: string, @Body() body: unknown) {
    return this.steps.open(userId, parseBody(LookWhoBody, body).who);
  }

  @Post('look')
  @HttpCode(200)
  choose(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    return this.look.choose(userId, parseBody(ChooseLookBody, body).mediaId, origin(req), this.admin(token));
  }

  /** Saturn picture character: 2 painted candidates (3 tries a day, P-PUNI-4). */
  @Post('puni/pic/candidates')
  @HttpCode(200)
  async puniPic(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    await rateLimit(this.kv, `puni-pic:${userId}`, 4, 60);
    return this.look.puniPicCandidates(userId, parseBody(PuniPicBody, body), origin(req), this.admin(token));
  }

  @Post('puni/pic')
  @HttpCode(200)
  choosePuniPic(@UserId() userId: string, @Body() body: unknown) {
    return this.look.choosePuniPic(userId, parseBody(ChoosePuniPicBody, body).mediaId);
  }

  /** Jupiter butterfly: 2 painted candidates (3 tries a day, P-JUP-5). */
  @Post('butterfly/candidates')
  @HttpCode(200)
  async butterfly(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    await rateLimit(this.kv, `puni-pic:${userId}`, 4, 60);
    return this.look.puniPicCandidates(userId, parseBody(PuniPicBody, body), origin(req), this.admin(token), 'butterfly');
  }

  /** Jupiter (first journey): Bati draws a sticker's picture from its words. */
  @Post('sticker/art')
  @HttpCode(200)
  async stickerArt(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    await rateLimit(this.kv, `sticker-art:${userId}`, 4, 60);
    return this.look.stickerArt(userId, parseBody(StickerArtBody, body), origin(req), this.admin(token));
  }

  @Post('butterfly')
  @HttpCode(200)
  chooseButterfly(@UserId() userId: string, @Body() body: unknown) {
    return this.look.chooseButterfly(userId, parseBody(ChoosePuniPicBody, body).mediaId);
  }

  @Post('bati/egg')
  @HttpCode(200)
  egg(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    return this.look.egg(userId, parseBody(BatiEggBody, body), origin(req));
  }

  @Post('bati/hatch')
  @HttpCode(200)
  async hatch(@UserId() userId: string, @Req() req: Request) {
    await rateLimit(this.kv, `hatch:${userId}`, 4, 60);
    return this.look.hatch(userId, origin(req));
  }

  /** client 2026-12-01 (the food gacha): the form tapped out of the four becomes {bati} (its mana is taken now) */
  @Post('bati/pick')
  @HttpCode(200)
  batiPick(@UserId() userId: string, @Body() body: unknown) {
    return this.look.pickForm(userId, parseBody(BatiPickBody, body).form);
  }

  /** client 2026-11-27: the stand-in {bati} gets its real birth picture (the normal price; given back when it fails again) */
  @Post('bati/birth/retry')
  @HttpCode(200)
  async retryBirth(@UserId() userId: string, @Req() req: Request) {
    await rateLimit(this.kv, `hatch:${userId}`, 4, 60);
    return this.look.retryBirth(userId, origin(req));
  }

  /** the NEO look standing without a background (M-R149), drawn once per look */
  @Post('look/standee')
  @HttpCode(200)
  async standee(@UserId() userId: string, @Req() req: Request) {
    await rateLimit(this.kv, `standee:${userId}`, 4, 600);
    return this.look.standee(userId, origin(req));
  }

  /** the small chibi NEO (the butterfly, the owl, the captain…; M-R155/M-R161), drawn once per look */
  @Post('look/chibi')
  @HttpCode(200)
  async chibi(@UserId() userId: string, @Req() req: Request) {
    await rateLimit(this.kv, `chibi:${userId}`, 4, 600);
    return this.look.standee(userId, origin(req), 'chibi');
  }

  /** Bati's expressions, drawn once after the hatching (M-R139) */
  @Post('bati/faces')
  @HttpCode(200)
  async faces(@UserId() userId: string, @Req() req: Request) {
    await rateLimit(this.kv, `bati-faces:${userId}`, 3, 600);
    return this.look.batiFaces(userId, origin(req));
  }

  /**
   * {bati} changed by a wish — an Obolo Order member's paid making (the Moon atelier; always the look's mana). Client
   * 2026-11-27 (M-R338): a resident's {bati} stays as decided on day 2 → 403 BATI_LOOK_LOCKED (it was free before)
   */
  @Post('bati/restyle')
  @HttpCode(200)
  async restyle(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    await rateLimit(this.kv, `bati-restyle:${userId}`, 4, 60);
    return this.look.restyle(userId, parseBody(BatiRestyleBody, body), origin(req), this.admin(token));
  }

  /** the old 〔前に戻す〕 of the four-card dress-up (M-R223): no screen has it any more — 410 for everyone */
  @Post('bati/restyle/back')
  restyleBack(): never {
    throw lookEndpointGone();
  }

  /** M-R247 〔写真を消す〕: every look made from the photo goes (the photo itself was never kept); the placeholder look again */
  @Delete('look')
  removeLook(@UserId() userId: string) {
    return this.look.removeLook(userId);
  }

  /** M-R223: Bluena's first shelf — a {bati} look kept before, worn again (a member's; a resident: 403 BATI_LOOK_LOCKED) */
  @Post('bati/look/restore')
  @HttpCode(200)
  restoreBati(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    return this.look.restoreBati(userId, parseBody(LookRestoreBody, body).url, origin(req), this.admin(token));
  }

  /** M-R223: Bluena's first shelf — a look of one's own worn before, worn again */
  @Post('look/restore')
  @HttpCode(200)
  restoreLook(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    return this.look.restoreLook(userId, parseBody(LookRestoreBody, body).url, origin(req));
  }

  /** a picture of the paid dress-up worn (a member's; a resident: 403 BATI_LOOK_LOCKED) */
  @Post('bati/restyle/choose')
  @HttpCode(200)
  chooseRestyle(@UserId() userId: string, @Body() body: unknown, @Req() req: Request, @Headers('x-admin-token') token?: string) {
    return this.look.chooseRestyle(userId, parseBody(BatiRestyleChooseBody, body).id, origin(req), this.admin(token));
  }

  /** M-R215: another of the member's {bati} comes into the chat */
  @Post('bati/switch')
  @HttpCode(200)
  switchBati(@UserId() userId: string, @Body() body: unknown) {
    return this.look.switchBati(userId, parseBody(BatiIdBody, body).id);
  }

  /** M-R215: how {bati} calls the member (呼び方) and its 一人称 */
  @Post('bati/speech')
  @HttpCode(200)
  speech(@UserId() userId: string, @Body() body: unknown) {
    return this.look.batiSpeech(userId, parseBody(BatiSpeechBody, body));
  }

  /** H1 (半月編 HALF-S001): {bati2}'s egg cracks — the four forms of the winter / summer egg × the animal */
  @Post('bati/half')
  @HttpCode(200)
  async half2(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `hatch:${userId}`, 4, 60);
    return this.look.half2Forms(userId, parseBody(HalfBati2Body, body), origin(req));
  }

  /** H1: the form tapped becomes {bati2} */
  @Post('bati/half/pick')
  @HttpCode(200)
  half2Pick(@UserId() userId: string, @Body() body: unknown) {
    return this.look.half2Pick(userId, parseBody(HalfBati2PickBody, body).form);
  }

  /** H1: {bati2}'s name */
  @Post('bati/half/name')
  @HttpCode(200)
  half2Name(@UserId() userId: string, @Body() body: unknown) {
    return this.look.half2Name(userId, parseBody(HalfBati2NameBody, body).name);
  }

  /** M-R218: the grown egg hatches in the Moon temple (refused before it is ready / once three are born) */
  @Post('bati/new')
  @HttpCode(200)
  async hatchNew(@UserId() userId: string, @Body() body: unknown, @Req() req: Request) {
    await rateLimit(this.kv, `hatch:${userId}`, 4, 60);
    return this.look.hatchNew(userId, parseBody(BatiNewHatchBody, body), origin(req));
  }

  /** M-R222: the card's 〔覚えさせる〕 (the chat's 「覚えといて」 is found by the chat itself) */
  @Post('bati/memory')
  @HttpCode(200)
  async remember(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `bati-memory:${userId}`, 20, 60);
    const b = parseBody(BatiMemoryBody, body);
    return this.memory.add(userId, b.text, b.id);
  }

  /** M-R222: forget one of 「覚えてること」, or all */
  @Post('bati/memory/forget')
  @HttpCode(200)
  forget(@UserId() userId: string, @Body() body: unknown) {
    return this.memory.forget(userId, parseBody(BatiForgetBody, body));
  }

  /** the role of the 2nd / 3rd {bati} (なんでも / 遊び / 仕事・勉強 / 作ること); the 1st starts as なんでも */
  @Post('bati/role')
  @HttpCode(200)
  role(@UserId() userId: string, @Body() body: unknown) {
    return this.memory.role(userId, parseBody(BatiRoleBody, body));
  }

  @Post('bati/name')
  @HttpCode(200)
  name(@UserId() userId: string, @Body() body: unknown) {
    return this.look.name(userId, parseBody(BatiNameBody, body).name);
  }
}
