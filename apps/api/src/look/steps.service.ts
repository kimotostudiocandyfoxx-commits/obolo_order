import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { LOOK_CAPTION_PROMPT, lookGachaPromptV2, lookGachaPromptV3, lookGachaPromptV1plus, parseLookCaption, lookEditOf, lookGachaPrompt, lookStepPrompt, moderateLookWish, moderateOwnLookWish, type GeneratedImage, type ImageProvider, type LlmProvider } from '@obolo/ai';
import {
  afterLookStep,
  backLookStep,
  canLookStep,
  canLookStepBack,
  EMPTY_LOOK_STEPS,
  gachaArchetype, gachaArchetypesOf, gachaV2ArchetypesOf, gachaV3ArchetypesOf, gachaV1plusArchetypesOf, isV1plusArchetype, leanOf, type LookLean, LOOK_ANIMAL_KEY, LOOK_V3_PROPORTION_REF, LOOK_V3_BODY_DEFAULT, type LookBody, type LookGen,
  gachaPullsOf,
  AC_CHOSEN_KEY,
  AC_LOOKS_KEY,
  acLooksOf,
  acPersonaType,
  acPersonaTypesOf,
  LOOK_GACHA_KEY,
  BATI_TOUCH_COLOUR_KEY,
  BATI_TOUCH_PLANET_KEY,
  LOOK_GACHA_MAX_PULLS,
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
  type P7Set,
} from '@obolo/shared';
import { eq, sql } from 'drizzle-orm';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { apiError } from '../common/errors';
import { Database } from '../db/db';
import { users } from '../db/schema';
import { AppConfig, CONFIG } from '../config';
import { LLM, LOOK_GACHA_IMAGES, LOOK_STEP_IMAGES } from '../infra/tokens';
import { SkinFilter } from '../media/skin';
import { Persona7Service } from './persona7.service';
import { chooseKey, KEY_WORDS, onKey, type KeyName } from '../media/keying';
import { MediaService } from '../media/media.service';
import { activeMember, isTester } from '../users/tester';
import { toMe } from '../users/users.service';
import { canUseMedia } from '../voice/media-consent';
import { costScope } from '../wallet/cost-scope';
import { LedgerService } from '../wallet/ledger.service';
import { livePrices } from '../wallet/price-book';
import { LOOK_STEP_MIN_CHANGE, pictureChange } from './change';
import { batiLookLocked, batiRoundLockedOf, lookConfirmedOf, lookLocked, lookLockedOf } from './lock';
import { AdaptivePool, eachOnceMore } from './gacha-pool';
import { LookService } from './look.service';
import { AcPersonaService } from './ac-persona.service';

type Row = typeof users.$inferSelect;

/** the screen's words when a picture could not be made or cut cleanly (nothing taken, nothing counted) */
export const LOOK_AGAIN = 'うまく描けなかった……もういちど';
/** client 2026-12-01: a resident's free pulls are used up (LOOK_GACHA_MAX_PULLS) */
export const LOOK_GACHA_DONE = '、、、器の水は、もう眠ってしまった。用意された姿から、選んでくれ。';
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
 *  - `gacha` / `base` (client 2026-12-01, shared lookGacha.ts): the own-look planet gacha — all 8 archetypes of the
 *    chosen planet, in the chosen colour, from the photo (or the words), painted and cut at once and handed over as each
 *    is ready; free ('lookGachaFirst', absorbed; no re-roll); the one chosen becomes the round's picture (`base`) and is
 *    decided at once (`fix`). The four-touch pick4 is retired.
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
/** client 2026-12-08 (v3): the grey 4.5-head silhouette (apps/api/assets; made by scripts/look-lab/mk-proportion-ref.py) */
let proportion: Promise<GeneratedImage> | null = null;
const proportionRef = () => (proportion ??= readFile(resolve(__dirname, '../../assets', LOOK_V3_PROPORTION_REF)).then((data) => ({ data, mime: 'image/png' })));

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
    @Optional() @Inject(CONFIG) private readonly cfg?: AppConfig,
    /** client 2026-12-12 (AC art, step 3): the AC persona's gacha (generation 'ac', behind its switch) */
    @Optional() private readonly personas?: AcPersonaService,
    /** client 2026-12-13 (persona v7): the member's face on our painted bodies (generation 'p7', behind its switch) */
    @Optional() private readonly p7?: Persona7Service,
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
    // a tester (TESTER_EMAILS) makes the own look again whenever (client 2026-12-01: 「もうすでに決まった」 blocked the test)
    if (unlimited || isTester(u)) return;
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

  /** client 2026-12-08: the own-look gacha's generation, so the screen knows before the pull whether to ask for the animal (v3) */
  gachaGen(): LookGen {
    return this.cfg?.LOOK_GEN ?? 'v1';
  }
  /** client 2026-12-12: the member's own — 'ac' while their AC persona is on */
  async gachaGenOf(userId: string): Promise<LookGen> {
    if (this.p7?.on(await this.user(userId).catch(() => null))) return 'p7';
    if (this.personas && this.personas.gachaOn(await this.user(userId).catch(() => null))) return 'ac';
    return this.gachaGen();
  }

  async info(userId: string): Promise<LookStepsInfo> {
    const u = await this.user(userId);
    const p = await livePrices();
    return {
      bati: lookStepView(stepsOf(u, 'bati'), u.batiImageUrl),
      self: lookStepView(stepsOf(u, 'self'), u.avatarUrl),
      prices: { step: p.lookStep, fix: p.profileLook, birth: p.batiBirth },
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
   * D03-S004 (client 2026-12-01): one pull of the own-look planet gacha — ALL 8 archetypes of the chosen planet
   * (gachaArchetypesOf), in the chosen colour, from the photo (never stored, M-R148) or — no photo may be used (canUseMedia
   * false, M-R250) — from the look described in words (moderateOwnLookWish). The 8 are painted at once (LOOK_GACHA_MODEL,
   * 3:4, each on its own key colour: gachaKey, M-R370) through a small pool (AdaptivePool: 8 at once, 4 once Runware refused
   * a burst) and each is cut out as soon as it is painted (the shared model-first cut ladder through
   * LookService.cutOrNothing), skin-filtered, stored, and handed to `onLook` (the screen shows it at once). A look that was
   * not painted or not cut cleanly is painted once more, then left out. Free for the member (absorbed: 'lookGachaFirst');
   * a resident has LOOK_GACHA_MAX_PULLS pulls (409 LOOK_GACHA_DONE after them); a pull that brought nothing is not counted.
   */
  async gacha(userId: string, body: LookGachaBody, origin: string, unlimited = false, onLook?: (c: LookGachaCandidate) => void): Promise<LookGachaResult> {
    const u = await this.user(userId);
    this.selfOpen(u, { ...EMPTY_LOOK_STEPS }, unlimited);
    if (body.photo && !canUseMedia(u)) throw apiError(HttpStatus.FORBIDDEN, 'PHOTO_NOT_ALLOWED', 'A photo cannot be used for this account');
    const wish = (body.wish ?? '').trim();
    if (!body.photo && !wish) throw apiError(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'A photo or a wish is needed');
    const pulls = gachaPullsOf(u.onboardingJson);
    if (!unlimited && pulls >= LOOK_GACHA_MAX_PULLS) throw apiError(HttpStatus.CONFLICT, 'LOOK_GACHA_DONE', LOOK_GACHA_DONE);
    if (wish && !body.photo) {
      // one's own look (client 2026-11-30): the own-look check, with OBOLON's reason when refused
      const m = await moderateOwnLookWish(wish, this.llm);
      if (m.flagged) throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'MODERATION', lookRefusalLine(m.categories[0], 'self'));
    }
    const refs: GeneratedImage[] = body.photo ? [{ data: Buffer.from(body.photo.data, 'base64'), mime: body.photo.mime }] : [];
    const painter = this.gachaPainter ?? this.painter;
    // client 2026-12-13 (persona v7): the set's 8 bodies with the member's face (a photo is needed: no face, no persona)
    if (refs.length && this.p7?.on(u)) {
      const t0p = Date.now();
      const r = await costScope.run({ ...costScope.get(), userId, feature: 'lookGachaFirst', kind: undefined, paid: false }, () =>
        // client 2026-12-14: KIMORIN's hood first for everyone; the 16 types only once unlocked
        this.p7!.pull(userId, origin, refs[0], body.set as P7Set | undefined, onLook, !this.p7!.typesOn(u) && this.p7!.startReady()),
      );
      this.log.log(`look gacha p7 of ${userId} (${r.set}): ${r.candidates.length} (${r.fresh} new) in ${((Date.now() - t0p) / 1000).toFixed(1)} s`);
      if (!r.candidates.length) return { candidates: [], pulls, gen: 'p7', set: r.set };
      // a pull that only showed the personas already made is not counted
      const cur = await this.user(userId);
      const j: Record<string, string> = { ...((cur.onboardingJson ?? {}) as Record<string, string>), [stepsKey('self')]: JSON.stringify({ ...EMPTY_LOOK_STEPS, back: [] }), ...(r.fresh ? { [LOOK_GACHA_KEY]: String(pulls + 1) } : {}), [BATI_TOUCH_COLOUR_KEY]: String(body.colour), [BATI_TOUCH_PLANET_KEY]: String(body.planet) };
      delete j[AC_LOOKS_KEY];
      await this.db.write.update(users).set({ onboardingJson: j, updatedAt: new Date() }).where(eq(users.id, userId));
      return { candidates: r.candidates, pulls: pulls + (r.fresh ? 1 : 0), gen: 'p7', set: r.set };
    }
    // client 2026-12-08 (LOOK_GEN=v2): the 8 nuance designs, a short identity caption written from the photo and a private
    // style guess (only picks the lean; never shown, never stored) and the member's own lean when they chose one
    // client 2026-12-08 (LOOK_GEN=v3): the same, with the member's animal, looks only, and the 4.5-head silhouette given
    // to the painter as a proportion-only reference (the last reference picture)
    // client 2026-12-09 (LOOK_GEN=v1plus): the v1 line made great — curated designs per planet and lean (shared
    // lookGachaV1plus.ts), the colour as an accent only; a planet not curated yet keeps its v1 archetypes
    // client 2026-12-12 (AC art, step 3): with the AC persona on (AC_PERSONA=on, or a tester's own), the pull paints the
    // planet's AC persona types (shared acPersonaTypesOf: the design's table, 8 per planet) — the pick IS the member's
    // standing persona (AcPersonaService then only finds its palm and paints the flying pose)
    const acOn = !!this.personas?.gachaOn(u);
    const gen: LookGen = acOn ? 'ac' : this.cfg?.LOOK_GEN === 'v3' ? 'v3' : this.cfg?.LOOK_GEN === 'v2' ? 'v2' : this.cfg?.LOOK_GEN === 'v1plus' ? 'v1plus' : 'v1';
    const v2 = gen !== 'v1' && gen !== 'ac';
    const body3 = (body.body as LookBody | undefined) ?? LOOK_V3_BODY_DEFAULT;
    const shape = gen === 'v3' && body3 === 'sd45' ? await proportionRef().catch(() => null) : null;
    let caption = '';
    let guess: 'masc' | 'fem' | 'neutral' = 'neutral';
    if (v2 && refs.length && this.llm.perceive) {
      try {
        const c = parseLookCaption(await this.llm.perceive(refs[0], LOOK_CAPTION_PROMPT));
        caption = c.caption;
        guess = c.presentation;
      } catch (e) {
        this.log.warn(`look gacha caption: ${String(e).slice(0, 160)}`);
      }
    }
    const lean = leanOf(body.lean as LookLean | undefined, guess);
    const all = gen === 'ac' ? acPersonaTypesOf(body.planet) : gen === 'v3' ? gachaV3ArchetypesOf(body.planet) : gen === 'v1plus' ? gachaV1plusArchetypesOf(body.planet, lean) : v2 ? gachaV2ArchetypesOf(body.planet) : gachaArchetypesOf(body.planet);
    const pool = new AdaptivePool();
    const t0 = Date.now();
    const sec = (t: number) => ((t - t0) / 1000).toFixed(1);
    const one = async (archetype: string, i: number, attempt: number): Promise<LookGachaCandidate | null> => {
      const ac = gen === 'ac' ? acPersonaType(archetype) : undefined;
      const { prompt, key } = ac
        ? { prompt: '', key: ac.colour === 'green' ? 'magenta' : 'green' }
        : gen === 'v3'
          ? lookGachaPromptV3({ archetype, colour: body.colour, animal: body.animal, photo: refs.length > 0, wish, lean, caption, variant: i, body: body3, proportionRef: !!shape })
          : gen === 'v1plus'
            ? isV1plusArchetype(archetype)
              ? lookGachaPromptV1plus({ archetype, colour: body.colour, photo: refs.length > 0, wish, caption })
              : lookGachaPrompt({ archetype, colour: body.colour, photo: refs.length > 0, wish })
            : v2
              ? lookGachaPromptV2({ archetype, colour: body.colour, photo: refs.length > 0, wish, lean, caption, variant: i })
              : lookGachaPrompt({ archetype, colour: body.colour, photo: refs.length > 0, wish });
      const painted0 = await pool.run(() =>
        ac ? this.personas!.gachaPaint({ type: ac, photo: refs[0], wish, key, variant: i + attempt * 10 }) : painter.generate(prompt, i + attempt * 10, shape ? [...refs, shape] : refs),
      );
      // client 2026-12-02: a background that is not the flat key (a glow, a gradient) is painted flat before the cut
      const img = await this.look.flatKey(painted0, key as KeyName, `look gacha ${archetype} of ${userId}`);
      const painted = Date.now();
      const cut = await this.look.cutOrNothing(img, 768, key as KeyName, `look gacha ${archetype} of ${userId}`);
      this.log.log(`look gacha ${archetype} (${body.colour}, ${key}${attempt ? ', again' : ''}): painted at ${sec(painted)} s, cut ${((Date.now() - painted) / 1000).toFixed(1)} s${cut.png ? '' : ' — not clean'}`);
      if (!cut.png) return null;
      // 命令文A + the local filter (client 2026-12-01): only the skin is smoothed; no face found, the look as cut
      let png = cut.png;
      if (this.skin) {
        const f = await this.skin.apply(png);
        png = f.png;
        this.log.log(`look gacha ${archetype}: skin filter ${f.face ? `${(f.skin * 100).toFixed(1)} %` : 'no face'} in ${f.ms} ms`);
      }
      const m = await this.media.storeImage(userId, 'avatar', 'image/png', png, origin);
      return { id: m.id, url: m.url, archetype, place: i };
    };
    const run = () =>
      eachOnceMore(
        all.map((a, i) => ({ id: a.id, i })),
        (a, attempt) => one(a.id, a.i, attempt),
        (c) => onLook?.(c),
        (a, attempt, e) => this.log.warn(`look gacha ${a.id}: ${e ? String(e).slice(0, 200) : 'not cut cleanly'}${attempt ? ' — left out' : ', painted once more'}`),
      );
    const candidates = await costScope.run({ ...costScope.get(), userId, feature: 'lookGachaFirst', kind: undefined, paid: false }, run);
    this.log.log(`look gacha of ${userId} (${body.planet}, ${body.colour}, pull ${pulls + 1}): ${candidates.length}/${all.length} in ${sec(Date.now())} s${pool.narrowed ? ` (narrowed to ${pool.limit} at once)` : ''}`);
    const genOut = gen !== 'v1' ? { gen } : {};
    if (!candidates.length) return { candidates, pulls, ...genOut };
    // a new pull starts the round over; counted on the account
    const cur = await this.user(userId);
    const j: Record<string, string> = { ...((cur.onboardingJson ?? {}) as Record<string, string>), [stepsKey('self')]: JSON.stringify({ ...EMPTY_LOOK_STEPS, back: [] }), [LOOK_GACHA_KEY]: String(pulls + 1), [BATI_TOUCH_COLOUR_KEY]: String(body.colour), [BATI_TOUCH_PLANET_KEY]: String(body.planet), ...(gen === 'v3' && body.animal ? { [LOOK_ANIMAL_KEY]: String(body.animal) } : {}) };
    // the AC looks of this pull (url → type): the pick's type, and its picture as the standing persona
    if (gen === 'ac') j[AC_LOOKS_KEY] = JSON.stringify(Object.fromEntries(candidates.map((c) => [c.url, c.archetype])));
    else delete j[AC_LOOKS_KEY];
    await this.db.write.update(users).set({ onboardingJson: j, updatedAt: new Date() }).where(eq(users.id, userId)).returning();
    return { candidates, pulls: pulls + 1, ...genOut };
  }

  /**
   * client 2026-12-01: 〔{planet}の8つの姿から選ぶ〕 after a pull that could not be made (or no pulls left) — one of the
   * chosen planet's own 8 archetypes as the made look shows it (the web's /look/gacha/demo/<id>.webp), stored as the
   * member's avatar picture so `base` / `fix` take it like a pulled one (the old preset forms were too far from it)
   */
  async preset(userId: string, archetype: string, origin: string): Promise<LookGachaCandidate> {
    const u = await this.user(userId);
    this.selfOpen(u, { ...EMPTY_LOOK_STEPS }, false);
    if (!gachaArchetype(archetype)) throw apiError(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Unknown archetype');
    const web = (this.cfg?.WEB_ORIGIN ?? 'https://www.obolo.life').replace(/\/$/, '');
    const r = await fetch(`${web}/look/gacha/demo/${archetype}.webp`);
    if (!r.ok) throw apiError(HttpStatus.BAD_GATEWAY, 'PRESET_MISSING', 'The picture could not be read');
    const m = await this.media.storeImage(userId, 'avatar', 'image/webp', Buffer.from(await r.arrayBuffer()), origin);
    return { id: m.id, url: m.url, archetype };
  }

  /** the look chosen out of a pull becomes the picture of one's own round (then `fix` decides it) */
  async base(userId: string, mediaId: string): Promise<LookStepResult> {
    const u = await this.user(userId);
    const s = stepsOf(u, 'self');
    this.selfOpen(u, s, false);
    const m = await this.media.getOwned(userId, mediaId, 'avatar');
    if (!m) throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Image not found');
    const next: LookStepState = { used: 0, fixed: false, url: m.url };
    await this.save(userId, 'self', next);
    // client 2026-12-12: an AC gacha look chosen — its type is the member's persona type (kept through the round's steps)
    const acType = acLooksOf((u.onboardingJson ?? {}) as Record<string, unknown>)[m.url];
    if (acType) await this.db.write.update(users).set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${AC_CHOSEN_KEY}]::text[], to_jsonb(${acType}::text), true)` }).where(eq(users.id, userId));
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
