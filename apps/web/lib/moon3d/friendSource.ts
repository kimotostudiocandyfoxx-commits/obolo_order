/**
 * Where the flying friends of the Moon plaza come from, behind ONE switch (owner 12/20):
 *   'moonKit'    (default) the Moon friend: the modelled chibi body floating in low gravity + the member's real head (lib/trip3d/moonFriendKits.ts)
 *   'jupiterKit'           the Jupiter simplified friend (lib/trip3d/friendKits.ts: the member's head on a tiny winged Bati, baked head cards)
 *   'standin'              the Moon kit with its coded (cheap) body: what draws while the modelled body has not loaded
 * ?friends=moon|jupiter|standin. Pure (tested).
 */
export type FriendSource = 'jupiterKit' | 'moonKit' | 'standin' | 'moonWalk';
export const FRIEND_SOURCE_DEFAULT: FriendSource = 'moonWalk';
/** the Jupiter kit's head members (a friend wears one by a hash of its id) */
export const KIT_MEMBERS = ['p1', 'p7', 's03p', 's06', 's13', 'hijab'] as const;

export function friendSourceFrom(q: string | null): FriendSource {
  if (q === 'moon') return 'moonKit';
  if (q === 'jupiter') return 'jupiterKit';
  if (q === 'standin') return 'standin';
  if (q === 'moonWalk') return 'moonWalk'; // the friends WALK on the ground (lib/moon3d/wander.ts) with the standing body (lib/trip3d/moonWalk.ts)
  return FRIEND_SOURCE_DEFAULT;
}
/** what is really built: the Moon kit exists now (lib/trip3d/moonFriendKits.ts), so it is what it says unless the caller says it is missing */
export const effectiveSource = (s: FriendSource, moonKitAvailable = true): FriendSource => (!moonKitAvailable ? 'jupiterKit' : s);

/**
 * The flat chat picture of each kit head (owner 12/20: tapping a friend showed ANOTHER face in the flat chat). The plaza friend wears one of the 6 kit heads (whoOf) and
 * the flat chat has 12 chibis; a friend is now ONE identity: the chibi is derived from the SAME index (chatFigureId = KIT_CHIBI[whoOf(id)]), so the 3D head and the
 * 2D chibi always go together and the 6 other chibis are simply not used on the plaza. Matched by look (no new art): p1 young woman, dark hair -> e12 (dark hair), p7 older woman -> e05 (no older chibi exists: only roughly matched; e01 is kept free: it is the player's own chibi in the flat chat), s03p beard -> e03 (turban, beard), s06 afro -> d05 (afro), s13 braids -> e07 (braids), hijab -> e04 (hijab).
 * In production the member's own head and chibi are made from the same person, so this table disappears.
 */
/** THE single head -> chibi table. Known mismatches (audit 12/21, lib/moon3d/demoFriends.ts IDENTITY_GRADE, /lab/identity-sheet): p1 -> e12 BAD (long dark hair vs boy with glasses), p7 -> e05 BAD (older woman vs red curly hair), hijab -> e04 rough (scarf colour); the demo friend list leaves p1 / p7 people out. */
export const KIT_CHIBI: Record<(typeof KIT_MEMBERS)[number], string> = { p1: 'e12', p7: 'e05', s03p: 'e03', s06: 'd05', s13: 'e07', hijab: 'e04' };

/** the member head a friend wears (stable) */
export function whoOf(userId: string): number {
  let h = 0;
  for (const c of userId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % KIT_MEMBERS.length;
}

/**
 * Stage 5D (real members, ?core=1): a member with no generated head is drawn with ONE stand-in identity everywhere: the 3D plaza friend wears kit head `standInKitOf(id)` and the flat chat shows
 * the chibi that goes with it (KIT_CHIBI), so tapping a friend never changes who they are. The pool is only the kit heads whose chibi is a good / rough partner (lib/moon3d/demoFriends.ts
 * IDENTITY_GRADE: s03p, s06, s13, hijab; p1 and p7 are 'bad' pairs and p7's partner e05 is the player's own stand-in). null = the demo (whoOf), exactly as before. Set by the core plaza while it runs.
 */
const REAL_POOL = [2, 3, 4, 5] as const;
let standInPool: readonly number[] | null = null;
export const setStandInPool = (on: boolean): void => { standInPool = on ? REAL_POOL : null; };
/** the kit head index of a plaza friend: whoOf in the demo, the paired pool for real members */
export const standInKitOf = (userId: string): number => (standInPool ? standInPool[whoOf(userId) % standInPool.length] : whoOf(userId));
/** the flat chat's stand-in chibi of that same friend (the demo's KIT_CHIBI[whoOf] unless the real-member pool is on) */
export const standInChibiOf = (userId: string): string => KIT_CHIBI[KIT_MEMBERS[standInKitOf(userId)]];
/** a REAL member's stand-in (always the paired pool, whether or not the plaza is up): the kit head the plaza draws and the chibi the flat chat / lists draw are the same person */
export const realStandInKit = (userId: string): number => REAL_POOL[whoOf(userId) % REAL_POOL.length];
export const realStandInChibi = (userId: string): string => KIT_CHIBI[KIT_MEMBERS[realStandInKit(userId)]];

/** ?hero=avatar (default, walking) | moon (the floating Moon body) | moonBody (later) */
export type HeroSource = 'avatar' | 'moon' | 'moonBody';
/** 'moonBody' (default): the standing walk / run Moon body, the same as the friends, with the player's head; 'avatar' = the old walking Planet-mini avatar; 'moon' = the floating body */
export const HERO_SOURCE_DEFAULT: HeroSource = 'moonBody';
export const heroSourceFrom = (q: string | null): HeroSource => (q === 'moon' ? 'moon' : q === 'moonBody' ? 'moonBody' : q === 'avatar' ? 'avatar' : HERO_SOURCE_DEFAULT);
