/**
 * Where the flying friends of the Moon plaza come from, behind ONE switch (owner 12/20):
 *   'moonKit'    (default) the Moon friend: the modelled chibi body floating in low gravity + the member's real head (lib/trip3d/moonFriendKits.ts)
 *   'jupiterKit'           the Jupiter simplified friend (lib/trip3d/friendKits.ts: the member's head on a tiny winged Bati, baked head cards)
 *   'standin'              the Moon kit with its coded (cheap) body: what draws while the modelled body has not loaded
 * ?friends=moon|jupiter|standin. Pure (tested).
 */
export type FriendSource = 'jupiterKit' | 'moonKit' | 'standin' | 'moonWalk';
export const FRIEND_SOURCE_DEFAULT: FriendSource = 'moonKit';
/** the Jupiter kit's head members (a friend wears one by a hash of its id) */
export const KIT_MEMBERS = ['p1', 'p7', 's03p', 's06', 's13', 'hijab'] as const;

export function friendSourceFrom(q: string | null): FriendSource {
  if (q === 'moon') return 'moonKit';
  if (q === 'jupiter') return 'jupiterKit';
  if (q === 'standin') return 'standin';
  if (q === 'moonWalk') return 'moonWalk'; // the friends WALK on the ground (lib/moon3d/wander.ts); drawn with the Moon kit until the walking body exists
  return FRIEND_SOURCE_DEFAULT;
}
/** what is really built: the Moon kit exists now (lib/trip3d/moonFriendKits.ts), so it is what it says unless the caller says it is missing */
export const effectiveSource = (s: FriendSource, moonKitAvailable = true): FriendSource => (s === 'jupiterKit' || !moonKitAvailable ? (s === 'jupiterKit' || !moonKitAvailable ? 'jupiterKit' : s) : s === 'moonWalk' ? 'moonKit' : s);

/** the member head a friend wears (stable) */
export function whoOf(userId: string): number {
  let h = 0;
  for (const c of userId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % KIT_MEMBERS.length;
}

/** ?hero=avatar (default, walking) | moon (the floating Moon body) | moonBody (later) */
export type HeroSource = 'avatar' | 'moon' | 'moonBody';
/** the walking avatar now (owner 12/20: the Moon hero walks); 'moonBody' = the new standing / walking Moon body, built elsewhere: until it exists it draws the avatar */
export const HERO_SOURCE_DEFAULT: HeroSource = 'avatar';
export const heroSourceFrom = (q: string | null): HeroSource => (q === 'moon' ? 'moon' : q === 'moonBody' ? 'moonBody' : q === 'avatar' ? 'avatar' : HERO_SOURCE_DEFAULT);
