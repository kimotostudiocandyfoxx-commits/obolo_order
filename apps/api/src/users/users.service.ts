import { HttpStatus, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  canInvite,
  INVITE_FROM_KEY,
  EMPTY_ATELIER,
  JOURNEY_DONE,
  JOURNEY_EIGHT_KEY,
  planetIsOpen,
  nextJourneyDay,
  JOURNEY_PAYMENT,
  JOURNEY_WAIT_MS,
  waitStartOf,
  journeyWaitSkippable,
  MONTHLY_GRANT_MANA,
  type AtelierLayout,
  type CompleteJourneyDayBody,
  type CompleteLap2Body,
  LAP2,
  LAP2_WAIT_MS,
  lap2Done,
  lap2OpensAt,
  type Locale,
  type Me,
  type UpdateProfileBody,
  isChild,
  batiEggState,
  type BatiVoiceState,
  MEDIA_CONSENT_VERSION,
  kororinOf,
  BIRTH_YEAR_REQUIRED_WORDS,
  birthYearOf,
  cleanReading,
  hasKanji,
  hasLiveSubscription,
  isMinorPayer,
  type InviterView,
  D02_SKIPPED_KEY,
  mvHandsOf,
  mvPosesOf, acPersonaViewOf, p7StartBack } from '@obolo/shared';
import { and, eq, isNull, ne } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { canUseMedia } from '../voice/media-consent';
import { Database } from '../db/db';
import { users, wallets } from '../db/schema';
import { LedgerService } from '../wallet/ledger.service';
import { activeBati, batiSummaries, batiViewExtra, lookHistory } from '../look/batis';
import { talkLookOf } from '../look/talk';
import { figuresOf, wingsOf } from '../look/figures';
import { lookBackOf, lookLockedOf } from '../look/lock';
import { activeMember, isTester } from './tester';
import { grantUpToCeiling } from '../billing/ceiling';
import { orderNoticeForMe } from '../billing/order-pass.service';

/** Bati's expression pictures, kept in onboardingJson['bati.faces'] (JSON) */
function batiFaces(j: Record<string, string> | null): Partial<Record<string, string>> | undefined {
  try {
    return j?.['bati.faces'] ? (JSON.parse(j['bati.faces']) as Record<string, string>) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * When the day after the first journey opens (M-R231; "day 9" while the journey was eight days, app day 12 since
 * M-R341): kept in users.bati_egg_at when the first journey's last day is finished (+ the day's wait); before that, the
 * Sun day finished → its wait. An account already past the journey with none saved gets it on
 * its first open after this update (getMe: + the day's wait — the 2nd egg the next morning, not at once); until then
 * null (not yet).
 */
export function day9At(u: typeof users.$inferSelect): number | null {
  if (u.batiEggAt) return u.batiEggAt.getTime();
  if (u.journeyDay === JOURNEY_PAYMENT && u.journeyCompletedAt) return u.journeyCompletedAt.getTime() + JOURNEY_WAIT_MS;
  return null;
}

/** client 2026-11-27 (shared birthYear.ts): the year is asked before anything else — 428, the web's start screen asks it */
export const birthYearRequired = () => apiError(HttpStatus.PRECONDITION_REQUIRED, 'BIRTH_YEAR_REQUIRED', BIRTH_YEAR_REQUIRED_WORDS);
/** the journey (a day finished, the next day begun, a members' day finished) never moves on for an account with no birth year */
export function mustHaveBirthYear(u: Pick<typeof users.$inferSelect, 'onboardingJson'>): void {
  if (!birthYearOf(u.onboardingJson)) throw birthYearRequired();
}

export function toMe(u: typeof users.$inferSelect): Me {
  return {
    id: u.id,
    email: u.email,
    handle: u.handle,
    displayName: u.displayName,
    nameReading: u.nameReading ?? null,
    bio: u.bio,
    country: u.country,
    locale: u.locale as Locale,
    subscriptionStatus: u.subscriptionStatus as Me['subscriptionStatus'],
    // client 2026-11-29: prepaid Order passes, the notice before one ends, the under-18 guardian check before paying
    orderUntil: u.orderUntil?.toISOString() ?? null,
    orderNotice: orderNoticeForMe(u),
    payGuardianNeeded: isMinorPayer(birthYearOf(u.onboardingJson)) && !u.payGuardianAt,
    journeyDay: u.journeyDay,
    journeyCompletedAt: u.journeyCompletedAt?.toISOString() ?? null,
    invitedByName: u.invitedByName,
    dachiAt: u.dachiAt?.toISOString() ?? null,
    invitedByMessage: u.invitedByMessage ?? null,
    neoForm: u.neoForm,
    avatarUrl: u.avatarUrl,
    lookStandee: (u.onboardingJson as Record<string, string> | null)?.['look.standee'] ?? null,
    lookChibi: (u.onboardingJson as Record<string, string> | null)?.['look.chibi'] ?? null,
    lookIcon: (u.onboardingJson as Record<string, string> | null)?.['look.icon'] ?? null,
    // client 2026-11-25: the look from behind (made with the talk's pictures), and whether the look can be changed now
    lookBack: lookBackOf(u),
    // M-R398 (client 2026-12-02): the persona's pose cut-outs for the Saturn MV (made once when the look is confirmed)
    mvPoses: mvPosesOf(u.onboardingJson as Record<string, unknown> | null),
    acPersona: acPersonaViewOf(u.onboardingJson as Record<string, unknown> | null, u.avatarUrl),
    mvHands: mvHandsOf(u.onboardingJson as Record<string, unknown> | null),
    lookLocked: lookLockedOf(u),
    // M-R232〜M-R235: the look in the side-by-side talk (made in the background when the look was decided)
    talk: talkLookOf((u.onboardingJson ?? {}) as Record<string, string>, 'me', u.avatarUrl),
    // M-R223: the looks worn so far (the one worn now last when it was never noted)
    lookHistory: (() => {
      const urls = lookHistory(u.onboardingJson as Record<string, string> | null).map((h) => h.url);
      return u.avatarUrl && !urls.includes(u.avatarUrl) ? [...urls, u.avatarUrl] : urls;
    })(),
    birthYear: Number((u.onboardingJson as Record<string, string> | null)?.['birthYear']) || null,
    child: isChild(Number((u.onboardingJson as Record<string, string> | null)?.['birthYear']) || null),
    bati: u.batiFood
      ? {
          food: u.batiFood,
          name: u.batiName,
          imageUrl: u.batiImageUrl,
          stand: !!(u.onboardingJson as Record<string, string> | null)?.['bati.stand'],
          faces: batiFaces(u.onboardingJson),
          talk: talkLookOf((u.onboardingJson ?? {}) as Record<string, string>, 'bati', u.batiImageUrl),
          // M-R215 / M-R217: which one, its egg, personality, 一人称 / 呼び方, the card
          ...(() => {
            const r = activeBati(u);
            return r ? batiViewExtra(r) : {};
          })(),
        }
      : null,
    batis: batiSummaries(u),
    // M-R231: the 2nd hatches on the app's day 9, the 3rd on day 16 (members and residents alike)
    batiEgg: batiEggState({ born: batiSummaries(u).length, journeyDay: u.journeyDay, day9At: day9At(u) }),
    // M-R355: invitations from the day after the Eclipse (shared canInvite; the API refuses the same way)
    canInvite: canInvite({ orderedAt: u.orderedAt, subscriptionStatus: u.subscriptionStatus, tester: isTester(u), journeyDay: u.journeyDay, story: u.onboardingJson as Record<string, string> | null }),
    orderedAt: u.orderedAt?.toISOString() ?? null,
    cancelAtPeriodEnd: u.cancelAtPeriodEnd,
    currentPeriodEnd: u.currentPeriodEnd?.toISOString() ?? null,
    voices: { self: !!u.voiceSelfId, bati: !!u.voiceBatiId, selfSings: !!u.voiceSelfUrl, kororin: !!u.voiceKororinId, batiState: (u.voiceBatiState as BatiVoiceState | null) ?? (u.voiceBatiId ? 'ready' : 'none') },
    consent: u.consentVersion && u.consentAt ? { version: u.consentVersion, at: u.consentAt.toISOString(), guardian: u.guardianConsentVersion === u.consentVersion && !!u.guardianConsentAt, media: (u.onboardingJson as Record<string, string> | null)?.['consent.media'] !== '0' } : null,
    mediaOk: canUseMedia(u),
    look: u.lookJson ?? null,
    puniPic: u.puniPicUrl ?? null,
    chibiPic: u.chibiPicUrl ?? null,
    // client 2026-11-25: the look's figures on every home planet
    planetFigures: figuresOf(u.planetFigures, u.avatarUrl),
    // 03 §1: where the Jupiter figure is cut into wings and body (null: the default cut)
    figureWings: wingsOf(u.planetFigures, u.avatarUrl),
    kororin: kororinOf({ pic: u.kororinPic }),
    butterfly: u.butterflyUrl ?? null,
    story: Object.fromEntries(Object.entries(u.onboardingJson ?? {}).filter(([k]) => /^(d\d+|l2|sys)\./.test(k))),
    // the tester entrance (users/tester.ts): only when the server's allowlist names this account
    ...(isTester(u) ? { tester: true } : {}),
    createdAt: u.createdAt.toISOString(),
  };
}

const TESTER_MANA_CAP = 8888;

/**
 * The first journey's look in the story values (client playtest 2026-11-30): its confirmation ('look.confirmed',
 * 'look.confirmed.mana'), the rounds of steps of the own look and of {bati} ('steps.self', 'steps.bati') and the day-2
 * look answer ('d2.look'). A jump back to day 1 or 2 forgets them, so day 2's look-making runs fresh.
 */
// gacha.self (client 2026-12-01): the own-look gacha's pulls too, so a tester's day 2 can call it again
export const FIRST_LOOK_KEYS = /^(look\.confirmed(\..*)?|steps\.(self|bati)|d2\.look|gacha\.self)$/;

@Injectable()
export class UsersService {
  constructor(
    private readonly db: Database,
    private readonly ledger: LedgerService,
  ) {}

  /** an Obolo Order's gem fills each month (88). One key per user per month, so webhooks repeating is harmless. */
  /**
   * M-R352 (D04-S007): the inviter on the Moon plaza — their name, their space look (standing picture first, else the
   * look) and the note they wrote on the invitation. null when nobody invited (an operator invitation) or they are gone.
   */
  /** the id of the member who invited this one (null: none, or gone) */
  async inviterId(userId: string): Promise<string | null> {
    const [me] = await this.db.read.select({ by: users.invitedByUserId }).from(users).where(eq(users.id, userId));
    if (!me?.by) return null;
    const [u] = await this.db.read.select({ deletedAt: users.deletedAt }).from(users).where(eq(users.id, me.by));
    return u && !u.deletedAt ? me.by : null;
  }

  async inviter(userId: string): Promise<InviterView | null> {
    const [me] = await this.db.read.select({ by: users.invitedByUserId, name: users.invitedByName, note: users.invitedByMessage }).from(users).where(eq(users.id, userId));
    if (!me?.by) return null;
    const [u] = await this.db.read.select({ name: users.displayName, look: users.avatarUrl, onboarding: users.onboardingJson, deletedAt: users.deletedAt }).from(users).where(eq(users.id, me.by));
    if (!u || u.deletedAt) return null;
    const standee = (u.onboarding as Record<string, string> | null)?.['look.standee'] ?? null;
    // M-R398: their own pose cut-outs (made as a user) for the invitee's Saturn MV; none: the MV without them
    // client 2026-12-03: their own back view (of the look they wear now), for the walk to the rocket on day 3
    const j = (u.onboarding ?? {}) as Record<string, string>;
    const back = j['look.back'] && j['look.back.of'] === u.look ? j['look.back'] : null;
    return { name: me.name ?? u.name ?? '', look: standee ?? u.look ?? null, note: me.note ?? null, mvPoses: mvPosesOf(u.onboarding as Record<string, unknown> | null), mvHands: mvHandsOf(u.onboarding as Record<string, unknown> | null), back };
  }

  async grantMonth(userId: string, at = new Date()) {
    const month = at.toISOString().slice(0, 7);
    // client 2026-11-29: the grant stops at MANA_BALANCE_MAX
    await this.db.write.transaction((tx) =>
      grantUpToCeiling(this.ledger, tx, { userId, delta: MONTHLY_GRANT_MANA, reason: 'monthly_grant', idempotencyKey: `monthly:${userId}:${month}` }),
    );
  }

  /**
   * 〔マナ +88〕 on the tester panel: 88 more mana (reason demo_grant), refused once the wallet holds 8,888 or more so a
   * stuck finger cannot pile it up. Testers only (TesterService guards).
   */
  async addTesterMana(userId: string) {
    await this.db.write.transaction(async (tx) => {
      const [w] = await tx.select({ bal: wallets.manaBalance }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
      if (w && w.bal >= TESTER_MANA_CAP) throw apiError(HttpStatus.CONFLICT, 'TESTER_MANA_CAP', 'Enough mana already');
      await this.ledger.applyMana(tx, { userId, delta: MONTHLY_GRANT_MANA, reason: 'demo_grant', idempotencyKey: `tester:${userId}:${randomUUID()}` });
    });
  }

  /**
   * M-R247: the start-of-app agreement (terms, privacy, and that photos and voice make only the member's look and
   * {bati}). Only the current version can be agreed to; it is kept with the time.
   * M-R252: with the branch of the start screen — `media: false` (under 13 / no year, 13〜15 without the guardian) is
   * kept as onboarding_json['consent.media'] = '0', so the photo and voice stay off whatever year is given later; and
   * the year asked there, kept once as onboarding_json.birthYear (the same field and rule as PATCH /me, M-R150).
   */
  async consent(userId: string, version: string, guardian = false, opts: { media?: boolean; birthYear?: number | null } = {}): Promise<Me> {
    if (version !== MEDIA_CONSENT_VERSION) throw apiError(HttpStatus.CONFLICT, 'CONSENT_OUTDATED', 'Please read the current terms');
    const now = new Date();
    const noMedia = opts.media === false;
    // M-R248: the guardian's line (13〜15) is kept with the same version; not ticked (or the branch without media) = none
    const g = guardian && !noMedia ? { guardianConsentVersion: version, guardianConsentAt: now } : { guardianConsentVersion: null, guardianConsentAt: null };
    const cur = ((await this.load(userId)).onboardingJson ?? {}) as Record<string, string>;
    const json: Record<string, string> = { ...cur };
    if (noMedia) json['consent.media'] = '0';
    else delete json['consent.media'];
    if (!cur.birthYear && opts.birthYear) json.birthYear = String(opts.birthYear);
    // client 2026-11-27: nobody agrees (and so goes on) without the year they were born — 〔答えない・分からない〕 is gone
    if (!birthYearOf(json)) throw birthYearRequired();
    const [nu] = await this.db.write
      .update(users)
      .set({ consentVersion: version, consentAt: now, ...g, onboardingJson: json, updatedAt: now })
      .where(eq(users.id, userId))
      .returning();
    if (!nu) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'User not found');
    return toMe(nu);
  }

  async getMe(userId: string): Promise<Me> {
    const [u] = await this.db.write.select().from(users).where(and(eq(users.id, userId), isNull(users.deletedAt)));
    if (!u) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'User not found');
    // M-R231: past the first journey with no day 9 saved (an account from before): it starts now — the next morning
    if (u.journeyDay >= JOURNEY_DONE && !u.batiEggAt && u.batiFood) {
      const [nu] = await this.db.write
        .update(users)
        .set({ batiEggAt: new Date(Date.now() + JOURNEY_WAIT_MS) })
        .where(eq(users.id, userId))
        .returning();
      if (nu) return toMe(nu);
    }
    return toMe(u);
  }

  async updateMe(userId: string, body: UpdateProfileBody): Promise<Me> {
    if (body.handle) {
      const [taken] = await this.db.write
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.handle, body.handle), ne(users.id, userId)));
      if (taken) throw apiError(HttpStatus.CONFLICT, 'HANDLE_TAKEN', 'This handle is already taken');
    }
    const { look, birthYear, nameReading, ...rest } = body;
    // M-R350: a name with kanji comes with its reading (katakana); a new name without one clears the old reading
    const reading = await this.readingFor(userId, body.displayName, nameReading);
    // the birth year is set once (M-R150): the child settings must not be switched off later by the member
    const cur = birthYear !== undefined ? ((await this.load(userId)).onboardingJson ?? {}) as Record<string, string> : null;
    const year = cur && !cur.birthYear && birthYear !== undefined ? { onboardingJson: { ...cur, birthYear: String(birthYear) } } : {};
    const [u] = await this.db.write
      .update(users)
      .set({ ...rest, ...year, ...reading, ...(look !== undefined ? { lookJson: look } : {}), updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return toMe(u);
  }

  /** the reading to keep with a name change (M-R350): {} = unchanged; a name with kanji and no reading is refused */
  private async readingFor(userId: string, displayName: string | undefined, nameReading: string | null | undefined): Promise<{ nameReading?: string | null }> {
    if (displayName === undefined && nameReading === undefined) return {};
    const name = displayName ?? (await this.load(userId)).displayName;
    const r = cleanReading(name, nameReading);
    if (hasKanji(name) && !r) {
      // the same name again without its reading (an older app): the kept reading stays
      if (displayName !== undefined && nameReading === undefined && (await this.load(userId)).displayName === name) return {};
      throw apiError(HttpStatus.BAD_REQUEST, 'NAME_READING_REQUIRED', '漢字の名前は、読み方（カタカナ）も入れてね');
    }
    return { nameReading: r };
  }

  /**
   * Client 2026-12-09: the Moon DJ booth's mode and finished lessons, kept per member so another device starts where this
   * one left off. Stored as one small JSON string under onboardingJson.dj_booth (no new column). A save merges: the
   * mode given wins, finished lessons only ever grow (two devices can't undo each other).
   */
  async getDjBooth(userId: string): Promise<DjBoothPrefs> {
    const u = await this.load(userId);
    return readDjBooth(u.onboardingJson?.dj_booth);
  }

  async saveDjBooth(userId: string, body: { mode: DjBoothPrefs['mode']; done: number[]; stars?: Record<string, number>; asked?: string | null }): Promise<DjBoothPrefs> {
    const u = await this.load(userId);
    const kept = readDjBooth(u.onboardingJson?.dj_booth);
    const stars = { ...kept.stars };
    for (const [k, v] of Object.entries(body.stars ?? {})) stars[k] = Math.max(stars[k] ?? 0, v);
    const asked = [kept.asked, body.asked ?? null].filter((x): x is string => !!x).sort().pop() ?? null;
    const next: DjBoothPrefs = { mode: body.mode, done: [...new Set([...kept.done, ...body.done])].sort((a, b) => a - b), stars: readStars(stars), asked };
    const json = { ...(u.onboardingJson ?? {}), dj_booth: JSON.stringify(next) };
    await this.db.write.update(users).set({ onboardingJson: json, updatedAt: new Date() }).where(eq(users.id, userId));
    return next;
  }

  /**
   * Uranus: your atelier. M-R341: Uranus is visited on the first journey's day 10, before becoming Obolo Order — the
   * atelier opens with the planet (planetIsOpen), a member or not (before: ORDER members only).
   */
  async getAtelier(userId: string): Promise<AtelierLayout> {
    const u = await this.load(userId);
    if (!activeMember(u) && !planetIsOpen('uranus', u.journeyDay)) throw apiError(HttpStatus.FORBIDDEN, 'ORDER_REQUIRED', 'The atelier opens with Uranus (day 10)');
    return u.atelierJson ?? EMPTY_ATELIER;
  }

  async saveAtelier(userId: string, layout: AtelierLayout): Promise<AtelierLayout> {
    const u = await this.load(userId);
    if (!activeMember(u) && !planetIsOpen('uranus', u.journeyDay)) throw apiError(HttpStatus.FORBIDDEN, 'ORDER_REQUIRED', 'The atelier opens with Uranus (day 10)');
    await this.db.write.update(users).set({ atelierJson: layout, updatedAt: new Date() }).where(eq(users.id, userId));
    return layout;
  }

  private async load(userId: string) {
    const [u] = await this.db.write.select().from(users).where(eq(users.id, userId));
    if (!u) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'User not found');
    return u;
  }

  /** one sys.<key> answer as kept (users.onboarding_json), without the rest of Me (the changeables read the bubble colour) */
  async sysAnswer(userId: string, key: string): Promise<string | null> {
    const v = (await this.load(userId)).onboardingJson?.[`sys.${key}`];
    return typeof v === 'string' ? v : null;
  }

  /**
   * Answers of a story scene that is not on a day (SYS-S002 from the settings: f_ej_heard_now, f_join_early_now),
   * kept as sys.<key> next to the days' answers. Day 8 reads them (web lib/onboarding/joinFlags.ts).
   */
  async saveSysStory(userId: string, answers: Record<string, string>): Promise<Me> {
    const cur = await this.load(userId);
    const [u] = await this.db.write
      .update(users)
      .set({ onboardingJson: { ...cur.onboardingJson, ...Object.fromEntries(Object.entries(answers).map(([k, v]) => [`sys.${k}`, v])) }, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return toMe(u);
  }

  /**
   * The story of `day` was finished. Idempotent; never moves the journey backwards.
   * The Sun day (11 since M-R341) ends paid (ORDER) or not (a resident, draft 21); either way the journey is then done.
   */
  async completeJourneyDay(userId: string, body: CompleteJourneyDayBody): Promise<Me> {
    const cur = await this.load(userId);
    if (cur.journeyDay !== body.day || cur.journeyCompletedAt) return toMe(cur);
    mustHaveBirthYear(cur);
    const [u] = await this.db.write
      .update(users)
      .set({
        // M-R366: day 3's wait counts from the moment its countdown appeared in the story (waitStartOf)
        journeyCompletedAt: new Date(waitStartOf(body.answers)),
        // M-R231: the first journey's last day done — the day after (the 2nd egg's morning) opens after the day's wait
        ...(body.day === JOURNEY_PAYMENT && !cur.batiEggAt ? { batiEggAt: new Date(Date.now() + JOURNEY_WAIT_MS) } : {}),
        onboardingJson: { ...cur.onboardingJson, ...Object.fromEntries(Object.entries(body.answers ?? {}).map(([k, v]) => [`d${body.day}.${k}`, v])) },
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return toMe(u);
  }

  /**
   * A day after joining was finished (Obolo Order only; shared LAP2: 天王星・冥王星・海王星 — since M-R341 only for the
   * accounts of the eight-day journey: for everyone else lap2Done is "all", so this changes nothing). Days go in order and
   * never back; finishing one again (a replay) keeps what was made then. Each day opens 24 h after the one before
   * was finished (`l2.at`, no skipping: M-R199); a couple of minutes' grace covers a phone clock that runs fast.
   */
  async completeLap2(userId: string, body: CompleteLap2Body): Promise<Me> {
    const cur = await this.load(userId);
    const story = (cur.onboardingJson ?? {}) as Record<string, string>;
    if (!activeMember(cur) || body.chapter !== lap2Done(story)) return toMe(cur);
    mustHaveBirthYear(cur);
    const opens = lap2OpensAt(story);
    // the tester entrance: a tester never waits (users/tester.ts; nobody else)
    if (opens !== null && !isTester(cur) && Date.now() < opens - 120_000) throw apiError(HttpStatus.CONFLICT, 'NOT_YET', 'The next day has not opened yet');
    const id = LAP2[body.chapter].id;
    const [u] = await this.db.write
      .update(users)
      .set({
        onboardingJson: {
          ...story,
          ...Object.fromEntries(Object.entries(body.answers ?? {}).map(([k, v]) => [`l2.${id}.${k}`, v])),
          'l2.done': String(body.chapter + 1),
          'l2.at': new Date().toISOString(),
        },
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return toMe(u);
  }

  /**
   * Start the next day: allowed 24 h after the current day was finished. 〔明日まで待てない〕 skips the wait after every day
   * except into days 4 and 8 (client 2026-11-28, `journeyWaitSkippable` / NO_SKIP_INTO_DAYS in @obolo/shared; before:
   * only after day 1, M-R269). A couple of minutes' grace covers a phone clock that runs fast.
   */
  async advanceJourney(userId: string, skip: boolean): Promise<Me> {
    const cur = await this.load(userId);
    if (!cur.journeyCompletedAt || cur.journeyDay >= JOURNEY_DONE) return toMe(cur);
    mustHaveBirthYear(cur);
    // the tester entrance: a tester never waits (users/tester.ts; nobody else)
    const early = Date.now() < cur.journeyCompletedAt.getTime() + JOURNEY_WAIT_MS - 120_000;
    if (!isTester(cur) && !(skip && journeyWaitSkippable(cur.journeyDay)) && early) {
      throw apiError(HttpStatus.CONFLICT, 'NOT_YET', 'The next day has not opened yet');
    }
    // M-R360: the wait after day 2 skipped (〔待ちきれない〕) or waited out — day 3's morning greeting reads it (f_d02_skipped)
    const skipped = cur.journeyDay === 2 ? { onboardingJson: { ...cur.onboardingJson, [D02_SKIPPED_KEY]: String(skip && early) } } : {};
    const [u] = await this.db.write
      .update(users)
      .set({ journeyDay: nextJourneyDay(cur.journeyDay), journeyCompletedAt: null, ...skipped, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return toMe(u);
  }

  /**
   * Operator testing: put the account on `day` (story from the start, no countdown). Days up to the Sun day
   * also forget the order so its payment can be tried again (the Stripe customer is kept).
   */
  /** a tester's 〔ペルソナを作り直す〕 (client 2026-12-01): the first look's confirmation and gacha pulls forgotten, the day kept */
  async forgetFirstLookNow(userId: string): Promise<Me> {
    const fresh = await this.forgetFirstLook(userId);
    const [u] = await this.db.write.update(users).set({ ...fresh, updatedAt: new Date() }).where(eq(users.id, userId)).returning();
    return toMe(u);
  }

  async jumpJourney(userId: string, day: number): Promise<Me> {
    // back to day 1 or 2 (client playtest 2026-11-30): the look is made afresh on day 2 — a look confirmed in an earlier run
    // (and the rounds of steps of it and of {bati}) must not lock or skip it (the look-making said 「この姿は、もう決まって
    // います」 / LOOK_LOCKED instead of running)
    const fresh = day <= 2 ? await this.forgetFirstLook(userId) : {};
    const [u] = await this.db.write
      .update(users)
      .set({
        journeyDay: day,
        journeyCompletedAt: null,
        ...(day <= JOURNEY_PAYMENT ? { orderedAt: null, stripeSubscriptionId: null } : {}),
        ...fresh,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return toMe(u);
  }

  /** the story values of the first journey's look (its confirmation and the rounds of steps), dropped for a jump to day 1–2 */
  async forgetFirstLook(userId: string): Promise<{ onboardingJson?: Record<string, string> }> {
    const [cur] = await this.db.write.select({ onboardingJson: users.onboardingJson }).from(users).where(eq(users.id, userId)).limit(1);
    if (!cur) return {};
    const j = { ...((cur.onboardingJson ?? {}) as Record<string, string>) };
    for (const k of Object.keys(j)) if (FIRST_LOOK_KEYS.test(k)) delete j[k];
    return { onboardingJson: j };
  }

  /**
   * Operator / tester testing: put the account on a members' day (shared LAP2, `n` = 1 天王星 … 3 海王星) from its start
   * with no wait: the first journey done, an Obolo Order (a demo order when there is none — no charge), the members' days
   * before it finished, and the wait after them over. What was made on those days is kept.
   */
  async jumpMembersDay(userId: string, n: 1 | 2 | 3): Promise<Me> {
    const cur = await this.load(userId);
    if (!cur.orderedAt) await this.markOrdered(userId, { subscriptionStatus: 'demo' });
    const story = { ...((await this.load(userId)).onboardingJson ?? {}) } as Record<string, string>;
    story['l2.done'] = String(n - 1);
    // M-R341: the members' days exist only for the accounts of the eight-day journey — the jump makes this one of them
    story[JOURNEY_EIGHT_KEY] = '1';
    // finished "a day ago": the next day is open now (lap2OpensAt); for the first, no wait at all
    story['l2.at'] = new Date(Date.now() - LAP2_WAIT_MS - 60_000).toISOString();
    const [u] = await this.db.write
      .update(users)
      .set({
        journeyDay: JOURNEY_DONE,
        journeyCompletedAt: null,
        // day 9 (the 2nd egg's morning) as it would be after the first journey; kept when already set
        ...(cur.batiEggAt ? {} : { batiEggAt: new Date(Date.now() + JOURNEY_WAIT_MS) }),
        onboardingJson: story,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return toMe(u);
  }

  /**
   * Day 9 "OK" without Stripe configured (demo, no charge). BillingController refuses it once
   * STRIPE_SECRET_KEY is set. The journey moves to ORDER when the day's story ends.
   */
  async demoOrder(userId: string): Promise<Me> {
    const cur = await this.load(userId);
    // the Sun day, or later as a resident (the Eclipse can be taken any time: D08-S005)
    if (cur.journeyDay < JOURNEY_PAYMENT || activeMember(cur)) return toMe(cur);
    return this.markOrdered(userId, { subscriptionStatus: 'demo' });
  }

  /**
   * Record a paid (or demo) Eclipse. P-BILL-4: a member whose subscription ended (canceled / unpaid) and who pays
   * again (〔もう一度はじめる〕) keeps the first `orderedAt` (the planets' opening days count from it); the new
   * subscription replaces the old one. Called by both the confirm and the webhook: the second call is a no-op.
   */
  async markOrdered(
    userId: string,
    s: { subscriptionStatus: string; stripeCustomerId?: string | null; stripeSubscriptionId?: string | null },
  ): Promise<Me> {
    const cur = await this.load(userId);
    if (cur.orderedAt) {
      // client 2026-11-29: a member on passes only who starts the subscription has it recorded (the pass time stays)
      if (activeMember(cur) && hasLiveSubscription(cur)) return toMe(cur);
      const [again] = await this.db.write
        .update(users)
        .set({ ...s, cancelAtPeriodEnd: false, currentPeriodEnd: null, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();
      await this.grantMonth(userId);
      return toMe(again);
    }
    // M-R355: an Eclipse taken after the first journey was done (a resident coming back): invitations open the day after
    const later = cur.journeyDay >= JOURNEY_DONE ? { onboardingJson: { ...(cur.onboardingJson ?? {}), [`sys.${INVITE_FROM_KEY}`]: new Date(Date.now() + JOURNEY_WAIT_MS).toISOString() } } : {};
    const [u] = await this.db.write
      .update(users)
      .set({ ...s, ...later, orderedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(users.id, userId), isNull(users.orderedAt)))
      .returning();
    if (!u) return this.getMe(userId);
    await this.grantMonth(userId);
    return toMe(u);
  }
}

/** client 2026-12-09: + the best stars per challenge (1–3) and the day {bati} last offered one ('YYYY-MM-DD') */
export type DjBoothPrefs = { mode: 'easy' | 'normal' | 'pro'; done: number[]; stars: Record<string, number>; asked: string | null };
function readStars(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 24)) if (/^[a-z0-9]{1,16}$/i.test(k) && Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 3) out[k] = v as number;
  return out;
}
const DJ_MODES = ['easy', 'normal', 'pro'] as const;
/** the stored DJ booth prefs (a JSON string), anything odd read as the starting state */
export function readDjBooth(raw: string | undefined): DjBoothPrefs {
  try {
    const o = JSON.parse(raw ?? 'null') as Partial<DjBoothPrefs> | null;
    const mode = DJ_MODES.includes(o?.mode as DjBoothPrefs['mode']) ? (o!.mode as DjBoothPrefs['mode']) : 'easy';
    const done = Array.isArray(o?.done) ? [...new Set(o!.done.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 9))].sort((a, b) => a - b) : [];
    const asked = typeof o?.asked === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.asked) ? o.asked : null;
    return { mode, done, stars: readStars(o?.stars), asked };
  } catch {
    return { mode: 'easy', done: [], stars: {}, asked: null };
  }
}
