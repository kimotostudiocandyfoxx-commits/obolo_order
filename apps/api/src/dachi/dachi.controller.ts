import { Body, Controller, Delete, Get, Header, Headers, HttpCode, HttpStatus, Inject, NotFoundException, Param, Post, Put, Query, Req, StreamableFile, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { DACHI_SEND_PER_DAY, DACHI_SEND_PER_HOUR, KIMORIN_REPLIES_PER_DAY, DELIVERY_KINDS, CreateGroupBody, DeliverBody, InviteGroupBody, isCharacterThread, isGroupCharacter, MuteGroupBody, UpdateGroupBody, isVoiceVersion, SendDachiMessageBody, VoicePreviewBody, VoiceTuneBody, VoiceVersionBody, type DachiLiveToken, type DachiVoiceDraft, type VoiceVersionView } from '@obolo/shared';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { apiError } from '../common/errors';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import type { KvStore } from '../infra/kv';
import { KV } from '../infra/tokens';
import { OboloCardService } from './obolo-card.service';
import { DachiService } from './dachi.service';
import { DachiVoiceService } from './dachi-voice.service';
import { DachiGroupService } from './dachi-group.service';
import { DachiVoiceDraftService } from './voice-draft.service';
import { CuteVoiceService } from './cute-voice.service';
import { AccessService } from '../wallet/access.service';
import { addReaction, listReactions, reactionKey } from './talk-reactions';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** a thread: a dachi's user id, or a character's ('kimorin' | 'mikie') */
function checkThread(id: string) {
  if (!isCharacterThread(id) && !UUID_RE.test(id)) throw new NotFoundException();
  return id.toLowerCase();
}

/** a group's (or a person's) id */
function checkGroup(id: string) {
  if (!UUID_RE.test(id)) throw new NotFoundException();
  return id.toLowerCase();
}

@Controller('dachi')
@UseGuards(AuthGuard)
export class DachiController {
  constructor(
    private readonly dachi: DachiService,
    private readonly cards: OboloCardService,
    private readonly voice: DachiVoiceService,
    @Inject(KV) private readonly kv: KvStore,
    private readonly access: AccessService,
    private readonly drafts: DachiVoiceDraftService,
    private readonly cute: CuteVoiceService,
    private readonly groups: DachiGroupService,
  ) {}

  @Get()
  list(@UserId() userId: string) {
    return this.dachi.list(userId);
  }

  /** D04-S005c: become dachi with the one who invited you */
  @Post('inviter')
  @HttpCode(200)
  async befriendInviter(@UserId() userId: string) {
    const d = await this.dachi.befriendInviter(userId);
    // the ダチ threads appear from now (M-R212): {inviter}'s voice (or MIKIE⭐︎DRILL's welcome) is waiting
    await this.voice.markDachi(userId);
    return d;
  }

  // ── ダチの声のメッセージ (M-R212) ──

  /** the drawer's conversations (empty until D04-S005c) */
  @Get('threads')
  threads(@UserId() userId: string) {
    return this.voice.threads(userId);
  }

  /** R10: every ダチ talk, newest first, with its last message — ?cursor= for the next page */
  @Get('history')
  history(@UserId() userId: string, @Query('cursor') cursor?: string, @Query('limit') limit?: string) {
    return this.voice.history(userId, cursor?.slice(0, 120) || null, Number(limit) || undefined);
  }

  /** R10: ?before=<createdAt>&limit= for the older ones (oldest first, as always) */
  @Get('threads/:id/messages')
  messages(@UserId() userId: string, @Param('id') id: string, @Query('before') before?: string, @Query('limit') limit?: string) {
    return this.voice.messages(userId, checkThread(id), { before: before?.slice(0, 40) || undefined, limit: Number(limit) || undefined });
  }

  /** M-R360 〔Bluenaから送る〕: the works kept in your Bluena, each with whether this ダチ may see it */
  @Get('threads/:id/kept')
  kept(@UserId() userId: string, @Param('id') id: string) {
    return this.voice.sendable(userId, checkThread(id));
  }

  /** a voice message (from POST /media/voice, ≤ 60 s) or a Bluena work card — only to a dachi */
  @Post('threads/:id/messages')
  async send(@UserId() userId: string, @Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    const thread = checkThread(id);
    const b = parseBody(SendDachiMessageBody, body);
    await rateLimit(this.kv, `dachi-voice:${userId}`, DACHI_SEND_PER_HOUR, 3600);
    await rateLimit(this.kv, `dachi-voice-day:${userId}`, DACHI_SEND_PER_DAY, 86400);
    // R18: free for everyone, even at 0 mana (its costs are absorbed as marketing); a non-member's soft daily cap
    await this.access.dachiSend(userId);
    // R9: KIMORIN⭐︎ answers, up to KIMORIN_REPLIES_PER_DAY a day (past it the message stands, unanswered)
    // client 2026-12-09: MIKIE⭐︎DRILL and MISAKO⭐︎ too, each with the same daily limit of their own
    const reply = isCharacterThread(thread) && (await this.characterBudget(userId, thread));
    // R18: KIMORIN⭐︎'s read-aloud falls back to text for a non-member at 0 mana (the words stay free)
    const voiced = !(reply && (await this.access.outOfMana(userId)));
    return this.voice.send(userId, thread, b, { reply, voiced, origin: `${req.protocol}://${req.get('host')}` });
  }

  // ── client 2026-12-09: the quick reactions (拍手 / 爆笑 / びっくり / すき), a small effect on the stage for everyone ──

  /** who may react in a talk of two: a dachi of the other one (or a story character's talk) */
  private async reactKeyOfThread(userId: string, id: string): Promise<string> {
    const thread = checkThread(id);
    if (isCharacterThread(thread)) return reactionKey('character', userId, thread);
    if (!(await this.voice.isDachi(userId, thread))) throw new NotFoundException();
    return reactionKey('pair', userId, thread);
  }

  @Get('threads/:id/reactions')
  async threadReactions(@UserId() userId: string, @Param('id') id: string, @Query('since') since?: string) {
    return listReactions(this.kv, await this.reactKeyOfThread(userId, id), Number(since) || 0);
  }

  @Post('threads/:id/reactions')
  async threadReact(@UserId() userId: string, @Param('id') id: string, @Body() body: unknown) {
    return addReaction(this.kv, await this.reactKeyOfThread(userId, id), userId, body);
  }

  /** a group's: a member (its messages answer only a member) */
  private async reactKeyOfGroup(userId: string, id: string): Promise<string> {
    const group = checkGroup(id);
    await this.groups.messages(userId, group, { limit: 1 });
    return reactionKey('group', userId, group);
  }

  @Get('groups/:id/reactions')
  async groupReactions(@UserId() userId: string, @Param('id') id: string, @Query('since') since?: string) {
    return listReactions(this.kv, await this.reactKeyOfGroup(userId, id), Number(since) || 0);
  }

  @Post('groups/:id/reactions')
  async groupReact(@UserId() userId: string, @Param('id') id: string, @Body() body: unknown) {
    return addReaction(this.kv, await this.reactKeyOfGroup(userId, id), userId, body);
  }

  /** one more answer from this story character today? (KIMORIN⭐︎'s key kept as it was) */
  private async characterBudget(userId: string, character: string): Promise<boolean> {
    return (await this.kv.incr(`${character}-day:${userId}:${Math.floor(Date.now() / 86_400_000)}`, 86_400)) <= KIMORIN_REPLIES_PER_DAY;
  }

  // ── client 2026-12-08: グループの会話 (shared/dachiGroup.ts) — no read marks, no typing ──

  @Get('groups')
  groupList(@UserId() userId: string) {
    return this.groups.list(userId);
  }

  @Post('groups')
  async groupCreate(@UserId() userId: string, @Body() body: unknown) {
    const b = parseBody(CreateGroupBody, body);
    await rateLimit(this.kv, `dachi-group-new:${userId}`, 10, 86400);
    return this.groups.create(userId, b);
  }

  @Get('groups/:id')
  groupGet(@UserId() userId: string, @Param('id') id: string) {
    return this.groups.get(userId, checkGroup(id));
  }

  /** 管理者: rename, make (or unmake) a 管理者 */
  @Put('groups/:id')
  async groupUpdate(@UserId() userId: string, @Param('id') id: string, @Body() body: unknown) {
    const b = parseBody(UpdateGroupBody, body);
    await rateLimit(this.kv, `dachi-group-edit:${userId}`, 30, 3600);
    return this.groups.update(userId, checkGroup(id), b);
  }

  /** anyone in it asks in their own ダチ */
  @Post('groups/:id/members')
  @HttpCode(200)
  async groupInvite(@UserId() userId: string, @Param('id') id: string, @Body() body: unknown) {
    const b = parseBody(InviteGroupBody, body);
    await rateLimit(this.kv, `dachi-group-invite:${userId}`, 30, 3600);
    return this.groups.invite(userId, checkGroup(id), b);
  }

  /** your own id: leave; someone else's (管理者): take them out */
  @Delete('groups/:id/members/:user')
  groupRemove(@UserId() userId: string, @Param('id') id: string, @Param('user') user: string) {
    // client 2026-12-09: a story character in the group is taken out by its name
    return this.groups.remove(userId, checkGroup(id), isGroupCharacter(user) ? user : checkGroup(user));
  }

  @Put('groups/:id/mute')
  groupMute(@UserId() userId: string, @Param('id') id: string, @Body() body: unknown) {
    return this.groups.mute(userId, checkGroup(id), parseBody(MuteGroupBody, body).muted);
  }

  @Get('groups/:id/messages')
  groupMessages(@UserId() userId: string, @Param('id') id: string, @Query('before') before?: string, @Query('limit') limit?: string) {
    return this.groups.messages(userId, checkGroup(id), { before: before?.slice(0, 40) || undefined, limit: Number(limit) || undefined });
  }

  /** the same messages as a talk of two (voice with its words, text, works, 📎), the same limits */
  @Post('groups/:id/messages')
  async groupSend(@UserId() userId: string, @Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    const b = parseBody(SendDachiMessageBody, body);
    await rateLimit(this.kv, `dachi-voice:${userId}`, DACHI_SEND_PER_HOUR, 3600);
    await rateLimit(this.kv, `dachi-voice-day:${userId}`, DACHI_SEND_PER_DAY, 86400);
    await this.access.dachiSend(userId);
    // client 2026-12-09: the story characters in it answer within their daily limits (KIMORIN⭐︎'s voice as in a talk of two)
    const voiced = !(await this.access.outOfMana(userId));
    return this.groups.send(userId, checkGroup(id), b, { origin: `${req.protocol}://${req.get('host')}`, voiced, replyBudget: (c) => this.characterBudget(userId, c) });
  }

  @Post('groups/:id/read')
  @HttpCode(200)
  groupRead(@UserId() userId: string, @Param('id') id: string) {
    return this.groups.markRead(userId, checkGroup(id));
  }

  // ── client 2026-11-27: a voice message made ready (clean-up, the member's voice settings, its words, a quiet sound) ──

  /**
   * the recording as the raw body (audio/*, main.ts) → made ready in the version the member sends (remembered;
   * `?as=asis|clean` asks for the other one — the button on the draft card). 「そのまま」: the made-ready voice kept,
   * its words, the sound picked from them. 「きれい」: its words and the sound only — nothing of the take is kept.
   * `?words=` (client 2026-12-09): the words the page already showed while it was spoken — the take is not heard again.
   */
  @Post('voice')
  @HttpCode(200)
  async voiceDraft(@UserId() userId: string, @Headers('content-type') type: string | undefined, @Req() req: Request, @Query('as') as?: string, @Query('words') words?: string): Promise<DachiVoiceDraft> {
    await rateLimit(this.kv, `dachi-voice-draft:${userId}`, 40, 3600);
    const clean = await this.cute.cleanInfo(userId);
    const draft = await this.drafts.draft(userId, type, req.body, `${req.protocol}://${req.get('host')}`, { as: isVoiceVersion(as) ? as : undefined, cleanOn: clean.on, words });
    return { ...draft, clean };
  }

  /** client 2026-12-09: a single-use token for the words shown while a take is spoken (voice-draft.service liveToken) */
  @Post('voice/live')
  @HttpCode(200)
  async voiceLive(@UserId() userId: string): Promise<DachiLiveToken> {
    await rateLimit(this.kv, `dachi-voice-live:${userId}`, 60, 3600);
    return this.drafts.liveToken(userId);
  }

  /** the one button on the draft card: 「そのまま」 or 「きれい」, remembered for the next takes (shared voiceVersion.ts) */
  @Put('voice/version')
  async setVoiceVersion(@UserId() userId: string, @Body() body: unknown): Promise<VoiceVersionView> {
    await rateLimit(this.kv, `dachi-voice-version:${userId}`, 120, 3600);
    const version = await this.drafts.setVersion(userId, parseBody(VoiceVersionBody, body).version);
    return { version, clean: await this.cute.cleanInfo(userId) };
  }

  /**
   * client 2026-11-27 (shared/cuteVoice.ts): is this member's ダチ talk read by the default cute voice (a member who is
   * not recorded, the voice service on), and the live price's two numbers — the talk shows 「−0.3」 before the send
   */
  @Get('voice/cute')
  cuteVoice(@UserId() userId: string) {
    return this.cute.info(userId);
  }

  /**
   * 〔▶ きいてみる〕 on the draft card: the 「そのまま」 draft with the chosen sound, as MP3 bytes (nothing kept). Client
   * 2026-11-27, late: the sender hears their own voice again (this refused with 410 for one evening, never released).
   * There is no preview of 「きれい」: that voice is the paid one, made only at the send.
   */
  @Post('voice/preview')
  @HttpCode(200)
  @Header('content-type', 'audio/mpeg')
  @Header('cache-control', 'no-store')
  async voicePreview(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `dachi-voice-preview:${userId}`, 120, 3600);
    return new StreamableFile(await this.drafts.preview(userId, parseBody(VoicePreviewBody, body)));
  }
  /**
   * The settings' trial on the "last take" stays gone (410, whatever an older page asks): no take is kept for it. The
   * member hears a new setting on the next voice message they send.
   */
  @Post('voice/tune/preview')
  voiceTunePreview(): never {
    throw apiError(HttpStatus.GONE, 'VOICE_NOT_PLAYED', 'There is no trial of the voice settings: they are heard on the next voice message');
  }

  // ── client 2026-11-27: the member's own voice settings (shared voiceTune.ts), changed by talking to {bati} ──

  @Get('voice/tune')
  voiceTune(@UserId() userId: string) {
    return this.drafts.tune(userId);
  }

  /** the parts to change (clamped here whatever is sent), or `reset` */
  @Put('voice/tune')
  async setVoiceTune(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `dachi-voice-tune:${userId}`, 120, 3600);
    return this.drafts.setTune(userId, parseBody(VoiceTuneBody, body));
  }

  /** 〔とりなおす〕 / the other version chosen: the draft's file goes */
  @Delete('voice/:mediaId')
  @HttpCode(200)
  discardVoice(@UserId() userId: string, @Param('mediaId') mediaId: string) {
    if (!UUID_RE.test(mediaId)) throw new NotFoundException();
    return this.drafts.discard(userId, mediaId);
  }

  @Post('threads/:id/read')
  @HttpCode(200)
  read(@UserId() userId: string, @Param('id') id: string) {
    return this.voice.markRead(userId, checkThread(id));
  }

  /** 〔ダチへ〕 — a work goes to every dachi's 〔推し〕 for 88 hours */
  @Post('deliver')
  @HttpCode(200)
  async deliver(@UserId() userId: string, @Body() body: unknown) {
    await rateLimit(this.kv, `deliver:${userId}`, 30, 3600);
    return this.dachi.deliver(userId, parseBody(DeliverBody, body));
  }

  /** 〔推し〕 — what the dachi delivered in the last 88 hours (optionally one kind) */
  @Get('oshi')
  oshi(@UserId() userId: string, @Query('kind') kind?: string) {
    return this.dachi.oshi(userId, kind && (DELIVERY_KINDS as readonly string[]).includes(kind) ? kind : undefined);
  }

  // ── オボロカード (client 2026-11-29; it replaced the one-time 〔ダチの招待状〕 — those links in KV just expire) ──

  /** your card (one token, kept until 〔カードを作り直す〕) */
  @Get('card')
  card(@UserId() userId: string) {
    return this.cards.mine(userId);
  }

  /** 〔カードを作り直す〕: the old card stops opening at once */
  @Post('card/renew')
  @HttpCode(200)
  async renewCard(@UserId() userId: string) {
    await rateLimit(this.kv, `dachicard-renew:${userId}`, 10, 3600);
    return this.cards.renew(userId);
  }

  /** the owner's side: who pressed 〔ダチになる〕 on your card */
  @Get('card/asks')
  cardAsks(@UserId() userId: string) {
    return this.cards.asks(userId);
  }

  @Post('card/asks/:id/yes')
  @HttpCode(200)
  cardYes(@UserId() userId: string, @Param('id') id: string) {
    return this.cards.yes(userId, id);
  }

  @Post('card/asks/:id/no')
  @HttpCode(200)
  async cardNo(@UserId() userId: string, @Param('id') id: string) {
    await this.cards.no(userId, id);
    return { ok: true };
  }

  @Post('card/asks/:id/block')
  @HttpCode(200)
  async cardBlock(@UserId() userId: string, @Param('id') id: string) {
    await this.cards.block(userId, id);
    return { ok: true };
  }

  /** what the one who opened a card (scanned, or by its link) sees */
  @Get('card/:token')
  async peekCard(@UserId() userId: string, @Param('token') token: string) {
    await rateLimit(this.kv, `dachicard-peek:${userId}`, 120, 3600);
    return this.cards.peek(userId, token);
  }

  /** 〔ダチになる〕 on someone's card: only a request (the per-day cap is in the service) */
  @Post('card/:token/ask')
  @HttpCode(200)
  async askCard(@UserId() userId: string, @Param('token') token: string) {
    await rateLimit(this.kv, `dachicard-try:${userId}`, 60, 3600);
    return this.cards.ask(userId, token);
  }
}
