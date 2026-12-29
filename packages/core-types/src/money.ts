import { z } from 'zod';
import { WORK_KINDS } from './planets';
import { SaturnGenreIdSchema, VOICE_TEXT_MAX } from './genres';

/**
 * Money shapes shared by core and the web adapter (CORE-DESIGN §1, §5, §5a; DECISIONS #7, #8, #12, #14, #15).
 * Mana is an integer count of TENTHS everywhere (8 mana = 80); earnings are integer HUNDREDTHS of a yen (7.36 yen = 736).
 * Mana is own-service only: no transfer, no cash-out. Nothing here moves mana between users.
 */
export const MANA_UNIT = 'mana_tenths' as const;
export const YEN_UNIT = 'yen_hundredths' as const;
export const TENTHS_PER_MANA = 10;
/** earnings hundredths in one mana tenth (1 mana = 1 yen): a 8-mana work is 80 tenths = 800 hundredths */
export const HUNDREDTHS_PER_TENTH = 10;

/** seller earnings are payable this many days after the sale (DECISIONS #3, #12) */
export const EARNINGS_HOLD_DAYS = 14;
/** a user who cannot pay the storage fee gets this long before the owner decides what to delete; the core never deletes by itself (DECISIONS #7) */
export const STORAGE_GRACE_DAYS = 30;
/** the hidden technical per-file safety cap (DECISIONS #6): never shown as a quota */
export const HIDDEN_MAX_FILE_BYTES = 200 * 1024 * 1024;

/** monthly = the old monthly grant; gem = mana the member bought for themselves; gift = mana that came with an invite; operator = free mana the operator issued */
export const BUCKETS = ['monthly', 'gem', 'gift', 'operator'] as const;
export type Bucket = (typeof BUCKETS)[number];

export const ManaHistoryItem = z.object({
  at: z.number(),
  reason: z.string(),
  bucket: z.enum(BUCKETS),
  deltaTenths: z.number().int(),
  balanceAfterTenths: z.number().int(),
  /** what the entry was for ('avatar', ...) when it came from a hold/settle; absent otherwise */
  purpose: z.string().optional(),
  /** a settled job: what the member was charged was capped at the maximum shown before it started */
  capped: z.boolean().optional(),
  /** a settle / a job that delivered nothing: how much of the mana set aside went back to the balance */
  returnedTenths: z.number().int().optional(),
});
/** mana that ends on one Japan day (all lots with that date); `days` = days from today (0 = the end of today), `warn` = 14 / 7 / 3 / 1 when inside that step */
export const ManaExpiryItem = z.object({ at: z.number(), tenths: z.number().int().positive(), days: z.number().int(), warn: z.number().int().nullable() });
export type ManaExpiryItem = z.infer<typeof ManaExpiryItem>;
export const ManaExpiryDto = z.object({
  /** EXPIRY_MONTHS: mana ends this many months after it was issued (never more than 6) */
  months: z.number().int(),
  warnDays: z.array(z.number().int()),
  /** the core's clock, ms: the web counts days from this, never from the device */
  now: z.number(),
  /** the next few dates, soonest first */
  soon: z.array(ManaExpiryItem),
  /** how many dates there are in all (the full list: GET /v1/me/mana/expiry) */
  dates: z.number().int(),
  /** mana that ends inside the widest warning step, and the step the soonest date is in (null = nothing near) */
  warnTenths: z.number().int(),
  warn: z.number().int().nullable(),
});
export type ManaExpiryDto = z.infer<typeof ManaExpiryDto>;
export const ManaDto = z.object({
  monthlyTenths: z.number().int().nonnegative(),
  gemTenths: z.number().int().nonnegative(),
  /** mana that came with an invite, and free mana from the operator (both default 0 for older servers) */
  giftTenths: z.number().int().nonnegative().default(0),
  operatorTenths: z.number().int().nonnegative().default(0),
  /** reserved by jobs that are running now (not spendable; settled or given back when they end) */
  heldTenths: z.number().int().nonnegative().default(0),
  /** everything that can be spent right now (all four buckets, without what is held) */
  totalTenths: z.number().int().nonnegative(),
  nextRenewalAt: z.number().nullable(),
  /** unpaid storage fee (tenths); while above 0 new works and uploads are refused, posted works stay */
  storageDebtTenths: z.number().int().nonnegative(),
  history: z.array(ManaHistoryItem),
  /** when mana ends (stage 6A-2); absent from older servers */
  expiry: ManaExpiryDto.optional(),
});
export type ManaDto = z.infer<typeof ManaDto>;

/** GET /v1/me/avatar/price: the maximum the avatar can cost (shown before the consent card / photo), the member's balance and whether it is enough */
export const AvatarPriceDto = z.object({
  open: z.boolean(),
  maxTenths: z.number().int().nonnegative(),
  figureMaxTenths: z.number().int().nonnegative(),
  head3dMaxTenths: z.number().int().nonnegative(),
  /** the member is charged the real cost x (1 + marginBps/10000), never more than maxTenths */
  marginBps: z.number().int(),
  balanceTenths: z.number().int().nonnegative(),
  enough: z.boolean(),
  /** the short line under the maximum, from the core ('じっぴに もとづくよ'); the web shows no percent */
  note: z.string().optional(),
  /** when mana ends (months for the standing note; dates only matter when something ends soon) */
  expiry: ManaExpiryDto.optional(),
});
export type AvatarPriceDto = z.infer<typeof AvatarPriceDto>;

export const StorageDto = z.object({
  usedBytes: z.number().int().nonnegative(),
  /** the month's fee so far, assuming today's use for the rest of the period */
  monthEstimateTenths: z.number().int().nonnegative(),
  /** mana tenths per GB-month, for display (about 25 = 2.5 mana) */
  unitTenthsPerGb: z.number(),
  gbBytes: z.number().int(),
  debtTenths: z.number().int().nonnegative(),
  state: z.enum(['ok', 'grace', 'grace_over']),
  graceEndsAt: z.number().nullable(),
});
export type StorageDto = z.infer<typeof StorageDto>;

export const QuoteBody = z.object({ model: z.string().min(1).max(64), units: z.number().int().min(1).max(100_000).default(1) });
export const QuoteDto = z.object({ model: z.string(), units: z.number().int(), priceTenths: z.number().int().positive() });
export type QuoteDto = z.infer<typeof QuoteDto>;

export const MakingStartBody = QuoteBody.extend({ externalRef: z.string().max(128).optional() });
export const MakingJobDto = z.object({
  id: z.guid(),
  model: z.string(),
  units: z.number().int(),
  priceTenths: z.number().int(),
  state: z.enum(['charged', 'done', 'refunded']),
  createdAt: z.number(),
});
export type MakingJobDto = z.infer<typeof MakingJobDto>;

export const MediaKind = z.enum(['image', 'audio', 'video', 'model']);
export type MediaKind = z.infer<typeof MediaKind>;
export const MediaRegisterBody = z.object({
  kind: MediaKind,
  mime: z.string().min(3).max(100),
  bytes: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});
export const MediaDtoRow = z.object({
  mediaId: z.guid(),
  state: z.enum(['pending', 'ready']),
  /** true when the same file of the same owner was already stored: nothing new to upload or pay */
  existing: z.boolean(),
  uploadUrl: z.string().nullable(),
  storageKey: z.string(),
});
export type MediaRegisterDto = z.infer<typeof MediaDtoRow>;

/** POST /v1/works: the Moon create step hands over a finished job's files (kind decides the planet; art -> Jupiter, song -> Mercury) */
export const WorkCreateBody = z.object({
  kind: z.enum(WORK_KINDS),
  title: z.string().trim().min(1).max(120),
  mediaId: z.guid(),
  coverMediaId: z.guid().optional(),
  tags: z.array(z.string().min(1).max(40)).max(12).default([]),
  categoryId: z.string().max(64).optional(),
  /** voice only: the genre id picked when posting (default 'murmur'); any other kind refuses it */
  genre: SaturnGenreIdSchema.optional(),
  /** voice only: the text shown with the voice (at most 140 characters, sanitised; empty = the genre's calm default). Any other kind refuses it */
  text: z.string().max(VOICE_TEXT_MAX).optional(),
  /** song: seconds and highlight; defaults from the probe */
  payload: z
    .object({
      sec: z.number().min(0).max(1800).optional(),
      hl: z.object({ start: z.number().min(0), len: z.number().min(1).max(60) }).optional(),
      lyrics: z.string().max(5000).optional(),
    })
    .default({}),
  /** the making job this came from (kept in the version's origin) */
  makingJobId: z.guid().optional(),
  /** post at once (the usual Moon flow); false keeps it private in Bluena */
  post: z.boolean().default(false),
  price: z.union([z.literal(0), z.literal(8)]).default(0),
});
export const PostBody = z.object({ price: z.union([z.literal(0), z.literal(8)]).default(0) });
