import { z } from 'zod';

export const HEAD_TIERS = ['R', 'M', 'S', 'card'] as const;
export const HeadTier = z.object({ url: z.string(), fit: z.record(z.string(), z.unknown()).nullable() });
/** GET /v1/users/:id/head: URLs only after the relation check; status 'none' = the web falls back as today (pickChibi2d) */
export const HeadDto = z.object({
  userId: z.guid(),
  version: z.number().int().nullable(),
  status: z.enum(['none', 'pending', 'ready', 'failed']),
  tiers: z.object({ R: HeadTier.optional(), M: HeadTier.optional(), S: HeadTier.optional(), card: HeadTier.optional() }),
});
export type HeadDto = z.infer<typeof HeadDto>;
