import { z } from 'zod';

export const MEMBER_COLOR_IDS = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'] as const;
export const MemberColorId = z.enum(MEMBER_COLOR_IDS);
export type MemberColorId = z.infer<typeof MemberColorId>;

/** member | npc | test (npc is parked until after M4, DECISIONS #18) */
export const UserKind = z.enum(['member', 'npc', 'test']);
export type UserKind = z.infer<typeof UserKind>;

/** GET /v1/me. `ageBand`, `birthYear` and e-mail are NEVER part of any response (DECISIONS: ageClass is never sent). */
export const MeDto = z.object({
  id: z.guid(),
  displayName: z.string(),
  handle: z.string().nullable(),
  memberColor: MemberColorId.nullable(),
  /** the stored ダチのみ switch (one per user, default off) */
  friendsOnly: z.boolean(),
  /** the switch that really applies (forced on for an under-15 user); the age itself is not revealed to the client */
  effectiveFriendsOnly: z.boolean(),
  kind: UserKind,
  test: z.boolean(),
});
export type MeDto = z.infer<typeof MeDto>;

/** PUT /v1/me/friends-only */
export const FriendsOnlyBody = z.object({ friendsOnly: z.boolean() }).strict();
export type FriendsOnlyBody = z.infer<typeof FriendsOnlyBody>;
