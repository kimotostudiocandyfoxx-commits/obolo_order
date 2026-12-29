// The web's copy of THE ONE AVATAR SPEC (`AvatarSpec` in packages/core-types/src/avatar.ts; the web does not depend on that package, so the shape is declared here and a pin test (spec.test.ts)
// feeds both the same inputs and compares). Pure, no three.js. See CONSISTENCY-PLAN §3.1.
//   avatar = animal x colour x look (+ robe pattern, + kazari RESERVED / unused: owner D2, ships without hair / caps; optional so it can be added later without breaking anything, and already part of every cache key).
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';

export const AVATAR_SPEC_VERSION = 1 as const;
export type AvatarKazari = { item: string; colour: string };
export type AvatarSpec = { v: 1; kind: 'animal'; animal: ProfileAnimalId; colour: MemberColorId; look: LookId; robe?: string; /** RESERVED: leave out / null */ kazari?: AvatarKazari | null };
export const DEFAULT_LOOK: LookId = 'normal';
const ID = /^[a-z][a-z0-9-]{0,23}$/;
const isAnimal = (s: unknown): s is ProfileAnimalId => typeof s === 'string' && (PROFILE_ANIMAL_IDS as readonly string[]).includes(s);

export type AvatarSpecInput = { animal?: string | null; colour?: string | null; look?: string | null; robe?: string | null; kazari?: AvatarKazari | null };
/** a valid spec from loose input (a DTO, a query string), or null when the animal / colour is unknown. Unknown look = ふつう; an invalid robe id is dropped. Mirrors core-types `avatarSpecOf`. */
export function avatarSpecOf(i: AvatarSpecInput): AvatarSpec | null {
  if (!isAnimal(i.animal) || !isMemberColorId(i.colour)) return null;
  const k = i.kazari && ID.test(i.kazari.item) && ID.test(i.kazari.colour) ? i.kazari : null;
  return { v: 1, kind: 'animal', animal: i.animal, colour: i.colour, look: isLookId(i.look) ? i.look : DEFAULT_LOOK, ...(i.robe && ID.test(i.robe) ? { robe: i.robe } : {}), ...(k ? { kazari: k } : {}) };
}
/** canonical stable string `v1|animal|colour|look|robe|kazari` ('-' = absent). Same as core-types `avatarSpecKey`. */
export const avatarSpecKey = (s: Pick<AvatarSpec, 'animal' | 'colour' | 'look' | 'robe' | 'kazari'>): string => ['v' + AVATAR_SPEC_VERSION, s.animal, s.colour, s.look, s.robe ?? '-', s.kazari ? `${s.kazari.item}.${s.kazari.colour}` : '-'].join('|');
