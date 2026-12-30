import { z } from 'zod';
import { AvatarSpec } from './avatar';
import { SaturnGenreIdSchema, SATURN_OSHI_MAX } from './genres';

/**
 * Saturn (ボイス玉) feed, Phase 1 = My Saturn (SATURN-DESIGN §(d1)). Nothing here carries a like, a play count, a follower count or any ranking:
 * the feed is a seeded shuffle with author round-robin (SATURN-DESIGN §b3).
 */
export const ORB_SOURCES = ['friend', 'oshi', 'recent', 'genre', 'host'] as const;
export type OrbSource = (typeof ORB_SOURCES)[number];

export const OrbDto = z.object({
  workId: z.guid(),
  /** why this orb is here: a mutual ダチ, one of the viewer's 推し genres, or a stranger's recent voice. A lane position is NOT a ranking. */
  source: z.enum(ORB_SOURCES),
  author: z.object({ userId: z.guid(), displayName: z.string(), avatarSpec: AvatarSpec.nullable() }),
  genre: SaturnGenreIdSchema,
  /** the text shown with the voice (always present: the poster's, or the genre's calm default), at most 140 characters */
  text: z.string(),
  /** the voice's length in seconds (<= 60) */
  durationSec: z.number().nonnegative(),
  /** epoch ms */
  postedAt: z.number(),
  /** epoch ms when the 88 hours end (the orb's remaining life = flyUntil - now) */
  flyUntil: z.number(),
  /** three sizes only: 1 short, 2 medium, 3 long (never a popularity signal) */
  sizeClass: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  /** where the audio plays from (the media base + storage key, like every work). A signed short-lived URL replaces it later (SATURN-DESIGN §d1). */
  mediaUrl: z.string(),
});
export type OrbDto = z.infer<typeof OrbDto>;

export const OrbRowDto = z.object({ rowId: z.string(), orbs: z.array(OrbDto).min(1).max(3) });
export type OrbRowDto = z.infer<typeof OrbRowDto>;

/** explore only: the stable shape of the course this feed belongs to (SATURN-EXPLORE-DESIGN §4/§5). Deterministic: the same genre + course (or the same host) always gives the same values. */
export const ExploreCourseInfo = z.object({
  kind: z.enum(['genre', 'host']),
  genre: SaturnGenreIdSchema.optional(),
  host: z.guid().optional(),
  /** which of the 3 fixed shapes of a genre (0-2); for a host the stable shape derived from their user id (also 0-2) */
  shape: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  /** a 32-bit unsigned seed the client generator may use for the exact curve (hash32 of the same key) */
  seed: z.number().int().nonnegative(),
});
export type ExploreCourseInfo = z.infer<typeof ExploreCourseInfo>;

export const OrbFeedDto = z.object({
  /** only on `mode=explore` answers */
  course: ExploreCourseInfo.optional(),
  rows: z.array(OrbRowDto),
  /** opaque; pass it back to get the next rows. null = the pool is dry for now (the calm end state: いまは ぜんぶ きいたよ) */
  cursor: z.string().nullable(),
});
export type OrbFeedDto = z.infer<typeof OrbFeedDto>;

export const OrbSeenBody = z.object({ action: z.enum(['heard', 'skipped']).default('skipped') }).strict();
export type OrbSeenBody = z.infer<typeof OrbSeenBody>;

/** POST .../orbs/:workId/heard: the voice was played to the end. It is only REMEMBERED (so it is not offered again); it is NEVER collected by this call. */
export const OrbHeardDto = z.object({ heard: z.literal(true) });
export type OrbHeardDto = z.infer<typeof OrbHeardDto>;

/** POST .../orbs/:workId/collect: the explicit second tap puts a heard voice into Bluena (idempotent) */
export const OrbCollectDto = z.object({
  /** false when the shelf could not take it (bag full / shelf full); the voice stays heard */
  collected: z.boolean(),
  already: z.boolean(),
  reason: z.enum(['BAG_FULL', 'SAVED_LIMIT']).optional(),
});
export type OrbCollectDto = z.infer<typeof OrbCollectDto>;

/** GET/PUT /v1/me/saturn/oshi-genres: the viewer's followed genres, in the fixed genre order, at most 8 */
export const OshiGenresBody = z.object({ genres: z.array(SaturnGenreIdSchema).max(SATURN_OSHI_MAX) }).strict();
export type OshiGenresBody = z.infer<typeof OshiGenresBody>;
export const OshiGenresDto = OshiGenresBody;
export type OshiGenresDto = OshiGenresBody;

export const WorkGenreBody = z.object({ genre: SaturnGenreIdSchema }).strict();
export type WorkGenreBody = z.infer<typeof WorkGenreBody>;

/** GET /v1/planets/saturn/explore/courses: whether each PUBLIC genre course has enough voices for this viewer right now. Booleans only: NEVER a count (no popularity signal). 7 entries (ぐち has no public course). */
export const ExploreCourseListDto = z.object({ genres: z.array(z.object({ genre: SaturnGenreIdSchema, awake: z.boolean() })) });
export type ExploreCourseListDto = z.infer<typeof ExploreCourseListDto>;
