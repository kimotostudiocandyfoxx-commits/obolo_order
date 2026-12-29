import { sql } from 'drizzle-orm';
import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, real, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * M1 tables (CORE-DESIGN §1). The SQL is in migrations/0000_init.sql (written by hand: CHECKs, partial indexes); schema.test.ts
 * checks that this file and the migrated database agree. Money, chat and collect tables do NOT exist in M1.
 * Every data table has `test boolean`: rows made by the seed or by test tooling are true, so one command can purge them and the real
 * environment can prove it has none (core_meta.env + a startup check).
 */
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const coreMeta = pgTable('core_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const users = pgTable('users', {
  /** = the old users.id (token bridge) */
  id: uuid('id').primaryKey(),
  handle: text('handle').unique(),
  handleChangedAt: ts('handle_changed_at'),
  displayName: text('display_name').notNull(),
  /** the age band is computed from this at read time (core-types ageBandOf); never sent to clients */
  birthYear: integer('birth_year'),
  friendsOnly: boolean('friends_only').notNull().default(false),
  memberColor: text('member_color'),
  /** profile (0004): birth is year + month only, never returned to a client */
  birthMonth: smallint('birth_month'),
  robeStyle: text('robe_style'),
  avatarKind: text('avatar_kind'),
  avatarId: text('avatar_id'),
  /** junior-high face: the mask / animal worn on the planets (migration 0005) */
  /** glasses of a face avatar (migration 0007) */
  glassesId: text('glasses_id'),
  /** 'eyes' | 'forehead' and the ear animal of a face avatar (migration 0008) */
  glassesWear: text('glasses_wear'),
  earsId: text('ears_id'),
  /** the look of an animal avatar: 'soft' | 'normal' | 'bold' (migration 0021, Phase D); null = ふつう */
  avatarLook: text('avatar_look'),
  /** the robe pattern of an animal avatar: 'classic' | 'whitish' | 'ombre' | 'deep' | 'midnight' (migration 0022); null = classic */
  avatarRobe: text('avatar_robe'),
  planetAvatarKind: text('planet_avatar_kind'),
  planetAvatarId: text('planet_avatar_id'),
  /** set only by a future guardian flow, never by the member's own PUT */
  guardianConsentAt: ts('guardian_consent_at'),
  profileCompletedAt: ts('profile_completed_at'),
  kind: text('kind').notNull().default('member'),
  status: text('status').notNull().default('active'),
  currentHeadVersion: integer('current_head_version'),
  /** the finished face figure (migration 0011): version + storage keys of the 512x768 and 256x384 webp; null until one was generated */
  figureVersion: integer('figure_version'),
  figureKey: text('figure_key'),
  figureThumbKey: text('figure_thumb_key'),
  /** the member's own 3D head (migration 0015): current version and {keys, fit, colours}; null until one exists */
  /** stage 3B round 4: the robe-repainted variants of the figure ({v: figure version, done: {'sky.full': key}, yen: spent}); reset when the figure is made again */
  robeFigure: jsonb('robe_figure').$type<{ v: number; done: Record<string, string>; yen: number } | null>(),
  head3dVersion: integer('head3d_version'),
  head3d: jsonb('head3d').$type<{ keys: { r?: string; m?: string; s?: string; card?: string }; fit: { s: number; dy: number; dx?: number; yaw?: number; roll?: number; chin?: number; glasses?: import('../head3d/glasses').CleanGlasses } | null; colours: { skin: string; hair: string } | null } | null>(),
  lastSeenAt: ts('last_seen_at'),
  /** account lifecycle (migration 0018): suspended by an admin / soft-deleted by the member / personal data purged */
  suspendedAt: ts('suspended_at'),
  deletedAt: ts('deleted_at'),
  purgedAt: ts('purged_at'),
  test: boolean('test').notNull().default(false),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const friendships = pgTable(
  'friendships',
  {
    userId: uuid('user_id').notNull().references(() => users.id),
    friendId: uuid('friend_id').notNull().references(() => users.id),
    status: text('status').notNull(),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.friendId] }), index('friendships_friend_idx').on(t.friendId)],
);

export const blocks = pgTable(
  'blocks',
  {
    blockerId: uuid('blocker_id').notNull().references(() => users.id),
    blockedId: uuid('blocked_id').notNull().references(() => users.id),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] }), index('blocks_blocked_idx').on(t.blockedId)],
);

export const media = pgTable(
  'media',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => users.id),
    kind: text('kind').notNull(),
    mime: text('mime').notNull(),
    bytes: bigint('bytes', { mode: 'number' }).notNull(),
    sha256: text('sha256').notNull(),
    storageKey: text('storage_key').notNull().unique(),
    state: text('state').notNull().default('pending'),
    meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('media_owner_idx').on(t.ownerId)],
);

export const works = pgTable(
  'works',
  {
    /** ONE row per work, one stable id, never copied (DECISIONS #1). The planet is derived from `kind`, never stored. */
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => users.id),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    coverMediaId: uuid('cover_media_id').references(() => media.id),
    currentVersion: integer('current_version').notNull().default(1),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    categoryId: text('category_id'),
    /** a voice's genre id (migration 0023; food|pet|vent|retire|fan|game|murmur|voiceplay); null for every other kind */
    genre: text('genre'),
    /** null = private (Bluena); set once when posted. The 88 h life is computed from it. */
    postedAt: ts('posted_at'),
    /** the author took it back: hidden from the My-○○, `posted_at` is kept so it cannot be flown again (DECISIONS #9, Q5) */
    takenBackAt: ts('taken_back_at'),
    pinned: boolean('pinned').notNull().default(false),
    priceYen: integer('price_yen').notNull().default(0),
    checkState: text('check_state').notNull().default('unchecked'),
    /** client key of POST /v1/works (Idempotency-Key): the same key never makes a second work (migration 0003) */
    createKey: text('create_key'),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [index('works_owner_posted_idx').on(t.ownerId, t.postedAt)],
);

export const workVersions = pgTable(
  'work_versions',
  {
    workId: uuid('work_id').notNull().references(() => works.id),
    version: integer('version').notNull(),
    mediaRefs: jsonb('media_refs').$type<{ role: string; mediaId: string }[]>().notNull().default([]),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    origin: jsonb('origin').$type<Record<string, unknown>>().notNull().default({}),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.workId, t.version] })],
);

export type RingRow = { id: string; name: string; order: number; workIds: string[] };
export const plazas = pgTable(
  'plazas',
  {
    userId: uuid('user_id').notNull().references(() => users.id),
    planet: text('planet').notNull(),
    rings: jsonb('rings').$type<RingRow[]>().notNull().default([]),
    oshi: jsonb('oshi').$type<{ categoryId: string; word: string }[]>().notNull().default([]),
    form: jsonb('form').$type<Record<string, unknown> | null>(),
    version: integer('version').notNull().default(1),
    lastVisitAt: ts('last_visit_at'),
    test: boolean('test').notNull().default(false),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.planet] })],
);

export const headAssets = pgTable(
  'head_assets',
  {
    userId: uuid('user_id').notNull().references(() => users.id),
    version: integer('version').notNull(),
    tier: text('tier').notNull(),
    mediaId: uuid('media_id').references(() => media.id),
    fit: jsonb('fit').$type<Record<string, unknown> | null>(),
    status: text('status').notNull().default('ready'),
    test: boolean('test').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.userId, t.version, t.tier] })],
);

/** one face-figure generation (migration 0011): state, cost, counters. Never the photo. */
export const figureJobs = pgTable(
  'figure_jobs',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    state: text('state').notNull().default('generating'),
    errorCode: text('error_code'),
    attempts: smallint('attempts').notNull().default(0),
    costCents: integer('cost_cents').notNull().default(0),
    earsId: text('ears_id').notNull(),
    route: text('route'),
    seconds: real('seconds'),
    version: integer('version'),
    idemKey: text('idem_key'),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
    finishedAt: ts('finished_at'),
  },
  (t) => [index('figure_jobs_user_idx').on(t.userId, t.createdAt)],
);

export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey(),
    at: ts('at').notNull().defaultNow(),
    actorId: uuid('actor_id'),
    type: text('type').notNull(),
    ref: text('ref'),
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    test: boolean('test').notNull().default(false),
  },
  (t) => [index('events_type_at_idx').on(t.type, t.at)],
);

/** append-only record of the face-photo consent a member accepted (migration 0004); holds no photo and no face data */
export const faceConsents = pgTable(
  'face_consents',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    consentVersion: text('consent_version').notNull(),
    acceptedAt: ts('accepted_at').notNull(),
    guardianConsent: boolean('guardian_consent').notNull().default(false),
    /** the self-declared guardian-permission check mark (legal L4); NOT the server-set guardian consent above */
    guardianPermission: boolean('guardian_permission').notNull().default(false),
    /** the photo consent text version shown (migration 0014) and the two boxes ticked before the camera opened */
    photoConsentVersion: text('photo_consent_version'),
    adultConfirmed: boolean('adult_confirmed').notNull().default(false),
    ownFaceConfirmed: boolean('own_face_confirmed').notNull().default(false),
    test: boolean('test').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('face_consents_user_idx').on(t.userId, t.acceptedAt)],
);

/** core-native login (migration 0006): no e-mail address, no code and no token is stored in the clear (hashes only) */
export const authIdentities = pgTable(
  'auth_identities',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    kind: text('kind').notNull(),
    identifierHash: text('identifier_hash').notNull(),
    /** a masked form of the address ("t***@e***.com", migration 0018), never the address */
    emailHint: text('email_hint'),
    test: boolean('test').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('auth_identities_user_idx').on(t.userId)],
);
export const loginCodes = pgTable(
  'login_codes',
  {
    id: uuid('id').primaryKey(),
    emailHash: text('email_hash').notNull(),
    codeHash: text('code_hash').notNull(),
    ipHash: text('ip_hash'),
    /** HMAC of the invite code typed with the request (migration 0009), or null */
    inviteHash: text('invite_hash'),
    attempts: integer('attempts').notNull().default(0),
    createdAt: ts('created_at').notNull(),
    expiresAt: ts('expires_at').notNull(),
    consumedAt: ts('consumed_at'),
    test: boolean('test').notNull(),
  },
  (t) => [index('login_codes_email_idx').on(t.emailHash, t.createdAt)],
);
/** invite-only sign-up (migration 0009): single-use codes minted by an admin script, stored as HMAC */
export const invites = pgTable('invites', {
  id: uuid('id').primaryKey(),
  codeHash: text('code_hash').notNull().unique(),
  note: text('note'),
  createdAt: ts('created_at').notNull(),
  expiresAt: ts('expires_at'),
  usedAt: ts('used_at'),
  usedBy: uuid('used_by').references(() => users.id),
  /** mana the invite carries (tenths), credited to the new member's gift bucket when the invite is claimed; funding says who paid for it (migration 0019) */
  manaTenths: integer('mana_tenths').notNull().default(0),
  funding: text('funding').notNull().default('none'),
  /** null = a purchased invite whose payment has not arrived yet: it cannot be used */
  fundedAt: ts('funded_at'),
  orderId: uuid('order_id'),
  inviterId: uuid('inviter_id').references(() => users.id),
  mintedBy: text('minted_by'),
  /** an admin took the code back (migration 0018) */
  revokedAt: ts('revoked_at'),
  test: boolean('test').notNull(),
});
export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    method: text('method').notNull(),
    createdAt: ts('created_at').notNull(),
    expiresAt: ts('expires_at').notNull(),
    lastUsedAt: ts('last_used_at'),
    revokedAt: ts('revoked_at'),
    /** a coarse device label and the last time the member proved the address again (migration 0018) */
    device: text('device'),
    reauthAt: ts('reauth_at'),
    test: boolean('test').notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

/** one background 3D-head job (migration 0015): state, cost, counters. Never a photo. */
export const head3dJobs = pgTable(
  'head3d_jobs',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    state: text('state').notNull().default('queued'),
    errorCode: text('error_code'),
    attempts: smallint('attempts').notNull().default(0),
    costCents: integer('cost_cents').notNull().default(0),
    earsId: text('ears_id').notNull(),
    figureVersion: integer('figure_version'),
    route: text('route'),
    seconds: real('seconds'),
    version: integer('version'),
    idemKey: text('idem_key'),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
    startedAt: ts('started_at'),
    finishedAt: ts('finished_at'),
  },
  (t) => [index('head3d_jobs_user_idx').on(t.userId, t.createdAt)],
);

export const allTables = { coreMeta, users, faceConsents, authIdentities, loginCodes, invites, sessions, friendships, blocks, media, works, workVersions, plazas, headAssets, figureJobs, head3dJobs, events };
