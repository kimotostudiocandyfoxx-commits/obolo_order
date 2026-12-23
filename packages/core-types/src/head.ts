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

/**
 * The member's own 3D head (stage 3B), the same shape on the own profile, the public profile, the friend ring and chat members.
 * `null` / absent = none yet: the web keeps the stand-in head. `fit` is how the web seats the head on the canonical Moon body
 * (lib/user/head3dFit.ts): `s` = head scale, `dy` = vertical offset in figure units. `colours` are sampled from the head's own front view.
 */
export const Head3dState = z.enum(['none', 'queued', 'running', 'ready', 'failed']);
export const Head3dDto = z.object({
  state: Head3dState,
  version: z.number().int().nullable(),
  /** tier files (finished, immutable per version); only the tiers that exist. r = rich, m = medium (plaza hero, near friends), s = small (far friends), card = 256 px front portrait */
  urls: z.object({ r: z.string().optional(), m: z.string().optional(), s: z.string().optional(), card: z.string().optional() }),
  fit: z.object({ s: z.number(), dy: z.number(), dx: z.number().optional(), yaw: z.number().optional(), roll: z.number().optional(), chin: z.number().optional(), glasses: z.object({ l: z.tuple([z.number(), z.number()]), r: z.tuple([z.number(), z.number()]), z: z.number(), rad: z.number(), roll: z.number(), uvDark: z.tuple([z.number(), z.number()]), uvGold: z.tuple([z.number(), z.number()]) }).optional() }).nullable(),
  colours: z.object({ skin: z.string(), hair: z.string() }).nullable(),
});
export type Head3dDto = z.infer<typeof Head3dDto>;
