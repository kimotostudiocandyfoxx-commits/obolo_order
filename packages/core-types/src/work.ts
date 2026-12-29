import { z } from 'zod';
import { WORK_KINDS, PLANET_IDS } from './planets';
import { SaturnGenreIdSchema } from './genres';

const Highlight = z.object({ start: z.number(), len: z.number(), clip: z.string().optional() });
/** the web's `Media` (apps/web/lib/planet/work.ts): how a work plays */
export const MediaDto = z.discriminatedUnion('t', [
  z.object({ t: z.literal('art'), src: z.string() }),
  z.object({ t: z.literal('voice'), src: z.string(), sec: z.number(), text: z.string().optional(), photo: z.string().optional() }),
  z.object({ t: z.literal('audio'), src: z.string(), sec: z.number(), cover: z.string(), hl: Highlight, lyrics: z.string().optional() }),
  z.object({ t: z.literal('video'), src: z.string(), poster: z.string(), sec: z.number(), hl: Highlight }),
  z.object({ t: z.literal('text'), cover: z.string(), pages: z.array(z.object({ img: z.string().optional(), text: z.string().optional() })) }),
  z.object({ t: z.literal('model3d'), src: z.string(), cover: z.string() }),
  z.object({ t: z.literal('game'), cover: z.string(), entry: z.string(), demo: z.object({ src: z.string(), poster: z.string() }).optional() }),
]);
export type MediaDto = z.infer<typeof MediaDto>;

/**
 * A work as the web's `WorkRef` plus `price` / `posted` / `flying`. Times are epoch milliseconds (like the web). Never carries who kept it
 * or how many kept it (rule: no ranking, creators never see keepers).
 */
export const WorkDto = z.object({
  id: z.guid(),
  kind: z.enum(WORK_KINDS),
  /** derived from `kind`; null while private */
  planet: z.enum(PLANET_IDS).nullable(),
  authorId: z.guid(),
  authorName: z.string(),
  title: z.string(),
  cover: z.string(),
  media: MediaDto,
  createdAt: z.number(),
  publishedAt: z.number().nullable(),
  categoryId: z.string().optional(),
  tags: z.array(z.string()),
  /** a voice's genre id (Saturn, SATURN-GENRES.md); present on voice works only */
  genre: SaturnGenreIdSchema.optional(),
  /** 0 = a normal work, 8 = for sale (a flat 8) */
  price: z.number().int().nullable(),
  pinned: z.boolean(),
  /** inside its 88 hours (posted_at + 88 h not reached) */
  flying: z.boolean(),
  /** epoch ms when the flying life ends (null when not posted) */
  flyUntil: z.number().nullable(),
});
export type WorkDto = z.infer<typeof WorkDto>;

export const WorksPageDto = z.object({ items: z.array(WorkDto), nextCursor: z.string().nullable() });
export type WorksPageDto = z.infer<typeof WorksPageDto>;

export const FlyingDto = z.object({ items: z.array(WorkDto) });
export type FlyingDto = z.infer<typeof FlyingDto>;
