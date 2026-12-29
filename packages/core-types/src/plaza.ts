import { z } from 'zod';
import { MemberColorId } from './user';
import { PLANET_IDS } from './planets';
import { LookFields } from './chat';
import { WorkDto } from './work';

export const PlanetIdSchema = z.enum(PLANET_IDS);

export const OshiSpot = z.object({ categoryId: z.string().min(1).max(32), word: z.string().max(24) });
export type OshiSpot = z.infer<typeof OshiSpot>;

/** the `rings.v1` stored shape of the web's interior store */
export const Ring = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(24),
  order: z.number().int().min(0).max(7),
  workIds: z.array(z.guid()).max(88),
});
export type Ring = z.infer<typeof Ring>;

/** the viewer's relation to the plaza owner ('blocked' never reaches a response: it is a 404) */
export const Relation = z.enum(['self', 'dachi', 'guest']);
export type Relation = z.infer<typeof Relation>;

/**
 * GET /v1/plazas/:userId/:planet (one request returns the whole plaza shape). `ageClass` is NOT part of it.
 * `version` is the optimistic-concurrency token (also sent as the ETag header); 0 = the owner never wrote this plaza.
 */
export const PlazaDto = z.object({
  userId: z.guid(),
  planet: PlanetIdSchema,
  displayName: z.string(),
  memberColor: MemberColorId.nullable(),
  /** posted works inside (not flying, not taken back, not deleted), capped at 88 */
  worksCount: z.number().int().min(0).max(88),
  /** 0..8 growth stage, computed from worksCount */
  stage: z.number().int().min(0).max(8),
  oshi: z.array(OshiSpot).max(8),
  online: z.boolean(),
  /** the owner's ダチのみ switch as it really applies (forced on for an under-15 owner) */
  friendsOnly: z.boolean(),
  relation: Relation,
  /** true when the viewer is a stranger to a ダチのみ plaza (seen in a list): the web shows the calm note 'ダチだけ'; fields above are blank */
  gated: z.boolean(),
  rings: z.array(Ring).max(8),
  form: z.record(z.string(), z.unknown()).nullable(),
  version: z.number().int().min(0),
});
export type PlazaDto = z.infer<typeof PlazaDto>;

export const PlazaListDto = z.object({ planet: PlanetIdSchema, items: z.array(PlazaDto) });
export type PlazaListDto = z.infer<typeof PlazaListDto>;

/** PATCH /v1/plazas/me/:planet (needs If-Match: <version>) */
export const PlazaPatchBody = z
  .object({
    rings: z.array(Ring).max(8).optional(),
    oshi: z.array(OshiSpot).max(8).optional(),
    form: z
      .record(z.string(), z.unknown())
      .refine((v) => JSON.stringify(v).length <= 2048, 'form too large')
      .nullable()
      .optional(),
  })
  .strict()
  .refine((b) => b.rings !== undefined || b.oshi !== undefined || b.form !== undefined, 'nothing to change');
export type PlazaPatchBody = z.infer<typeof PlazaPatchBody>;

/**
 * GET /v1/me/around?planet=: what is around the viewer's own tree / island (the web's Jupiter meadow): ONLY the viewer's mutual friends, each with their look (same fields as the ring / chat
 * member, so the rider is drawn without a second request), the works still flying (younger than 88 h, newest first) and how many works are inside (capped at 88). Works older than 88 h are
 * in the friend's room: GET /v1/plazas/:userId/:planet/works. Strangers, blocked members, closed accounts and (outside the core-test environment) test rows never appear.
 */
export const AroundFriend = z.object({
  userId: z.guid(),
  displayName: z.string(),
  memberColor: MemberColorId.nullable(),
  ...LookFields,
  online: z.boolean(),
  insideCount: z.number().int().min(0).max(88),
  flying: z.array(WorkDto).max(88),
});
export const AroundDto = z.object({ planet: PlanetIdSchema, friends: z.array(AroundFriend) });
export type AroundDto = z.infer<typeof AroundDto>;
