/**
 * Where the flying friends of the Moon plaza come from, behind ONE switch (owner 12/20):
 *   'jupiterKit' (now)  the Jupiter simplified friend model (lib/trip3d/friendKits.ts: the member's head on a tiny winged Bati, baked head cards)
 *   'moonKit'    (later) the Moon-specific floating friend model another agent is building (lib/trip3d/moonFriendKits*); not available yet, falls back
 *   'standin'    the plain chibi-on-a-cloud stand-in of the first version (kept for tests and as the fallback)
 * ?friends=jupiter|moon|standin. Pure (tested).
 */
export type FriendSource = 'jupiterKit' | 'moonKit' | 'standin';
export const FRIEND_SOURCE_DEFAULT: FriendSource = 'jupiterKit';
/** the Jupiter kit's head members (a friend wears one by a hash of its id) */
export const KIT_MEMBERS = ['p1', 'p7', 's03p', 's06', 's13', 'hijab'] as const;

export function friendSourceFrom(q: string | null): FriendSource {
  if (q === 'standin') return 'standin';
  if (q === 'moon') return 'moonKit';
  if (q === 'jupiter') return 'jupiterKit';
  return FRIEND_SOURCE_DEFAULT;
}
/** what is really built: the Moon kit does not exist yet, so it is the Jupiter kit until it lands */
export const effectiveSource = (s: FriendSource, moonKitAvailable = false): FriendSource => (s === 'moonKit' && !moonKitAvailable ? 'jupiterKit' : s);

/** the member head a friend wears (stable) */
export function whoOf(userId: string): number {
  let h = 0;
  for (const c of userId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % KIT_MEMBERS.length;
}
