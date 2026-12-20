import { z } from 'zod';

export const MEMBER_COLOR_IDS = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'] as const;
export const MemberColorId = z.enum(MEMBER_COLOR_IDS);
export type MemberColorId = z.infer<typeof MemberColorId>;

export const PlazaLock = z.enum(['open', 'friends']);
export type PlazaLock = z.infer<typeof PlazaLock>;

/** member | npc | test (npc is parked until after M4, DECISIONS #18) */
export const UserKind = z.enum(['member', 'npc', 'test']);
export type UserKind = z.infer<typeof UserKind>;

/** GET /v1/me. `ageBand`, `birthYear` and e-mail are NEVER part of any response (DECISIONS: ageClass is never sent). */
export const MeDto = z.object({
  id: z.guid(),
  displayName: z.string(),
  handle: z.string().nullable(),
  memberColor: MemberColorId.nullable(),
  plazaLock: PlazaLock,
  /** the lock that really applies (an under-15 user is always 'friends'); the age itself is not revealed to the client */
  effectiveLock: PlazaLock,
  kind: UserKind,
  test: z.boolean(),
});
export type MeDto = z.infer<typeof MeDto>;

export const PlazaLockBody = z.object({ lock: PlazaLock }).strict();
export type PlazaLockBody = z.infer<typeof PlazaLockBody>;
