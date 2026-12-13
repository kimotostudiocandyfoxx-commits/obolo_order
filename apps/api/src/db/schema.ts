/**
 * PostgreSQL schema (spec §5). Only the tables needed for the 10/10 demo planets
 * (Earth / Moon / Saturn) plus platform-wide Stars are created now; the remaining planet
 * tables are added in their build phase. Every planet table is keyed by user_id so each
 * planet's data can be scaled, partitioned or deleted independently.
 *
 * Rules (spec §5): money = integers only; ledger rows are append-only with idempotency keys;
 * planet tables carry created_at / updated_at / deleted_at (soft delete).
 */
import { sql } from 'drizzle-orm';
import type { AtelierLayout, BuddySource, ChapterView, ContinentRule, GameMakeKind, PuniLook, SongLyrics, SpellTag, TalkBeat, TalkFace, TalkMotion, WorkMaterial, WorkOrigin, WorkVersion } from '@obolo/shared';
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
};

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    handle: text('handle').notNull(),
    displayName: text('display_name').notNull(),
    /** M-R350 (client 2026-11-29): the name's reading in katakana when it has kanji — every voice made from the name reads it */
    nameReading: text('name_reading'),
    bio: text('bio').notNull().default(''),
    /** the round ぷにぷに character (part ids, see @obolo/shared PuniLook) */
    lookJson: jsonb('look_json').$type<PuniLook>(),
    /** the painted ぷにぷに picture (AI, transparent PNG on Bunny) */
    puniPicUrl: text('puni_pic_url'),
    /** M-R262: the member's 2-heads glossy mini figure, jumping out of a popped ball on Saturn (painted once from the look) */
    chibiPicUrl: text('chibi_pic_url'),
    /**
     * client 2026-11-25: the member's figures on every home planet, per look (look URL → { figure → picture URL,
     * 'figure#tries' → paintings tried }); the looks of the history only (@obolo/shared PLANET_FIGURES)
     */
    planetFigures: jsonb('planet_figures').$type<Record<string, Record<string, string>>>(),
    /** M-R266 (replaced by kororinPic, M-R275): the old choice, a colour and a face — kept, no longer read */
    kororinColour: text('kororin_colour'),
    kororinFace: text('kororin_face'),
    /** M-R275: the chosen kororin picture, 1–24 (@obolo/shared KORORIN_PICS; null = not chosen). Migration 0046 filled it
     * from the old colour choice (the nearest picture) */
    kororinPic: integer('kororin_pic'),
    /** Jupiter: painted butterfly (PNG on Bunny) */
    butterflyUrl: text('butterfly_url'),
    /** Jupiter: the four branch names on the tree (null = the defaults) */
    jupiterBranches: jsonb('jupiter_branches').$type<string[]>(),
    birthdate: date('birthdate'),
    country: text('country').notNull().default('JP'),
    locale: text('locale').notNull().default('ja'),
    /** none | demo | active | past_due | canceled … (Stripe subscription status once paid). */
    subscriptionStatus: text('subscription_status').notNull().default('demo'),
    /** Suspended by the team (a report review): cannot log in or use the app. */
    suspendedAt: timestamp('suspended_at', { withTimezone: true }),
    /** Day 9: when the visitor paid for the Eclipse (became ORDER). Null = not paid yet. */
    orderedAt: timestamp('ordered_at', { withTimezone: true }),
    /**
     * 半月編 (story P06, client 2026-12-11; shared/halfMoon.ts): the rank earned past 新月 ('half' after the eight 中級
     * magics, 'full' later). Null = 新月 for a member (orderedAt set), no rank before joining.
     */
    rank: text('rank'),
    /** 半月編: the 中級 magics learned, 0–8, in HALF_MAGICS order */
    halfStep: integer('half_step').notNull().default(0),
    /** 半月編: when the next 中級 magic opens (learned + 88 minutes, the server's clock); null = nothing waits */
    halfNextAt: timestamp('half_next_at', { withTimezone: true }),
    stripeCustomerId: text('stripe_customer_id'),
    stripeSubscriptionId: text('stripe_subscription_id'),
    /** P-BILL-4: cancelled in the Customer Portal — the subscription ends at current_period_end (customer.subscription.updated) */
    cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    /** client 2026-11-29: prepaid Order passes — the Order lasts until then (the latest pass's end; billing/order-pass.service.ts) */
    orderUntil: timestamp('order_until', { withTimezone: true }),
    /** client 2026-11-29: under 18 — 「保護者の人の同意を得ています」 confirmed once before the first payment */
    payGuardianAt: timestamp('pay_guardian_at', { withTimezone: true }),
    /** Fish Audio voice models made from the member's recordings (client decision 2026-10-07):
     *  their own voice (Saturn, singing) and the voice they gave Bati (a changed voice). */
    voiceSelfId: text('voice_self_id'),
    /**
     * M-R342 (2026-11-27): the MEMBER's own voice model (from the day-2 recording) — the voice_bati_* columns keep
     * their old names, but {bati} no longer speaks in it (it speaks in its egg's fixed voice). It reads the member's
     * 「きれい」 ダチ voice messages. Models made before M-R342 are the voice pitched up two semitones.
     */
    voiceBatiId: text('voice_bati_id'),
    /** the kororin voice: the funny voice blown in on Saturn (story M-R41) */
    voiceKororinId: text('voice_kororin_id'),
    voiceKororinUrl: text('voice_kororin_url'),
    /** the recordings themselves (2026-10-09): the voice reference Seed-VC sings songs in */
    voiceSelfUrl: text('voice_self_url'),
    voiceBatiUrl: text('voice_bati_url'),
    /** M-R246: the member's voice model from the day-2 recording — none | making | ready | failed (null = none) */
    voiceBatiState: text('voice_bati_state'),
    /** M-R247: the start-of-app agreement (terms, privacy, what photos and voice are used for): its version and when */
    consentVersion: text('consent_version'),
    consentAt: timestamp('consent_at', { withTimezone: true }),
    /** M-R248: 13〜15 — a guardian agreed to the photo and voice being used (confirmed once at the start), with its version */
    guardianConsentVersion: text('guardian_consent_version'),
    guardianConsentAt: timestamp('guardian_consent_at', { withTimezone: true }),
    voiceId: text('voice_id'),
    virtualAccountNo: text('virtual_account_no'),
    kycStatus: text('kyc_status').notNull().default('none'),
    storageUsageBytes: bigint('storage_usage_bytes', { mode: 'number' }).notNull().default(0),
    /** Invite-only (client decision 2026-10-04): who invited this user. */
    invitedByUserId: uuid('invited_by_user_id'),
    invitedByName: text('invited_by_name'),
    /** The words on the invitation that brought them (kept for the story when it is reopened). */
    invitedByMessage: text('invited_by_message'),
    /** 8-day journey (see @obolo/shared journey.ts): 1–8 = day to play, 9 = the Eclipse day (payment), 10 = ORDER member.
     *  Accounts created before the journey existed default to 10. */
    journeyDay: integer('journey_day').notNull().default(12),
    /** When the current day was finished; the next day unlocks 24 h later (or by skipping). */
    journeyCompletedAt: timestamp('journey_completed_at', { withTimezone: true }),
    /** When {name} became dachi with {inviter} on Saturn (D04-S005c, M-R212): the ダチ threads are shown from then (set even with no inviter). */
    dachiAt: timestamp('dachi_at', { withTimezone: true }),
    /**
     * オボロカード (client 2026-11-29): the member's one card token — /dachi/<token> keeps working until 〔カードを作り直す〕
     * (a new token at once, the old one never opens again). Made the first time the card is shown.
     */
    cardToken: text('card_token'),
    /** OBOLO NEO form chosen on Day 3 (see @obolo/shared neo.ts). */
    neoForm: text('neo_form'),
    /** Generated OBOLO NEO look chosen on Day 3 (client decision 2026-10-05). */
    avatarUrl: text('avatar_url'),
    /** Bati egg (Day 3) → hatched and named (Day 4). */
    batiFood: text('bati_food'),
    batiImageUrl: text('bati_image_url'),
    batiName: text('bati_name'),
    /**
     * M-R215 / M-R217: every {bati} of the member (three at most; see look/batis.ts BatiRecord). The legacy columns above
     * stay the one in the chat (the active {bati}), so older code keeps working; `batiId` names it.
     */
    batisJson: jsonb('batis_json').$type<import('../look/batis').BatiRecord[]>(),
    batiId: text('bati_id'),
    /** M-R218: the small egg the first shell became hatches from this time (88 days); null = no egg (three born) */
    batiEggAt: timestamp('bati_egg_at', { withTimezone: true }),
    /** M-R236: the member's own names for the four marks ♠♦♥♣ (none = no name) */
    markNamesJson: jsonb('mark_names_json').$type<import('@obolo/shared').MarkNames>(),
    onboardingJson: jsonb('onboarding_json').$type<Record<string, string>>().notNull().default({}),
    /** Uranus: your atelier (AtelierLayout); null = not decorated yet */
    atelierJson: jsonb('atelier_json').$type<AtelierLayout>(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [uniqueIndex('users_email_uq').on(t.email), uniqueIndex('users_handle_uq').on(t.handle), uniqueIndex('users_card_token_uq').on(t.cardToken)],
);

export const wallets = pgTable(
  'wallets',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id),
    manaBalance: integer('mana_balance').notNull().default(0),
    earningsBalanceJpy: bigint('earnings_balance_jpy', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('wallets_mana_nonneg', sql`${t.manaBalance} >= 0`),
    check('wallets_earnings_nonneg', sql`${t.earningsBalanceJpy} >= 0`),
  ],
);

/** Ledger A — MANA (non-redeemable). Append-only. */
export const manaLedger = pgTable(
  'mana_ledger',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    delta: integer('delta').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    reason: text('reason').notNull(),
    refType: text('ref_type'),
    refId: text('ref_id'),
    idempotencyKey: text('idempotency_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /**
     * Tamper evidence (client decision 2026-11-21, docs/工房とブルーナ_設計.md §15): each user's rows form a chain —
     * seq 1, 2, 3 … and hash = SHA-256(this row's content + the previous row's hash). Rows written before the chain
     * existed get their seq from the migration and their hash when first sealed (src/wallet/mana-chain.ts).
     */
    seq: integer('seq'),
    prevHash: text('prev_hash'),
    hash: text('hash'),
  },
  (t) => [
    uniqueIndex('mana_ledger_idem_uq').on(t.idempotencyKey),
    index('mana_ledger_user_idx').on(t.userId, t.createdAt),
    uniqueIndex('mana_ledger_user_seq_uq').on(t.userId, t.seq),
  ],
);

/**
 * Client 2026-11-29 (more ways to pay): every one-time payment and every paid subscription invoice — Stripe and KOMOJU.
 * `ref` is the provider's id (the Checkout Session / KOMOJU session / invoice), unique per provider. The row is opened
 * with the checkout (`open`), becomes `awaiting` when an async method (konbini, bank transfer) was chosen but not paid
 * yet, and `paid` exactly once — the grant (gem mana / pass months) happens in the same transaction. The under-18
 * monthly cap sums `amount_jpy` of `paid` / `awaiting` rows (and fresh `open` ones) by `pay_month` (Japan time).
 */
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** stripe | komoju | demo */
    provider: text('provider').notNull(),
    ref: text('ref').notNull(),
    /** gem | pass | subscription | invite_gift */
    kind: text('kind').notNull(),
    /** the gem id / pass id / 'order' */
    product: text('product').notNull(),
    amountJpy: integer('amount_jpy').notNull(),
    /** a gem's mana (fixed when the checkout opened) */
    mana: integer('mana').notNull().default(0),
    /** a pass's months */
    months: integer('months').notNull().default(0),
    /** open | awaiting | paid | failed | expired | refunded */
    status: text('status').notNull().default('open'),
    /** the Japan-time month the payment counts in (the under-18 cap) */
    payMonth: text('pay_month').notNull(),
    /** a pass: the span it added, and how many of its months' mana were granted */
    passStartsAt: timestamp('pass_starts_at', { withTimezone: true }),
    passEndsAt: timestamp('pass_ends_at', { withTimezone: true }),
    passGranted: integer('pass_granted').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('payments_provider_ref_uq').on(t.provider, t.ref),
    index('payments_user_month_idx').on(t.userId, t.payMonth),
    index('payments_pass_idx').on(t.kind, t.status, t.passEndsAt),
  ],
);

/**
 * Client 2026-11-25 (docs/マナの値段.md): what each piece of work really cost us — one row per provider call (Runware
 * `cost`, Gemini / Claude tokens, Fish characters, our GPU / CPU seconds). `kind` is the paid making (MakeKind) when
 * `paid`, else the free feature (UsageFeature). `job` groups one making's rows (its p90 refines the price).
 * Yen are fractional here (a chat reply is ¥0.03): this is a cost log, not a ledger.
 */
export const genCosts = pgTable(
  'gen_costs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id'),
    kind: text('kind').notNull(),
    paid: boolean('paid').notNull().default(false),
    job: text('job'),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    costUsd: doublePrecision('cost_usd').notNull().default(0),
    seconds: doublePrecision('seconds').notNull().default(0),
    costJpy: doublePrecision('cost_jpy').notNull(),
    fx: doublePrecision('fx').notNull(),
    exact: boolean('exact').notNull().default(false),
    units: jsonb('units').$type<Record<string, number>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('gen_costs_kind_idx').on(t.kind, t.createdAt), index('gen_costs_user_idx').on(t.userId, t.createdAt), index('gen_costs_job_idx').on(t.job)],
);

/**
 * The small costs of the free features waiting per member (yen, less than one mana's worth) and what was taken /
 * absorbed so far. `rows` numbers the member's usage ledger rows (their idempotency keys: usage:{user}:{n}).
 */
export const usageAccruals = pgTable('usage_accruals', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  pendingJpy: doublePrecision('pending_jpy').notNull().default(0),
  /**
   * R17: the tenths of a mana of paid makings not taken yet (a price of 0.3, the .5 of 12.5): taken a whole mana at a
   * time as they reach 10; below 0 = tenths given back (a refund) that the next ones use up first
   */
  pendingTenths: integer('pending_tenths').notNull().default(0),
  takenMana: integer('taken_mana').notNull().default(0),
  absorbedMana: integer('absorbed_mana').notNull().default(0),
  absorbedJpy: doublePrecision('absorbed_jpy').notNull().default(0),
  rows: integer('rows').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * R18 (docs/マナの値段.md 13.): a member's ふくろの魔法 — the tier bought (+GB a month), the last month paid (YYYY-MM,
 * Japan), 「やめて」 (ends at the month's end), the grace when the renewal found too little mana, when it last lapsed, and
 * which of {bati}'s notices were said (80%, the grace, the lapse).
 */
export const storagePlans = pgTable('storage_plans', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  tierGb: integer('tier_gb'),
  paidMonth: text('paid_month'),
  cancelled: boolean('cancelled').notNull().default(false),
  graceUntil: timestamp('grace_until', { withTimezone: true }),
  lapsedAt: timestamp('lapsed_at', { withTimezone: true }),
  toldJson: jsonb('told_json').$type<{ near?: boolean; grace?: string; lapsed?: string }>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** USD→JPY per month (YYYY-MM, Japan time), set by the operator for the next month (PUT /admin/mana/fx) */
export const fxRates = pgTable('fx_rates', {
  month: text('month').primaryKey(),
  usdJpy: doublePrecision('usd_jpy').notNull(),
  note: text('note'),
  setAt: timestamp('set_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The refined cost of each making (p90 of its recorded costs, yen) — written by the daily check when a kind has enough
 * recorded makings; absent = the seed table (MAKE_COST_ESTIMATE). The quoted mana is manaFor(cost_jpy) at read time.
 */
export const makeCostEstimates = pgTable('make_cost_estimates', {
  kind: text('kind').primaryKey(),
  costJpy: doublePrecision('cost_jpy').notNull(),
  samples: integer('samples').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Ledger B — EARNINGS (JPY). Append-only. */
export const earningsLedger = pgTable(
  'earnings_ledger',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    deltaJpy: bigint('delta_jpy', { mode: 'number' }).notNull(),
    balanceAfter: bigint('balance_after', { mode: 'number' }).notNull(),
    source: text('source').notNull(),
    refId: text('ref_id'),
    idempotencyKey: text('idempotency_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('earnings_ledger_idem_uq').on(t.idempotencyKey),
    index('earnings_ledger_user_idx').on(t.userId, t.createdAt),
  ],
);

export const buddyProfiles = pgTable('buddy_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  buddyName: text('buddy_name').notNull(),
  personaJson: jsonb('persona_json').$type<{ cheer: number; polite: number; humor: number }>().notNull(),
  memorySummary: text('memory_summary'),
  messagesSinceSummary: integer('messages_since_summary').notNull().default(0),
  ...timestamps,
});

export const buddyMessages = pgTable(
  'buddy_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    role: text('role').notNull(), // user | buddy
    text: text('text').notNull(),
    audioUrl: text('audio_url'),
    provider: text('provider'),
    /** M-R208: the pages a looked-up answer is based on, or the picture {bati} drew (media URL) */
    extraJson: jsonb('extra_json').$type<{ sources?: BuddySource[]; image?: { url: string; mediaId: string }; remembered?: { text: string; result: 'kept' | 'refused' | 'full' | 'already' }; face?: TalkFace; motion?: TalkMotion; faces?: TalkBeat[]; marked?: string }>(),
    ...timestamps,
  },
  (t) => [index('buddy_messages_user_idx').on(t.userId, t.createdAt)],
);

/**
 * Every uploaded file. storage = which backend holds it: 'r2' (Cloudflare R2, every new file once R2 is configured —
 * client decision 2026-11-25), 'bunny' (the files from before, until the copy to R2 switches them), 'db' (dev/preview
 * fallback when no storage is configured, P-MEDIA-1). move_* = the copy from Bunny to R2 (docs/media.md).
 */
export const mediaObjects = pgTable(
  'media_objects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(),
    mime: text('mime').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    storage: text('storage').notNull(),
    key: text('key').notNull(),
    url: text('url').notNull(),
    data: bytea('data'),
    synthetic: integer('synthetic').notNull().default(0), // spec §6.3: synthetic audio flag
    /** Bluena's 📎 files (kind 'file'): { sub: photo|video|audio|file|poster, name, width, height, seconds, posterId, parent } */
    meta: jsonb('meta'),
    /** the copy to R2 of a Bunny file: null = not yet, 'copied' (in R2, verified; switched at the end), 'missing' (not on Bunny), 'failed' */
    moveState: text('move_state'),
    moveTries: integer('move_tries').notNull().default(0),
    moveError: text('move_error'),
    movedAt: timestamp('moved_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('media_objects_user_idx').on(t.userId), index('media_objects_storage_idx').on(t.storage, t.id)],
);

export const saturnPosts = pgTable(
  'saturn_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    text: text('text').notNull(),
    voiceMediaId: uuid('voice_media_id').references(() => mediaObjects.id),
    voiceAudioUrl: text('voice_audio_url').notNull(),
    voiceSource: text('voice_source').notNull().default('recorded'), // recorded | cloned | default
    voiceDurationSec: real('voice_duration_sec'),
    starCount: integer('star_count').notNull().default(0),
    replyToId: uuid('reply_to_id'),
    /** quote repost: this post introduces another one (with its own words and voice) */
    repostOfId: uuid('repost_of_id'),
    replyCount: integer('reply_count').notNull().default(0),
    repostCount: integer('repost_count').notNull().default(0),
    /** the ひろば it was dropped in (none: shown to followers only) */
    plazaId: uuid('plaza_id'),
    /** a photo posted with the voice (the character holds it) */
    photoUrl: text('photo_url'),
    /** 1 = flown to the author's own room only (自分の部屋): never on the planet or shown to others */
    room: integer('room').notNull().default(0),
    /** M-R352: who may see it — planet (everyone) | dachi (dachi only) | mine (the maker only); WORK_SCOPES */
    scope: text('scope').notNull().default('planet'),
    aiGenerated: integer('ai_generated').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    index('saturn_posts_created_idx').on(t.createdAt, t.id),
    index('saturn_posts_plaza_idx').on(t.plazaId, t.createdAt),
    index('saturn_posts_user_idx').on(t.userId, t.createdAt),
    index('saturn_posts_reply_idx').on(t.replyToId, t.createdAt),
  ],
);

/**
 * Mercury (songs) and Mars (square movies) posts — 88 hours on the timelines, then on the
 * owner's island / studio (client decision 2026-10-07: they work like Saturn / Jupiter).
 */
export const planetPosts = pgTable(
  'planet_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    planet: text('planet').notNull(), // mercury | mars
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(), // song | video
    sourceId: uuid('source_id'),
    title: text('title').notNull().default(''),
    text: text('text').notNull().default(''),
    url: text('url').notNull(),
    posterUrl: text('poster_url'),
    seconds: real('seconds'),
    starCount: integer('star_count').notNull().default(0),
    replyCount: integer('reply_count').notNull().default(0),
    /** M-R352: who may see it — planet (everyone) | dachi (dachi only) | mine (the maker only); WORK_SCOPES */
    scope: text('scope').notNull().default('planet'),
    ...timestamps,
  },
  (t) => [index('planet_posts_planet_idx').on(t.planet, t.createdAt), index('planet_posts_user_idx').on(t.userId, t.planet, t.createdAt)],
);

export const planetReplies = pgTable(
  'planet_replies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => planetPosts.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    text: text('text').notNull(),
    ...timestamps,
  },
  (t) => [index('planet_replies_post_idx').on(t.postId, t.createdAt)],
);

/** Mars 裏スタジオ: every video a member keeps (Jupiter is photos only — client decision 2026-10-07). Private. */
export const marsBackstage = pgTable(
  'mars_backstage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    mediaId: uuid('media_id').references(() => mediaObjects.id),
    url: text('url').notNull(),
    posterUrl: text('poster_url'),
    seconds: real('seconds'),
    title: text('title').notNull().default(''),
    ...timestamps,
  },
  (t) => [index('mars_backstage_user_idx').on(t.userId, t.createdAt)],
);

/** Jupiter 根っこ: a member's private folder of photos / videos (docs/jupiter.md). */
export const jupiterRoots = pgTable(
  'jupiter_roots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    mediaId: uuid('media_id').references(() => mediaObjects.id),
    kind: text('kind').notNull(), // photo | video
    url: text('url').notNull(),
    posterUrl: text('poster_url'),
    /** planets 2-1: the spell the picture was painted with (its tags go with the post when it flies; null = a photo) */
    spellJson: jsonb('spell_json').$type<SpellTag[]>(),
    /** story 2026-11-25: the art's title ({bati} proposes one from the spell; the member may change it by words; null = none) */
    title: text('title'),
    ...timestamps,
  },
  (t) => [index('jupiter_roots_user_idx').on(t.userId, t.createdAt)],
);

/** Jupiter posts: a butterfly for 88 hours, then a leaf on the owner's tree. */
export const jupiterPosts = pgTable(
  'jupiter_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    rootId: uuid('root_id').references(() => jupiterRoots.id),
    kind: text('kind').notNull(),
    url: text('url').notNull(),
    posterUrl: text('poster_url'),
    text: text('text').notNull().default(''),
    /** story 2026-11-25: the art's title, from its root (null = none: the home shows the first line of the words) */
    title: text('title'),
    filter: text('filter').notNull().default('none'),
    branch: integer('branch').notNull().default(0),
    /** M-R352: who may see it — planet (everyone) | dachi (dachi only) | mine (the maker only); WORK_SCOPES */
    scope: text('scope').notNull().default('planet'),
    starCount: integer('star_count').notNull().default(0),
    replyCount: integer('reply_count').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('jupiter_posts_created_idx').on(t.createdAt), index('jupiter_posts_user_idx').on(t.userId, t.createdAt)],
);

/** Replies to Jupiter posts (words). */
export const jupiterReplies = pgTable(
  'jupiter_replies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => jupiterPosts.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    text: text('text').notNull(),
    ...timestamps,
  },
  (t) => [index('jupiter_replies_post_idx').on(t.postId, t.createdAt)],
);

/** ひろば: Saturn's みんな map is made of these (client decision 2026-10-07). */
export const saturnPlazas = pgTable(
  'saturn_plazas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    icon: text('icon').notNull().default('⭐'),
    createdBy: uuid('created_by').references(() => users.id),
    memberCount: integer('member_count').notNull().default(0),
    /** 'open' = on the みんな map; 'me' = only its maker (L2-SATURN-S004) — names need not be unique then */
    access: text('access').notNull().default('open'),
    ...timestamps,
  },
  (t) => [uniqueIndex('saturn_plazas_name_idx').on(t.name).where(sql`${t.access} = 'open'`), index('saturn_plazas_members_idx').on(t.memberCount)],
);

export const saturnPlazaMembers = pgTable(
  'saturn_plaza_members',
  {
    plazaId: uuid('plaza_id')
      .notNull()
      .references(() => saturnPlazas.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('saturn_plaza_members_pair_idx').on(t.plazaId, t.userId), index('saturn_plaza_members_user_idx').on(t.userId)],
);

/** Saturn follows (spec §2.3 "standard SNS graph"). */
export const follows = pgTable(
  'follows',
  {
    followerId: uuid('follower_id')
      .notNull()
      .references(() => users.id),
    followeeId: uuid('followee_id')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('follows_pair_idx').on(t.followerId, t.followeeId), index('follows_followee_idx').on(t.followeeId)],
);

/**
 * ダチに届ける (story draft 21): one row per recipient — the sender's dachi (mutual follows) at the moment
 * of sending. Shown in the recipient's 〔推し〕 for 88 hours (DELIVERY_HOURS), then it is home again.
 */
export const deliveries = pgTable(
  'deliveries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fromUserId: uuid('from_user_id')
      .notNull()
      .references(() => users.id),
    toUserId: uuid('to_user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(), // kororin | jacket | song | mv | stage | book
    title: text('title').notNull().default(''),
    text: text('text').notNull().default(''),
    url: text('url'),
    posterUrl: text('poster_url'),
    refId: uuid('ref_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('deliveries_to_idx').on(t.toUserId, t.createdAt), index('deliveries_from_idx').on(t.fromUserId, t.createdAt)],
);

/** Stars are platform-wide (spec v1.6). On Mercury they carry tiers 1–3; elsewhere tier = 1. */
export const starEvents = pgTable(
  'star_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    tier: integer('tier').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('star_events_uq').on(t.userId, t.targetType, t.targetId),
    check('star_events_tier', sql`${t.tier} BETWEEN 1 AND 3`),
  ],
);

/**
 * Invitations (the app is fully invite-only — client decision 2026-10-04).
 * A link /invite/<code> is sent to `email`; opening it starts the Day-1 story and the account
 * is created when the visitor tells OBOLON their name.
 */
export const invites = pgTable(
  'invites',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull(),
    inviterUserId: uuid('inviter_user_id').references(() => users.id),
    /** Snapshot shown in the story ("（招待者名）から招待されたのか…"). */
    inviterName: text('inviter_name').notNull(),
    /** The inviter's own words on the invitation (story M-R61, {inviter_message}); null = none. */
    message: text('message'),
    /** The inviter's short voice note (M-R212, a 'voice' media object): it arrives in the {inviter} thread on Saturn. */
    voiceMediaId: uuid('voice_media_id'),
    voiceUrl: text('voice_url'),
    voiceSeconds: real('voice_seconds'),
    email: text('email').notNull(),
    /**
     * awaiting_payment (a Stripe gift not paid yet: not usable) | pending (usable) | accepted | revoked (operator) |
     * cancelled (the inviter took an unused one back: the 88 mana returned). Invitations of before stay pending.
     */
    status: text('status').notNull().default('pending'),
    /**
     * M-R355 (client 2026-11-29): the inviter's gift that becomes the friend's first mana gem — 'stripe' (¥88 paid),
     * 'mana' (88 of the inviter's mana), 'demo' (no Stripe key); null = an invitation of before or the operator's.
     */
    giftPaid: text('gift_paid'),
    /** the Checkout Session that pays a Stripe gift (unique: one session settles one invitation, once) */
    giftSessionId: text('gift_session_id'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    acceptedUserId: uuid('accepted_user_id').references(() => users.id),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('invites_code_uq').on(t.code),
    index('invites_inviter_idx').on(t.inviterUserId, t.createdAt),
    uniqueIndex('invites_gift_session_uq').on(t.giftSessionId),
  ],
);

/**
 * Mercury songs that were sung (client spec 2026-10-07, chat edits). Everything needed to re-mix
 * without calling an AI again is kept: the instrumental, one vocal file per lyric line (phrase),
 * the mix settings. Edits regenerate only what changed (a phrase, or the instrumental).
 */
export const songs = pgTable(
  'songs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    /** bpm, key, genre, mood, instrumental prompt, lyric lines with their beats, melody */
    designJson: jsonb('design_json').$type<Record<string, unknown>>().notNull(),
    instrumentalUrl: text('instrumental_url').notNull(),
    /** one entry per lyric line: text, voice slot, vocal file url, its length */
    phrasesJson: jsonb('phrases_json').$type<Record<string, unknown>[]>().notNull(),
    /** tempo, vocal / instrumental gain, delay, gaps between phrases */
    mixJson: jsonb('mix_json').$type<Record<string, unknown>>().notNull(),
    directionJson: jsonb('direction_json').$type<Record<string, unknown>>().notNull(),
    mixUrl: text('mix_url').notNull(),
    seconds: real('seconds').notNull(),
    savedAt: timestamp('saved_at', { withTimezone: true }),
    /** the maker lets radio / DJ shows in this app play it (on by default, 2026-11-21) */
    allowRadio: boolean('allow_radio').notNull().default(true),
    ...timestamps,
  },
  (t) => [index('songs_user_idx').on(t.userId, t.createdAt)],
);

/**
 * Bluena 〔ブルーナにしまう〕 (client decision 2026-11-21): someone else's published work kept in your
 * Bluena — a link, not a copy (when the maker removes it, it shows "今は聴けません"). Nobody sees who
 * kept what (no counts).
 */
export const bluenaSaves = pgTable(
  'bluena_saves',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /**
     * planets 2-5 (M-R309 ☆): which store the work is in (@obolo/shared PLANET_WORK_KINDS). 'planet_post' = the
     * Mercury / Mars posts of 〔ブルーナにしまう〕 (before the rebuild every save was one)
     */
    kind: text('kind').notNull().default('planet_post'),
    /** the work's id in that store (a planet post, a Jupiter post, a Saturn post, a radio show) */
    postId: uuid('post_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /**
     * client 2026-12-13 (旅): kept on a planet's trip — the planet whose slot it takes (TRIP_SLOTS a planet) and the lane
     * it came from (trend | recommended | fresh, read as the member's lean); null = kept anywhere else
     */
    tripPlanet: text('trip_planet'),
    tripLane: text('trip_lane'),
    /** watched (played to TRIP_WATCHED_SHARE of its length): its trip slot is free again; it stays in Bluena */
    watchedAt: timestamp('watched_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.postId] }), index('bluena_saves_user_idx').on(t.userId, t.createdAt), index('bluena_saves_trip_idx').on(t.userId, t.tripPlanet)],
);

/**
 * Client 2026-11-28 (@obolo/shared storyFirst.ts): the first journey's own book (day 8) and game (day 9), made real for
 * free — one row per member and kind, so the free path is taken once. `workId` is null while it is being written (a
 * claim); the books / games row it became once done.
 */
export const storyFirstWorks = pgTable(
  'story_first_works',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** 'book' | 'game' */
    kind: text('kind').notNull(),
    workId: uuid('work_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind] })],
);

/**
 * Client 2026-11-28: the member's own choices about the homes' cast (the app's characters, not accounts — their works
 * are static files of the web app): `what` 'unoshi' = a resident the member took the ♡ from (`key`: the resident's key,
 * CAST_OSHI_KEYS); 'save' = a cast work ☆-saved to Bluena (`key`: its home id cast-<key>-<planet>). Kept apart from
 * bluena_saves on purpose: the homecoming / ★ counters there assume a member's work and a member who saved it.
 */
export const castChoices = pgTable(
  'cast_choices',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    what: text('what').notNull(),
    key: text('key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.what, t.key] })],
);

/** Venus radio: a recorded show (or the recording a live show left). private = Bluena's Venus folder. */
export const radioShows = pgTable(
  'radio_shows',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    mediaId: uuid('media_id').references(() => mediaObjects.id),
    title: text('title').notNull(),
    audioUrl: text('audio_url').notNull(),
    thumbUrl: text('thumb_url'),
    loop: text('loop').notNull().default('drift'),
    seconds: real('seconds').notNull(),
    /** the songs that went on air: [{ at, songId, title, by, byId }] */
    cuesJson: jsonb('cues_json').$type<Record<string, unknown>[]>().notNull(),
    /** recorded | live */
    source: text('source').notNull().default('recorded'),
    liveId: uuid('live_id'),
    /** private | public */
    status: text('status').notNull().default('private'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    /** taken down by the team after a report */
    removedAt: timestamp('removed_at', { withTimezone: true }),
    /** M-R352: who may see it — planet (everyone) | dachi (dachi only) | mine (the maker only); WORK_SCOPES */
    scope: text('scope').notNull().default('planet'),
    ...timestamps,
  },
  (t) => [index('radio_shows_user_idx').on(t.userId, t.createdAt), index('radio_shows_public_idx').on(t.status, t.publishedAt)],
);

/** Venus radio: a live (voice-only) show. ORDER members only at first. */
export const radioLives = pgTable(
  'radio_lives',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    thumbUrl: text('thumb_url'),
    loop: text('loop').notNull().default('drift'),
    /** live | ended | stopped (by the team) */
    status: text('status').notNull().default('live'),
    nowJson: jsonb('now_json').$type<Record<string, unknown> | null>(),
    /** test | realtime */
    transport: text('transport').notNull().default('test'),
    /** the host's last word (a live show nobody hosts any more ends by itself) */
    beatAt: timestamp('beat_at', { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    stoppedReason: text('stopped_reason'),
  },
  (t) => [index('radio_lives_status_idx').on(t.status, t.startedAt), index('radio_lives_user_idx').on(t.userId, t.startedAt)],
);

/** Venus radio: listeners' short comments and song requests during a live show. */
export const radioMessages = pgTable(
  'radio_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    liveId: uuid('live_id')
      .notNull()
      .references(() => radioLives.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** comment | request */
    kind: text('kind').notNull(),
    text: text('text').notNull().default(''),
    postId: uuid('post_id').references(() => planetPosts.id),
    /** the host (or the team) hid it */
    hiddenAt: timestamp('hidden_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('radio_messages_live_idx').on(t.liveId, t.createdAt)],
);

/**
 * Earth: mail between ダチ (members only — client decision 2026-10-08). The API is the source of
 * truth (membership, ダチ and moderation checks); Firebase only delivers them in real time.
 */
export const dmMessages = pgTable(
  'dm_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id),
    recipientId: uuid('recipient_id')
      .notNull()
      .references(() => users.id),
    /** text | voice (a recorded message) */
    kind: text('kind').notNull().default('text'),
    text: text('text').notNull().default(''),
    audioUrl: text('audio_url'),
    readAt: timestamp('read_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('dm_messages_pair_idx').on(t.senderId, t.recipientId, t.createdAt), index('dm_messages_inbox_idx').on(t.recipientId, t.readAt)],
);

/** Earth: phone calls between ダチ. The API rings / answers / ends; the audio goes through Agora. */
export const callSessions = pgTable(
  'call_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    callerId: uuid('caller_id')
      .notNull()
      .references(() => users.id),
    calleeId: uuid('callee_id')
      .notNull()
      .references(() => users.id),
    /** the Agora channel name */
    channel: text('channel').notNull(),
    /** ringing | active | declined | missed | ended */
    status: text('status').notNull().default('ringing'),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('call_sessions_callee_idx').on(t.calleeId, t.status, t.createdAt), index('call_sessions_caller_idx').on(t.callerId, t.createdAt)],
);

/** Earth: blocks (client: a safe SNS for kids). A block ends the follows both ways and stops mail / calls. */
/**
 * オボロカード (client 2026-11-29): someone who opened a member's card pressed 〔ダチになる〕. Nothing happens until the
 * card's owner presses 〔ダチになる〕 too (then the row goes and they are dachi), 〔ことわる〕 (state `refused`, kept so the
 * same person can not ask again for a while) or blocks (user_blocks; the row goes). One row per pair (owner, requester).
 */
export const dachiRequests = pgTable(
  'dachi_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id),
    requesterId: uuid('requester_id')
      .notNull()
      .references(() => users.id),
    /** pending | refused */
    state: text('state').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('dachi_requests_pair_idx').on(t.ownerId, t.requesterId), index('dachi_requests_owner_idx').on(t.ownerId, t.state)],
);

export const userBlocks = pgTable(
  'user_blocks',
  {
    blockerId: uuid('blocker_id')
      .notNull()
      .references(() => users.id),
    blockedId: uuid('blocked_id')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('user_blocks_pair_idx').on(t.blockerId, t.blockedId), index('user_blocks_blocked_idx').on(t.blockedId)],
);

/** Reports from members (mail, calls, people), kept for the team to review. PLACEHOLDER (P-COMMS-5): no review screen yet. */
export const userReports = pgTable(
  'user_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => users.id),
    targetUserId: uuid('target_user_id')
      .notNull()
      .references(() => users.id),
    /** mail | call | person | radio-show | radio-live | radio-message | saturn-post | jupiter-post | planet-post (M-R213) */
    kind: text('kind').notNull(),
    /** the reported show / live / message (radio) */
    targetId: uuid('target_id'),
    /** mean | scary | other (radio: also song = a song that should not be on air) */
    reason: text('reason').notNull(),
    note: text('note').notNull().default(''),
    /** open | reviewed */
    status: text('status').notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('user_reports_status_idx').on(t.status, t.createdAt)],
);

/**
 * 旅 (client 2026-12-13, polish round 2): a work taken on a trip and let pass — nothing chosen, its card faded away.
 * A mild no: it is not offered again on this viewer's trips for TRIP_PASS_DAYS, and nothing else changes (unlike a hide).
 */
export const tripPasses = pgTable(
  'trip_passes',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(),
    postId: uuid('post_id').notNull(),
    planet: text('planet').notNull(),
    lane: text('lane'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.postId] }), index('trip_passes_user_idx').on(t.userId, t.createdAt)],
);

/**
 * M-R213: a planet work someone chose 〔見えなくする〕 on (a stranger's work on a planet's wide place). Per viewer and
 * kept; the work stays for everyone else. kind: saturn_post | jupiter_post | planet_post | radio_show.
 */
export const workHides = pgTable(
  'work_hides',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(),
    targetId: uuid('target_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('work_hides_pair_idx').on(t.userId, t.kind, t.targetId)],
);

/**
 * Planets 2-3 (M-R317): a person whose work the viewer reported. One way only: from the reporter's side that person's
 * works and figure stop appearing on every planet (feeds, homes, continents, search, travel); the dachi / 推し relation
 * is not touched (ending it is the reporter's own choice, the block of Earth).
 */
export const personHides = pgTable(
  'person_hides',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    hiddenId: uuid('hidden_id')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('person_hides_pair_idx').on(t.userId, t.hiddenId)],
);

/** Web Push: each device a member turned notifications on for (incoming calls, mail). */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('push_subscriptions_endpoint_idx').on(t.endpoint), index('push_subscriptions_user_idx').on(t.userId)],
);

/** Server-made settings that must survive restarts (e.g. the Web Push VAPID key pair). */
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Mars MV projects: a Mercury song + the materials sent in the chat → the MV (and its lyrics version). */
export const mvProjects = pgTable(
  'mv_projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    songId: uuid('song_id')
      .notNull()
      .references(() => songs.id),
    /** collecting | rendering | done | failed */
    status: text('status').notNull().default('collecting'),
    materialsJson: jsonb('materials_json').$type<Record<string, unknown>[]>().notNull().default([]),
    /** Bati's edit plan (kept so the lyrics version reuses it) */
    planJson: jsonb('plan_json').$type<Record<string, unknown>>(),
    videoUrl: text('video_url'),
    lyricsVideoUrl: text('lyrics_video_url'),
    posterUrl: text('poster_url'),
    seconds: real('seconds'),
    note: text('note'),
    backstageId: uuid('backstage_id'),
    error: text('error'),
    ...timestamps,
  },
  (t) => [index('mv_projects_user_idx').on(t.userId, t.createdAt)],
);

/**
 * Long work done in the background (client decision 2026-10-09: 受付 → 順番に処理 → できたら通知):
 * a song sung by the music studio, a story MV, the lyrics on an MV. The app polls the row (and gets a
 * push when it is done); the work itself runs through the job queue (Cloud Tasks in production).
 */
export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(), // song | mv-story | mv-lyrics
    status: text('status').notNull().default('queued'), // queued | running | done | failed
    /** where the work is (shown to the member while they wait) */
    stage: text('stage'),
    inputJson: jsonb('input_json').$type<Record<string, unknown>>().notNull(),
    resultJson: jsonb('result_json').$type<Record<string, unknown>>(),
    errorCode: text('error_code'),
    error: text('error'),
    attempts: integer('attempts').notNull().default(0),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    /** M-R253 §4: when it should be done (estimated at the start of each try, moved on when it runs late) */
    etaAt: timestamp('eta_at', { withTimezone: true }),
    /** the estimate first given (ms) */
    etaMs: integer('eta_ms'),
    /** the time was moved on at least once ({bati} said 「ごめん、あと1分だけ」) */
    late: integer('late').notNull().default(0),
    /** the last failed try's code, kept while it is tried again */
    lastErrorCode: text('last_error_code'),
    ...timestamps,
  },
  (t) => [index('jobs_user_idx').on(t.userId, t.createdAt), index('jobs_kind_done_idx').on(t.kind, t.finishedAt)],
);

/**
 * Story lines voiced with the member's names in them (client decision 2026-10-16): one file per line and
 * per wording — `hash` covers the words with the names filled in and the voice, so a changed name or a
 * changed line gets a new file and the old one is simply not asked for any more.
 */
export const lineVoices = pgTable(
  'line_voices',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    hash: text('hash').notNull(),
    url: text('url').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.hash] })],
);

/**
 * ダチの声のメッセージ (M-R212): voice messages (≤ 60 s) and Bluena work cards between dachi, plus the story
 * characters' lines. A row between two people has both ids; a character's line has no sender (`character` says who,
 * `peerId` puts it in a dachi's thread — MIKIE⭐︎DRILL's welcome in {inviter}'s — else in the character's own thread);
 * a reply to a character has no recipient. `lineId` = which prepared line (unique per person: each arrives once).
 */
export const dachiMessages = pgTable(
  'dachi_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    senderId: uuid('sender_id').references(() => users.id),
    recipientId: uuid('recipient_id').references(() => users.id),
    /** kimorin | mikie: the character who spoke it (no sender), or the one replied to (no recipient) */
    character: text('character'),
    /** a character's line shown in this dachi's thread (MIKIE⭐︎DRILL in place of {inviter}'s voice) */
    peerId: uuid('peer_id').references(() => users.id),
    lineId: text('line_id'),
    /** voice | work */
    kind: text('kind').notNull().default('voice'),
    audioUrl: text('audio_url'),
    audioMediaId: uuid('audio_media_id'),
    seconds: real('seconds'),
    workJson: jsonb('work_json'),
    readAt: timestamp('read_at', { withTimezone: true }),
    /** client 2026-12-08: a line in a group talk (no recipient; who has heard it: dachi_group_members.read_at) */
    groupId: uuid('group_id').references(() => dachiGroups.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('dachi_messages_group_idx').on(t.groupId, t.createdAt),
    index('dachi_messages_recipient_idx').on(t.recipientId, t.createdAt),
    index('dachi_messages_sender_idx').on(t.senderId, t.createdAt),
    uniqueIndex('dachi_messages_line_uq').on(t.recipientId, t.lineId).where(sql`${t.lineId} IS NOT NULL`),
  ],
);

/** client 2026-12-08 — グループの会話 (shared/dachiGroup.ts): a talk among up to 8 ダチ */
export const dachiGroups = pgTable('dachi_groups', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** the last one left (the talk is gone for everyone) */
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  /** client 2026-12-09: the story characters in it (kimorin | mikie | misako — no account, so not dachi_group_members) */
  characters: jsonb('characters').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
});

/** who is in a group now (left_at = gone; asked in again = the same row back), and up to when they have heard it */
export const dachiGroupMembers = pgTable(
  'dachi_group_members',
  {
    groupId: uuid('group_id')
      .notNull()
      .references(() => dachiGroups.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    admin: boolean('admin').notNull().default(false),
    muted: boolean('muted').notNull().default(false),
    invitedBy: uuid('invited_by').references(() => users.id),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true }),
    leftAt: timestamp('left_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index('dachi_group_members_user_idx').on(t.userId)],
);

/**
 * M-R236 / M-R237: ★ (0–3) and one mark (♠♦♥♣) a member put on their own works and on lines of their talks. Only the
 * member sees them. `kind` says which store `target_id` is in (@obolo/shared MARKED_KINDS); `local` = an item kept on
 * the member's device (its id is the device's own). A row with no ★ and no mark is deleted.
 */
export const itemMarks = pgTable(
  'item_marks',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(),
    targetId: text('target_id').notNull(),
    stars: integer('stars').notNull().default(0),
    mark: text('mark'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.targetId] })],
);

/**
 * M-R253 §1 / §3 / §5: one work made in the Moon atelier — its tries (versions, each kept where its kind is kept:
 * the planets' stores), the face (the try looked at last), the works used as its material, and the talk it was made in.
 * Bluena lists the face only.
 */
export const moonWorks = pgTable(
  'moon_works',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(),
    versionsJson: jsonb('versions_json').$type<WorkVersion[]>().notNull(),
    active: integer('active').notNull().default(0),
    originJson: jsonb('origin_json').$type<WorkOrigin>(),
    materialsJson: jsonb('materials_json').$type<WorkMaterial[]>().notNull().default([]),
    ...timestamps,
  },
  (t) => [index('moon_works_user_idx').on(t.userId, t.createdAt)],
);

/**
 * Client 2026-11-25 (本): a book written chapter by chapter in the Moon atelier — its spell, its chapters (each with its
 * own small spell), a painted cover when there is one. `home_planet` is where it will fly once that planet has its
 * screen (KIND_HOME_PLANET: Pluto); `flown_at` stays empty until then.
 */
export const books = pgTable(
  'books',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    spellJson: jsonb('spell_json').$type<SpellTag[]>().notNull(),
    chaptersJson: jsonb('chapters_json').$type<(ChapterView & { summary: string })[]>().notNull().default([]),
    coverUrl: text('cover_url'),
    done: boolean('done').notNull().default(false),
    homePlanet: text('home_planet').notNull().default('pluto'),
    /** M-R352: who may see it — planet (everyone) | dachi (dachi only) | mine (the maker only); WORK_SCOPES */
    scope: text('scope').notNull().default('planet'),
    flownAt: timestamp('flown_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('books_user_idx').on(t.userId, t.createdAt)],
);

/**
 * Client 2026-11-25 (ゲーム): a small game made in the Moon atelier — its versions (the code of each build / tweak, the
 * spell it was cast with, the yes it was paid with), the face. Played in a sandbox in the app. Home: Neptune.
 */
export type GameVersionRow = { code: string; title: string; howTo: string; tags: SpellTag[]; at: string; confirmId: string; kind: GameMakeKind; /** R17: the price said yes to (a tenth of a mana) */ price?: number; broken?: boolean };
export const games = pgTable(
  'games',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    versionsJson: jsonb('versions_json').$type<GameVersionRow[]>().notNull().default([]),
    active: integer('active').notNull().default(0),
    homePlanet: text('home_planet').notNull().default('neptune'),
    /** M-R352: who may see it — planet (everyone) | dachi (dachi only) | mine (the maker only); WORK_SCOPES */
    scope: text('scope').notNull().default('planet'),
    flownAt: timestamp('flown_at', { withTimezone: true }),
    /** story 2026-11-25: the case's picture — one of the member's arts (or one {bati} painted for it); null: the neon face */
    coverUrl: text('cover_url'),
    coverRootId: uuid('cover_root_id'),
    ...timestamps,
  },
  (t) => [index('games_user_idx').on(t.userId, t.createdAt)],
);

/**
 * Story session 2026-11-25 (グッズ): a goods item made in the Moon atelier — one of the six kinds with one of the
 * member's own arts (a Jupiter root) printed on it. Nothing is painted: the art's picture (`art_url`, the root's file,
 * shared not copied) is composited onto the kind's mock-up by the app. Home: Uranus, once flown (`flown_at`).
 */
export const goods = pgTable(
  'goods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** トート / Tシャツ / ステッカー / アクスタ / マグカップ / 缶バッジ (GOODS_KINDS) */
    kind: text('kind').notNull(),
    /** the art it was made from (no foreign key: a thrown-away art leaves the print as it was) */
    rootId: uuid('root_id'),
    artUrl: text('art_url').notNull(),
    title: text('title').notNull(),
    homePlanet: text('home_planet').notNull().default('uranus'),
    /** M-R352: who may see it — planet (everyone) | dachi (dachi only) | mine (the maker only); WORK_SCOPES */
    scope: text('scope').notNull().default('planet'),
    flownAt: timestamp('flown_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('goods_user_idx').on(t.userId, t.createdAt), index('goods_flown_idx').on(t.flownAt)],
);

/**
 * R12 (client 2026-11-25): the スペルブック — the spells a member keeps ({bati}'s tool): the kind, the talismans (Japanese
 * labels + the English behind them), a name from what it is about (renamed in words). At most SPELL_BOOK_MAX a member;
 * the same tag set is kept once (spell_key). Thrown away = gone (a hard delete: nothing else points at a kept spell).
 */
export const spellBook = pgTable(
  'spell_book',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(),
    name: text('name').notNull(),
    tagsJson: jsonb('tags_json').$type<SpellTag[]>().notNull(),
    /** R13: a song spell's lyrics with metatags (null: tags only) */
    lyricsJson: jsonb('lyrics_json').$type<SongLyrics>(),
    /** spellKey(kind, tags) (a song with lyrics: songSpellKey): the same spell is not kept twice */
    spellKey: text('spell_key').notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    /** M-R388: ★ (the スペルブック's page groups the ★ ones on top) */
    starred: boolean('starred').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('spell_book_user_idx').on(t.userId, t.createdAt), uniqueIndex('spell_book_user_key_uq').on(t.userId, t.spellKey)],
);

/** M-R253 §5: a flown work that came home and was told about ({bati}'s report is said once) */
export const workHomecomings = pgTable(
  'work_homecomings',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    /** `${kind}:${id}` of the flown post */
    key: text('key').notNull(),
    toldAt: timestamp('told_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/**
 * 星のホーム (M-R258): per member and planet — when the home was last opened (works that came after it sparkle and fall
 * in; never counted) and the member's own arrangement of their works in their place (ids, first = front).
 */
export const planetHomes = pgTable(
  'planet_homes',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    planet: text('planet').notNull(),
    lastVisitAt: timestamp('last_visit_at', { withTimezone: true }),
    orderJson: jsonb('order_json').$type<string[]>(),
    /** M-R262 (Saturn): the record's colour (black / pink / lavender / mint / gold / sky) */
    recordColour: text('record_colour'),
    /** planets 2-5 (M-R298): じぶんの空 — five continent keys (null = an empty slot); null = never chosen (the operator's five) */
    continentFavsJson: jsonb('continent_favs_json').$type<(string | null)[]>(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.planet] })],
);

/**
 * 惑星の作り直し 2-1〜2-3 (docs/planets.md): one row per planet work (any store: kind + work_id) — its hidden tags (set
 * when it is made, from the spell / settings), the visibility its maker chose (null = PLANET_WORK_DEFAULT_VISIBILITY)
 * and the automatic check before it may go public (a held work stays dachi, with the reason).
 */
export const planetWorkMeta = pgTable(
  'planet_work_meta',
  {
    kind: text('kind').notNull(),
    workId: uuid('work_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    planet: text('planet').notNull(),
    main: text('main'),
    moodsJson: jsonb('moods_json').$type<string[]>().notNull().default([]),
    bpm: integer('bpm'),
    /** dachi | public; null = the default (one constant, pending the client) */
    visibility: text('visibility'),
    /** unchecked | ok | held */
    checkState: text('check_state').notNull().default('unchecked'),
    /** client 2026-12-13 (ポーチ): its maker put it on sale — WORK_PRICE_JPY; 0 = free (the default) */
    priceJpy: integer('price_jpy').notNull().default(0),
    checkReason: text('check_reason'),
    checkedAt: timestamp('checked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.workId] }), index('planet_work_meta_planet_idx').on(t.planet, t.createdAt), index('planet_work_meta_user_idx').on(t.userId)],
);

/**
 * Client 2026-12-13 (ポーチ, design/pouch/DESIGN.md): a work bought — the buyer's right to play it in full, once and for
 * all. The pouch side is mana_ledger 'work_purchase' (−price), the maker's side earnings_ledger 'work_sale' (+their share),
 * all in one transaction. One row per buyer and work (never bought twice); the maker never buys their own.
 */
export const workPurchases = pgTable(
  'work_purchases',
  {
    buyerId: uuid('buyer_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(),
    workId: uuid('work_id').notNull(),
    makerId: uuid('maker_id')
      .notNull()
      .references(() => users.id),
    priceJpy: integer('price_jpy').notNull(),
    makerJpy: integer('maker_jpy').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.buyerId, t.kind, t.workId] }), index('work_purchases_maker_idx').on(t.makerId, t.createdAt), index('work_purchases_buyer_idx').on(t.buyerId, t.createdAt)],
);

/** the pouch's small per-member state: the yes to one-tap buying (asked once) */
export const pouchState = pgTable('pouch_state', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  buyConfirmedAt: timestamp('buy_confirmed_at', { withTimezone: true }),
  /** client 2026-12-13: a junior-high member (13–15) may SELL only after a guardian said yes (the real flow comes later) */
  guardianConsentAt: timestamp('guardian_consent_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * 2-4 continents (M-R298 / M-R299): the places a planet's public works drift to, as data — the operator's now
 * (creator_id null), members' later (M-R297). rule_json = {g, m, bpm?} (@obolo/shared workScore).
 */
export const continents = pgTable(
  'continents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    planet: text('planet').notNull(),
    key: text('key').notNull(),
    name: text('name').notNull(),
    creatorId: uuid('creator_id').references(() => users.id),
    ruleJson: jsonb('rule_json').$type<ContinentRule>().notNull(),
    /** the words it is found by (〔🔍 大陸をさがす〕 #tags) */
    tagsJson: jsonb('tags_json').$type<string[]>().notNull().default([]),
    /** the sky island, the landed scene, the shore view (null = not painted yet) */
    skyUrl: text('sky_url'),
    landUrl: text('land_url'),
    shoreUrl: text('shore_url'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex('continents_planet_key_uq').on(t.planet, t.key), index('continents_planet_idx').on(t.planet, t.sortOrder)],
);

/** 2-5 (M-R312): the continents a member was shown (〔旅〕) or landed on — 〔旅〕 picks the unseen ones first */
export const continentSeen = pgTable(
  'continent_seen',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    planet: text('planet').notNull(),
    key: text('key').notNull(),
    shownAt: timestamp('shown_at', { withTimezone: true }),
    landedAt: timestamp('landed_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.planet, t.key] })],
);

/**
 * Client 2026-12-09 (「ロビーと魔法の部屋」, room bookmarks): a magic room's BOOKMARK — never the talk itself (the talk's
 * text stays on the member's device). Just enough to list the room on any device and let {bati} go on from it when the
 * device has lost the talk (a new phone, Safari clearing a site's storage after 7 days unused): the kind, the work's
 * title / id / picture, the current spell (the talismans' Japanese labels), a short rule-made summary (≤ 600 chars) and
 * the done / seen / told marks. About 1 KB a room; at most BATI_ROOMS_MAX a member (the oldest go). `id` is the room's
 * own id from the device. Removed with the room (hard delete) and with the member (cascade). Retention: kept while the
 * room is; rooms untouched for 400 days are swept (docs/privacy/room-bookmarks.md).
 */
export const batiRooms = pgTable(
  'bati_rooms',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    kind: text('kind').notNull(),
    title: text('title'),
    workId: text('work_id'),
    thumb: text('thumb'),
    spellJson: jsonb('spell_json').$type<string[]>(),
    summary: text('summary'),
    /** making | done */
    status: text('status').notNull().default('making'),
    doneAt: timestamp('done_at', { withTimezone: true }),
    seenAt: timestamp('seen_at', { withTimezone: true }),
    toldAt: timestamp('told_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] }), index('bati_rooms_user_updated_idx').on(t.userId, t.updatedAt)],
);

/**
 * Client 2026-12-09: the text of {bati}'s talks (the lobby and every magic room), kept 88 days so the same account sees
 * the same talk on a phone and a PC. One row a message, its id from the device (a save is idempotent: the same id
 * replaces its body — a work card that finished, a spell that was answered). `body` is the message as the page keeps it,
 * cut to the small fields (a work is its id / kind / status / title / picture link; files and pictures are links to the
 * media already stored, never copied; no data: URLs) and at most BATI_MSG_MAX_BYTES. `pos` is its place in the talk.
 * Older than 88 days → purged daily (POST /admin/bati-talks/purge from the scheduled workflow, and per member on read);
 * the room bookmark (bati_rooms) stays so a room can still be continued. Gone with the member (cascade) and with the talk.
 */
export const batiTalkMessages = pgTable(
  'bati_talk_messages',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    talkId: text('talk_id').notNull(),
    id: text('id').notNull(),
    /** when the talk began (the lobby lists its talks by day) */
    talkAt: timestamp('talk_at', { withTimezone: true }).notNull(),
    pos: integer('pos').notNull(),
    who: text('who').notNull(),
    body: jsonb('body').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.talkId, t.id] }), index('bati_talk_messages_user_talk_idx').on(t.userId, t.talkId, t.pos), index('bati_talk_messages_created_idx').on(t.createdAt)],
);
