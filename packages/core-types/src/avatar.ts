import { z } from 'zod';
import { MemberColorId } from './user';
import { AvatarLookId } from './profile';

/**
 * THE ONE AVATAR SPEC (design/spec/moon-core/CONSISTENCY-PLAN.md §3.1). An avatar = animal x colour x look (+ robe pattern, + kazari later).
 * Every screen (fitting room, chat stage, Moon, Jupiter, Mercury, thumbnails) loads the 3D animal from this one value, and the thumbnail cache key is derived from it.
 *
 * Versioning: `v` is 1. New optional fields may be added to v1 (additive; absent = the default). Never remove or rename one.
 * - `robe`: the robe pattern id of the fitting room (web `lib/profile/robePattern` RobeId, e.g. 'classic'); absent = the default pattern. Kept an open id string here so the pattern list can grow without a core release.
 * - `kazari`: RESERVED, NOT USED YET (owner D2: ships without hair / caps; no DB column, no migration). It is optional so the spec can carry it later without a breaking change:
 *   `{ item, colour }` (web `lib/animal3d-hair/kazari.ts`). Today every producer leaves it out / null and every consumer ignores it, but it IS part of the cache key so adding it later never serves a stale picture.
 * Fox is not a choosable animal (story / cast only) and is not in this list.
 */
export const AVATAR_SPEC_ANIMAL_IDS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'] as const;
export const AvatarSpecAnimalId = z.enum(AVATAR_SPEC_ANIMAL_IDS);
export type AvatarSpecAnimalId = z.infer<typeof AvatarSpecAnimalId>;

export const AVATAR_SPEC_VERSION = 1 as const;
export const AVATAR_ROBE_ID_PATTERN = /^[a-z][a-z0-9-]{0,23}$/;
export const AvatarRobeId = z.string().regex(AVATAR_ROBE_ID_PATTERN);
/** RESERVED (see above). Shape of the later kazari slot. */
export const AvatarKazari = z.object({ item: z.string().regex(AVATAR_ROBE_ID_PATTERN), colour: z.string().regex(AVATAR_ROBE_ID_PATTERN) }).strict();
export type AvatarKazari = z.infer<typeof AvatarKazari>;

export const AvatarSpec = z.object({
  v: z.literal(AVATAR_SPEC_VERSION),
  kind: z.literal('animal'),
  animal: AvatarSpecAnimalId,
  colour: MemberColorId,
  look: AvatarLookId,
  robe: AvatarRobeId.optional(),
  /** reserved / unused: leave out (or null) */
  kazari: AvatarKazari.nullish(),
}).strict();
export type AvatarSpec = z.infer<typeof AvatarSpec>;

export const DEFAULT_AVATAR_LOOK: AvatarLookId = 'normal';

export type AvatarSpecInput = { animal: string; colour: string; look?: string | null; robe?: string | null; kazari?: { item: string; colour: string } | null };
/** builds a valid spec from loose input (a DTO, a query string); null when the animal / colour is not one of the ids. An unknown look = ふつう; an invalid robe id is dropped. */
export function avatarSpecOf(i: AvatarSpecInput): AvatarSpec | null {
  const a = AvatarSpecAnimalId.safeParse(i.animal), c = MemberColorId.safeParse(i.colour);
  if (!a.success || !c.success) return null;
  const l = AvatarLookId.safeParse(i.look ?? DEFAULT_AVATAR_LOOK);
  const r = i.robe != null ? AvatarRobeId.safeParse(i.robe) : null;
  const k = i.kazari != null ? AvatarKazari.safeParse(i.kazari) : null;
  return { v: AVATAR_SPEC_VERSION, kind: 'animal', animal: a.data, colour: c.data, look: l.success ? l.data : DEFAULT_AVATAR_LOOK, ...(r?.success ? { robe: r.data } : {}), ...(k?.success ? { kazari: k.data } : {}) };
}

/**
 * The canonical, stable string of a spec: `v1|animal|colour|look|robe|kazari` with '-' for an absent robe / kazari. Same spec => same string on every device (field order fixed, no JSON key order).
 * Used as `data-look-*` signature and as the head of every thumbnail cache key. A DEFAULT-equivalent spec (robe undefined) and an explicit robe differ on purpose: the web resolves the default itself.
 */
export function avatarSpecKey(s: Pick<AvatarSpec, 'animal' | 'colour' | 'look' | 'robe' | 'kazari'>): string {
  const k = s.kazari ? `${s.kazari.item}.${s.kazari.colour}` : '-';
  return ['v' + AVATAR_SPEC_VERSION, s.animal, s.colour, s.look, s.robe ?? '-', k].join('|');
}
