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
 * GET /v1/me/around?planet=: what is around the viewer's own tree / island (the web's Jupiter meadow): the viewer's mutual friends AND the people the viewer oshi'd (`relation`; strangers never), each with their look (same fields as the ring / chat
 * member, so the rider is drawn without a second request), the works still flying (younger than 88 h, newest first) and how many works are inside (capped at 88). Works older than 88 h are
 * in the friend's room: GET /v1/plazas/:userId/:planet/works. Strangers, blocked members, closed accounts and (outside the core-test environment) test rows never appear.
 */
/** a member may oshi at most this many people (owner 2026-12-29: 8888; genre oshi is 8) */
export const OSHI_PEOPLE_MAX = 8888;
/** GET /v1/me/oshi page size (default / largest) */
export const OSHI_PAGE = { default: 100, max: 200 } as const;
/** how this member is around the viewer: a mutual `friend`, or a person the viewer follows (`oshi`). A friend is always `friend` (as in the old API, a dachi is in the 推し list by themselves). */
export const AROUND_RELATIONS = ['friend', 'oshi'] as const;
export const AroundRelation = z.enum(AROUND_RELATIONS);
export type AroundRelation = z.infer<typeof AroundRelation>;
export const AroundMember = z.object({
  userId: z.guid(),
  displayName: z.string(),
  memberColor: MemberColorId.nullable(),
  ...LookFields,
  relation: AroundRelation,
  online: z.boolean(),
  insideCount: z.number().int().min(0).max(88),
  flying: z.array(WorkDto).max(88),
});
export type AroundMember = z.infer<typeof AroundMember>;
export const AroundDto = z.object({ planet: PlanetIdSchema, members: z.array(AroundMember) });
export type AroundDto = z.infer<typeof AroundDto>;

/** GET /v1/me/oshi: the viewer's oshi people (friends first, 'in by themselves', then the people followed, newest first, as the old API's oshiList; no ranking); `open` = their plaza is open to the viewer right now (a person who turned ダチのみ on stays in the list, greyed, and shows nothing) */
export const OshiPersonDto = z.object({ userId: z.guid(), displayName: z.string(), memberColor: MemberColorId.nullable(), ...LookFields, open: z.boolean(), friend: z.boolean() });
export type OshiPersonDto = z.infer<typeof OshiPersonDto>;
export const OshiPeopleDto = z.object({ items: z.array(OshiPersonDto), max: z.number().int(), /** the position of the next page (null = the end); newest added first, stable */ nextCursor: z.string().nullable() });
export type OshiPeopleDto = z.infer<typeof OshiPeopleDto>;
