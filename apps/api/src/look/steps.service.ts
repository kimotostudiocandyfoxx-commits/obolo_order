import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { lookEditOf, lookGachaPrompt, lookStepPrompt, moderateLookWish, moderateOwnLookWish, type GeneratedImage, type ImageProvider, type LlmProvider } from '@obolo/ai';
import {
  afterLookStep,
  backLookStep,
  canLookStep,
  canLookStepBack,
  drawArchetypes,
  EMPTY_LOOK_STEPS,
  gachaPullsOf,
  LOOK_GACHA_KEY,
  lookGachaPaid,
  lookRefusalLine,
  lookStepView,
  type LookGachaBody,
  type LookGachaCandidate,
  type LookGachaResult,
  type LookStepBody,
  type LookStepResult,
  type LookStepsInfo,
  type LookStepState,
  type LookStepWho,
  type Me,
} from '@obolo/shared';
import { eq } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { users } from '../db/schema';
import { AppConfig, CONFIG } from '../config';
import { LLM, LOOK_GACHA_IMAGES, LOOK_STEP_IMAGES } from '../infra/tokens';
import { SkinFilter } from '../media/skin';
import { chooseKey, KEY_WORDS, onKey, type KeyName } from '../media/keying';
import { MediaService } from '../media/media.service';
import { activeMember } from '../users/tester';
import { toMe } from '../users/users.service';
import { canUseMedia } from '../voice/media-consent';
import { costScope } from '../wallet/cost-scope';
import { LedgerService } from '../wallet/ledger.service';
import { livePrices } from '../wallet/price-book';
import { LOOK_STEP_MIN_CHANGE, pictureChange } from './change';
import { batiLookLocked, batiRoundLockedOf, lookConfirmedOf, lookLocked, lookLockedOf } from './lock';
import { LookService } from './look.service';

type Row = typeof users.$inferSelect;

/** the screen's words when a picture could not be made or cut cleanly (nothing taken, nothing counted) */
export const LOOK_AGAIN = 'うまく描けなかった……もういちど';
/** client 2026-11-30: the step changed nothing visible, twice (nothing taken, nothing counted) */
export const LOOK_NO_CHANGE = '、、、うまく変わらなかった。変えたい所を、もう少しくわしく言ってみろ。「髪を金色にして」のように。';
class CutFailed extends Error {}
class NoChange extends Error {}

/** where a round is kept on the account (onboardingJson): the steps used, decided or not, the picture it has now */
export const stepsKey = (who: LookStepWho) => `steps.${who}`;

export function stepsOf(u: Pick<Row, 'onboardingJson'>, who: LookStepWho): LookStepState {
  const raw = ((u.onboardingJson ?? {}) as Record<string, string>)[stepsKey(who)];
  if (!raw) return { ...EMPTY_LOOK_STEPS };
  try {
    const s = JSON.parse(raw) as Partial<LookStepState>;
    const back = Array.isArray(s.back) ? s.back.filter((x): x is string | null => x === null || typeof x === 'string') : [];
    return { used: Number(s.used) || 0, fixed: !!s.fixed, url: typeof s.url === 'string' ? s.url : null, back };
  } catch {
    return { ...EMPTY_LOOK_STEPS };
  }
}


/**
 * Client 2026-11-27 (story M-R334; the rules are shared lookSteps.ts): a look changed step by step — {bati}'s 進化
 * (D03-S005b) and the member's own 変身 (D03-S004), and the same round for an Obolo Order member's later change.
 *  - every picture made here ({bati}'s steps, the four first pictures, one's own steps) is painted on a flat key colour and
 *    cut out by the shared checked cut-out (media/cutting.ts cutLadder — five checks, the retry ladder — through
 *    LookService.cut); the birth picture is cut the same way (LookService.paintBorn).
 *  - `step`: one edit of the picture it has now (LOOK_STEP_MODEL) by what was said and / or a reference picture; one
 *    step's mana (MakeKind 'lookStep') is taken from the gem before it is painted and given back when nothing came;
 *    LOOK_STEP_MAX steps a round.
 *  - `gacha` / `base` (client 2026-12-01, shared lookGacha.ts): the own-look planet gacha — four looks of four different
 *    archetypes of the chosen planet, in the chosen colour, from the photo (or the words), painted and cut at once; the
 *    first pull of a round free ('lookGachaFirst', absorbed), each re-roll 'lookGacha'; the one tapped becomes the round's
 *    picture (`base`) and is decided at once (`fix`). The four-touch pick4 is retired.
 *  - `fix`: the round is decided — the picture is worn (its expressions and the rest are painted from it then, not at
 *    every step); one's own look is confirmed with it (the profile look's mana, 'profileLook': the first one through
 *    LookService.confirmFirstLook, a member's later one as a normal charge).
 *  - `open`: an Obolo Order member starts a new round from the look worn now (a resident's stays as it is: LOOK_LOCKED).
 *  - who may: {bati}'s round (step / back / fix) is open during day 2 of the journey and for an Obolo Order member — past
 *    day 2 a resident's is closed even if it was never decided (403 BATI_LOOK_LOCKED); one's own round (step / base /
 *    back / fix) is closed for a resident once the look is confirmed (403 LOOK_LOCKED).
 * While a round is open the pictures of its steps are only kept on the round (the screen shows them); nothing else of the
 * account changes until it is decided.
 */
@Injectable()
export class LookStepsService {
  private readonly log = new Logger('LookSteps');
  constructor(
    private readonly db: Database,
    private readonly media: MediaService,
    @Inject(LOOK_STEP_IMAGES) private readonly painter: ImageProvider,
    @Inject(LLM) private readonly llm: LlmProvider,
    private readonly ledger: LedgerService,
    private readonly look: LookService,
    /** client 2026-12-01: the own-look gacha's painter (Seedream 5.0 Flash, 3:4); the step painter without it (tests) */
    @Optional() @Inject(LOOK_GACHA_IMAGES) private readonly gachaPainter?: ImageProvider,
    @Optional() @Inject(CONFIG) cfg?: AppConfig,
  ) {
    // client 2026-12-01: the local skin filter on the gacha's looks (none in the tests: no config)
    this.skin = cfg && cfg.LOOK_SKIN_FILTER !== 'off' ? new SkinFilter(cfg.LOOK_SKIN_MODEL_URL || undefined) : null;
  }
  private readonly skin: SkinFilter | null;

  private async user(userId: string): Promise<Row> {
    const [u] = await this.db.write.select().from(users).where(eq(users.id, userId));
    if (!u) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'User not found');
    return u;
  }

  private async save(userId: string, who: LookStepWho, s: LookStepState): Promise<Row> {
    const cur = await this.user(userId);
    const j = { ...((cur.onboardingJson ?? {}) as Record<string, string>), [stepsKey(who)]: JSON.stringify({ used: s.used, fixed: s.fixed, url: s.url ?? null, back: s.back ?? [] }) };
    const [nu] = await this.db.write.update(users).set({ onboardingJson: j, updatedAt: new Date() }).where(eq(users.id, userId)).returning();
    return nu;
  }

  private worn(u: Row, who: LookStepWho): string | null {
    return who === 'bati' ? u.batiImageUrl : u.avatarUrl;
  }

  /** one's own round is closed for a resident once the look is confirmed (until they join the Order) */
  private selfOpen(u: Row, s: LookStepState, unlimited: boolean) {
    if (unlimited) return;
    if (lookLockedOf(u)) throw lookLocked(u);
    // confirmed and decided (a member who did not open a new round): 〔open〕 first
    if (lookConfirmedOf(u) && s.fixed) throw apiError(HttpStatus.CONFLICT, 'LOOK_STEPS_DONE', 'この姿は、もう決まっています');
  }

  /**
   * {bati}'s round is open during day 2 (the day its look is decided) and for an Obolo Order member; past day 2 a
   * resident's is closed, decided or not (lock.ts batiRoundLockedOf)
   */
  private batiOpen(u: Row, unlimited: boolean) {
    if (unlimited) return;
    if (batiRoundLockedOf(u)) throw batiLookLocked(u);
  }

  async info(userId: string): Promise<LookStepsInfo> {
    const u = await this.user(userId);
    const p = await livePrices();
    return {
      bati: lookStepView(stepsOf(u, 'bati'), u.batiImageUrl),
      self: lookStepView(stepsOf(u, 'self'), u.avatarUrl),
      prices: { step: p.lookStep, gacha: p.lookGacha, fix: p.profileLook, birth: p.batiBirth },
    };
  }

  async step(userId: string, body: LookStepBody, origin: string, unlimited = false): Promise<LookStepResult> {
    const u = await this.user(userId);
    const who = body.who;
    const s = stepsOf(u, who);
    const wish = body.wish.trim();
    if (!wish && !body.image) throw apiError(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Say how to change it, or send a picture');
    if (who === 'self') this.selfOpen(u, s, unlimited);
    else this.batiOpen(u, unlimited);
    if (!canLookStep(s)) throw apiError(HttpStatus.CONFLICT, 'LOOK_STEPS_DONE', '、、、今日の魔法は、ここまでだ。');
    const from = s.url ?? this.worn(u, who);
    if (!from) throw apiError(HttpStatus.CONFLICT, who === 'bati' ? 'NO_BATI' : 'NO_LOOK', 'Nothing to change yet');
    // a reference picture is only handed to the painter, never stored; not for an account whose pictures may not be used (M-R250)
    // (the same rules as the photo of the four first pictures: canUseMedia — the agreement, never under 13, 13〜15 only
    // with the guardian's consent, never after the start screen's 'no photo' branch)
    if (body.image && !canUseMedia(u)) throw apiError(HttpStatus.FORBIDDEN, 'PHOTO_NOT_ALLOWED', 'A picture cannot be used for this account');
    // which part of the reference picture to use (「この髪型」): only with a picture; checked like the wish
    const part = body.image ? (body.part ?? '').trim() : '';
    // client 2026-11-30: one's own look is checked as one's own (15–20, bold looks allowed: moderateOwnLookWish), {bati}'s
    // as {bati}'s; meanwhile the wish is turned into one English instruction for the painter (lookEditOf: '' → the words
    // as said). A refusal says why, kindly, and how else to say it (shared lookRefusalLine).
    const [checks, edit] = await Promise.all([
      Promise.all([wish, part].filter(Boolean).map((said) => (who === 'self' ? moderateOwnLookWish(said, this.llm) : moderateLookWish(said, this.llm)))),
      lookEditOf(this.llm, who, wish, part || undefined),
    ]);
    const refused = checks.find((m) => m.flagged);
    if (refused) {
      this.log.log(`look step (${who}) refused (${refused.categories.join(',')}): ${[wish, part].filter(Boolean).join(' / ').slice(0, 80)}`);
      throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'MODERATION', lookRefusalLine(refused.categories[0], who));
    }
    const src = await this.media.bytesByUrl(userId, from);
    if (!src) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Picture not found');
    const ref: GeneratedImage[] = body.image ? [{ data: Buffer.from(body.image.data, 'base64'), mime: body.image.mime }] : [];

    // the step's mana first (402 NO_MANA stops it before anything is painted); given back when nothing came
    const price = unlimited ? 0 : (await livePrices()).lookStep;
    const fee = unlimited ? { refund: async () => undefined } : await this.ledger.charge(this.db, userId, 'lookStep');
    let url: string;
    try {
      // every picture of a round stands cut out ({bati}'s and one's own): painted on the key colour farthest from its own
      // colours, then cut by the checked cut-out (media/cutting.ts cutLadder, through LookService.cut: the checks and the
      // retry ladder of the planet figures)
      const key = await chooseKey(src);
      const on = await onKey(src, key);
      const paint = (stronger: boolean) => this.painter.generate(lookStepPrompt(who, wish, ref.length > 0, KEY_WORDS[key], part || undefined, { edit, stronger }), s.used + (stronger ? 100 : 0), [on, ...ref]);
      // client 2026-11-30 (R28: 「金髪にしてほしい」 came back the same): a picture that is (almost) the one it was painted
      // from is painted once more with a stronger instruction; the same again: nothing taken, the screen asks to say it
      // another way (LOOK_NO_CHANGE). A failed measure counts as changed.
      const changed = async (img: GeneratedImage) => (await pictureChange(on.data, img.data).catch(() => 1)) >= LOOK_STEP_MIN_CHANGE;
      let img = await paint(false);
      if (!(await changed(img))) {
        this.log.log(`look step (${who}) of ${userId}: no visible change, painted again stronger (${edit || wish})`);
        img = await paint(true);
        if (!(await changed(img))) throw new NoChange();
      }
      const cut = await this.look.cutOrNothing(img, 768, key, `look step (${who}) of ${userId}`);
      // client 2026-11-27: no try cut it cleanly — a badly cut picture is never shown: the step's mana goes back, the step
      // does not count, and the screen asks to try again (logged at error level by cutOrNothing, with every step's checks)
      if (!cut.png) throw new CutFailed(cut.record);
      url = (await this.media.storeImage(userId, who === 'bati' ? 'bati' : 'avatar', 'image/png', cut.png, origin)).url;
    } catch (e) {
      await fee.refund();
      if (e instanceof CutFailed) throw apiError(HttpStatus.BAD_GATEWAY, 'LOOK_CUT_FAILED', LOOK_AGAIN);
      if (e instanceof NoChange) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'LOOK_NO_CHANGE', LOOK_NO_CHANGE);
      this.log.warn(`look step failed (${who}): ${String(e)}`);
      throw apiError(HttpStatus.BAD_GATEWAY, 'LOOK_STEP_FAILED', LOOK_AGAIN);
    }
    // the round as it is now (another tap may have moved it meanwhile: counted from the account, not from the start)
    const now = stepsOf(await this.user(userId), who);
    let next: LookStepState;
    try {
      next = afterLookStep(now, url);
    } catch {
      await fee.refund();
      throw apiError(HttpStatus.CONFLICT, 'LOOK_STEPS_DONE', '、、、今日の魔法は、ここまでだ。');
    }
    const nu = await this.save(userId, who, next);
    return { who, steps: lookStepView(next, this.worn(nu, who)), mana: price };
  }

  /**
   * D03-S004 (client 2026-12-01): one pull of the own-look planet gacha — four DIFFERENT archetypes of the chosen planet
   * (drawArchetypes), in the chosen colour, from the photo (never stored, M-R148) or — no photo may be used (canUseMedia
   * false, M-R250) — from the look described in words (moderateOwnLookWish). The four are painted at once (LOOK_GACHA_MODEL,
   * 3:4, each on its own key colour: gachaKey, M-R370) and cut out at once (the shared model-first cut ladder through
   * LookService.cutOrNothing; R-2026-12-01: pick4 cut one after another, ~40 s of a 48 s call). A look no try cut cleanly
   * is left out. The first pull of a round is free (run as 'lookGachaFirst', absorbed); each re-roll takes 'lookGacha'
   * before anything is painted (402 NO_MANA) and gives it back when nothing came. A pull that brought nothing is not
   * counted.
   */
  async gacha(userId: string, body: LookGachaBody, origin: string, unlimited = false, rand: () => number = Math.random): Promise<LookGachaResult> {
    const u = await this.user(userId);
    this.selfOpen(u, { ...EMPTY_LOOK_STEPS }, unlimited);
    if (body.photo && !canUseMedia(u)) throw apiError(HttpStatus.FORBIDDEN, 'PHOTO_NOT_ALLOWED', 'A photo cannot be used for this account');
    const wish = (body.wish ?? '').trim();
    if (!body.photo && !wish) throw apiError(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'A photo or a wish is needed');
    if (wish && !body.photo) {
      // one's own look (client 2026-11-30): the own-look check, with OBOLON's reason when refused
      const m = await moderateOwnLookWish(wish, this.llm);
      if (m.flagged) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'MODERATION', lookRefusalLine(m.categories[0], 'self'));
    }
    const refs: GeneratedImage[] = body.photo ? [{ data: Buffer.from(body.photo.data, 'base64'), mime: body.photo.mime }] : [];
    const pulls = gachaPullsOf(u.onboardingJson);
    const paid = !unlimited && lookGachaPaid(pulls);
    const price = paid ? (await livePrices()).lookGacha : 0;
    const fee = paid ? await this.ledger.charge(this.db, userId, 'lookGacha') : { refund: async () => undefined };
    const painter = this.gachaPainter ?? this.painter;
    const drawn = drawArchetypes(body.planet, undefined, rand);
    const t0 = Date.now();
    const run = async (): Promise<LookGachaCandidate[]> => {
      const one = async (archetype: string, i: number): Promise<LookGachaCandidate | null> => {
        const { prompt, key } = lookGachaPrompt({ archetype, colour: body.colour, photo: refs.length > 0, wish });
        let img: GeneratedImage;
        try {
          img = await painter.generate(prompt, i, refs);
        } catch (e) {
          // the painter refuses bursts when its balance runs low (Runware concurrentRequestLimitExceeded, R22): once more
          this.log.warn(`look gacha ${archetype} not painted (${String(e).slice(0, 120)}), once more`);
          img = await painter.generate(prompt, i + 10, refs);
        }
        const painted = Date.now();
        const cut = await this.look.cutOrNothing(img, 768, key as KeyName, `look gacha ${archetype} of ${userId}`);
        this.log.log(`look gacha ${archetype} (${body.colour}, ${key}): painted ${((painted - t0) / 1000).toFixed(1)} s, cut ${((Date.now() - painted) / 1000).toFixed(1)} s${cut.png ? '' : ' — left out'}`);
        if (!cut.png) return null;
        // 命令文A + the local filter (client 2026-12-01): only the skin is smoothed; no face found, the look as cut
        let png = cut.png;
        if (this.skin) {
          const s = await this.skin.apply(png);
          png = s.png;
          this.log.log(`look gacha ${archetype}: skin filter ${s.face ? `${(s.skin * 100).toFixed(1)} %` : 'no face'} in ${s.ms} ms`);
        }
        const m = await this.media.storeImage(userId, 'avatar', 'image/png', png, origin);
        return { id: m.id, url: m.url, archetype };
      };
      // the four painted AND cut at once
      const made = await Promise.allSettled(drawn.map((a, i) => one(a.id, i)));
      for (const r of made) if (r.status === 'rejected') this.log.warn(`look gacha: ${String(r.reason).slice(0, 200)}`);
      return made.flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : []));
    };
    const candidates = paid ? await run() : await costScope.run({ ...costScope.get(), userId, feature: 'lookGachaFirst', kind: undefined, paid: false }, run);
    this.log.log(`look gacha of ${userId} (${body.planet}, ${body.colour}, pull ${pulls + 1}): ${candidates.length}/${drawn.length} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (!candidates.length) {
      await fee.refund();
      return { candidates, mana: 0, pulls };
    }
    // a new pull starts the round over; counted on the account (the first is free)
    const cur = await this.user(userId);
    const j = { ...((cur.onboardingJson ?? {}) as Record<string, string>), [stepsKey('self')]: JSON.stringify({ ...EMPTY_LOOK_STEPS, back: [] }), [LOOK_GACHA_KEY]: String(pulls + 1) };
    await this.db.write.update(users).set({ onboardingJson: j, updatedAt: new Date() }).where(eq(users.id, userId)).returning();
    return { candidates, mana: price, pulls: pulls + 1 };
  }

  /** one of the four looks of a pull becomes the picture of one's own round (then `fix` decides it) */
  async base(userId: string, mediaId: string): Promise<LookStepResult> {
    const u = await this.user(userId);
    const s = stepsOf(u, 'self');
    this.selfOpen(u, s, false);
    const m = await this.media.getOwned(userId, mediaId, 'avatar');
    if (!m) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Image not found');
    const next: LookStepState = { used: 0, fixed: false, url: m.url };
    await this.save(userId, 'self', next);
    return { who: 'self', steps: lookStepView(next, u.avatarUrl), mana: 0 };
  }

  /** 〔↶ ひとつ前の姿にもどす〕 (M-R338): the picture before the last step again; the steps used and their mana stay */
  async back(userId: string, who: LookStepWho, unlimited = false): Promise<LookStepResult> {
    const u = await this.user(userId);
    const s = stepsOf(u, who);
    // (a closed round is not moved either: its picture would only be worn through `fix`, refused the same way)
    if (who === 'self') this.selfOpen(u, s, unlimited);
    else this.batiOpen(u, unlimited);
    if (!canLookStepBack(s)) throw apiError(HttpStatus.CONFLICT, 'LOOK_STEPS_NO_BACK', 'もう前の姿はない');
    const next = backLookStep(s);
    const nu = await this.save(userId, who, next);
    return { who, steps: lookStepView(next, this.worn(nu, who)), mana: 0 };
  }

  /** 〔{bati}の姿はこれだ〕 / 〔この姿にする〕: the round is decided and its picture worn */
  async fix(userId: string, who: LookStepWho, origin: string, unlimited = false): Promise<LookStepResult & { me: Me }> {
    const u = await this.user(userId);
    const s = stepsOf(u, who);
    if (s.fixed) return { who, steps: lookStepView(s, this.worn(u, who)), mana: 0, me: toMe(u) };
    let mana = 0;
    if (who === 'bati') {
      this.batiOpen(u, unlimited);
      if (!u.batiImageUrl) throw apiError(HttpStatus.CONFLICT, 'NO_BATI', 'Not hatched yet');
      if (s.url && s.url !== u.batiImageUrl) await this.look.wearBati(userId, u, s.url, origin, true);
    } else {
      this.selfOpen(u, s, unlimited);
      const url = s.url ?? u.avatarUrl;
      if (!url) throw apiError(HttpStatus.CONFLICT, 'NO_LOOK', 'No look yet');
      const first = !lookConfirmedOf(u);
      // a member's later change: the profile look's mana before it is worn (402 NO_MANA stops it; nothing changed yet)
      let fee: { refund: () => Promise<unknown> } | null = null;
      if (!first && !unlimited && url !== u.avatarUrl) {
        mana = (await livePrices()).profileLook;
        fee = await this.ledger.charge(this.db, userId, 'profileLook');
      }
      if (url !== u.avatarUrl) {
        try {
          await this.look.wearLook(userId, url, origin, true);
        } catch (e) {
          // M-R340: a try that failed is never paid for — the look was not worn, its mana goes back (the screen asks again)
          await fee?.refund();
          throw e;
        }
      }
      // the first look: confirmed here, at the bowl of water (its mana: one charge per member, never twice)
      if (first) {
        const r = await this.look.confirmFirstLook(userId, origin, true);
        mana = r.mana;
      }
    }
    const next: LookStepState = { used: s.used, fixed: true, url: null };
    const nu = await this.save(userId, who, next);
    return { who, steps: lookStepView(next, this.worn(nu, who)), mana, me: toMe(nu) };
  }

  /** an Obolo Order member starts a new round from the look worn now (their own look, or the {bati} in the chat) */
  async open(userId: string, who: LookStepWho): Promise<LookStepResult> {
    const u = await this.user(userId);
    if (!activeMember(u)) throw lookLocked(u);
    const next: LookStepState = { ...EMPTY_LOOK_STEPS };
    const nu = await this.save(userId, who, next);
    return { who, steps: lookStepView(next, this.worn(nu, who)), mana: 0 };
  }
}
