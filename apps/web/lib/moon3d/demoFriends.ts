import { KIT_CHIBI, KIT_MEMBERS, whoOf } from './friendSource';

/**
 * THE DEMO IDENTITY AUDIT (owner 12/21: in the plaza a friend's 3D face and the flat chat's chibi differed). In the demo the plaza head is picked by a hash of the user id (whoOf) from the six
 * kit heads, and the flat chat shows the chibi KIT_CHIBI[member] (friendSource.ts, the single mapping table). The heads and the chibis are different art sets, so some pairs are NOT the same
 * person. Judged by eye on /lab/identity-sheet (3D head render beside its chibi: hair, skin, accessories, gender presentation):
 *   s03p -> e03  good   turban + beard both
 *   s06  -> d05  good   dark curly afro, same skin
 *   s13  -> e07  good   long braids, same skin
 *   hijab-> e04  rough  hijab and face match, the scarf colour differs (blue head, green chibi)
 *   p1   -> e12  BAD    3D: young woman, long dark hair, no glasses / 2D: boy with short hair and round glasses
 *   p7   -> e05  BAD    3D: older woman, grey hair, glasses / 2D: red curly hair, freckles (no older chibi exists)
 * A 'bad' pair is not used in the demo: DEMO_FRIEND_IDS keeps only demo users whose plaza head has a good / rough partner (assets are NOT deleted; the ids are just not in the demo list).
 * In production this whole table disappears: each user's 3D head and 2D chibi / stickers are derived from the SAME face source record (see design/spec/moon-core/MOON-UI.md, IDENTITY-PIPELINE).
 */
export type Grade = 'good' | 'rough' | 'bad';
export const IDENTITY_GRADE: Record<(typeof KIT_MEMBERS)[number], { grade: Grade; note: string }> = {
  p1: { grade: 'bad', note: '3D long dark hair, no glasses / 2D boy, short hair, glasses' },
  p7: { grade: 'bad', note: '3D older woman, grey hair / 2D red curly hair, freckles' },
  s03p: { grade: 'good', note: 'turban + beard' },
  s06: { grade: 'good', note: 'dark curly afro' },
  s13: { grade: 'good', note: 'long braids' },
  hijab: { grade: 'rough', note: 'hijab matches, colour differs (blue / green)' },
};
/** the number of dummy people in lib/moon/moonMock.ts (f0 .. f29) */
export const DEMO_USER_COUNT = 30;
const all = Array.from({ length: DEMO_USER_COUNT }, (_, i) => `f${i}`);
const memberOf = (id: string) => KIT_MEMBERS[whoOf(id)];
const rank = (g: Grade) => (g === 'good' ? 2 : g === 'rough' ? 1 : 0);
/** the demo friends (ring / plaza / thread lists): only people whose plaza head has a good or rough 2D partner; if fewer than 4 would remain, the best of the rest are kept */
export const DEMO_FRIEND_IDS: readonly string[] = (() => {
  const ok = all.filter((id) => IDENTITY_GRADE[memberOf(id)].grade !== 'bad');
  if (ok.length >= 4) return ok;
  return [...all].sort((a, b) => rank(IDENTITY_GRADE[memberOf(b)].grade) - rank(IDENTITY_GRADE[memberOf(a)].grade)).slice(0, 4);
})();
export const isDemoFriend = (id: string) => DEMO_FRIEND_IDS.includes(id);
/** every demo friend's flat-chat chibi (the single table is KIT_CHIBI) */
export const demoChibiOf = (id: string): string => KIT_CHIBI[memberOf(id)];
