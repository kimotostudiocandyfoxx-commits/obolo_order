// LEGACY FALLBACK ONLY (W1-a, CONSISTENCY-PLAN §3.1 item 5): this painted-art 2D renderer is a second renderer that cannot draw robe patterns / kazari and can drift from the 3D avatar.
// The one picture of an avatar is `avatarThumb(spec, px)` (lib/avatar/thumb.ts), baked from the 3D model. Use this only while 3D / WebGL is not available. Retired once every screen uses avatarThumb.
import { isMemberColorId, memberColorOf, type MemberColorId } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS, REGION_NAMES, isProfileAnimalId, type ProfileAnimalId } from './defaultProfile';
import { regionIdsFromRgba, recolourAnimalPixels, statsOf, tintsOf } from './recolourAnimal';
import { applyLook, isLookId, recolourTintsFor, type LookId, type Sprite } from './looksOverlay';
import type { Tint } from './palettes';

/**
 * THE DEFAULT PROFILE (Phase D, design/spec/moon-core/PROFILE-FLOW.md): one of 8 animals x one of 8 member colours x one of 3 looks, free.
 * This file is the pure part: the spec of a default profile, the mapping of OLD animal ids to the 8 (members who chose an animal before the
 * default profile existed keep working), the `dp:` token that travels through the existing `figureUrl` slots, and the recolour + look compose
 * (the same maths as scripts/profile/looks.mjs; the browser loader / worker / cache is defaultFigureClient.ts).
 */
export type DefaultSpec = { animal: ProfileAnimalId; colour: MemberColorId; look: LookId };

/** each animal's own source colour = the default 1:1 assignment (owner): the colour a new pick starts with */
export const DEFAULT_COLOUR_OF: Record<ProfileAnimalId, MemberColorId> = { dog: 'wakaba', cat: 'fuji', rabbit: 'sakura', sheep: 'coral', wolf: 'ruri', deer: 'mint', hamster: 'tamago', koala: 'sky' };
export const DEFAULT_LOOK: LookId = 'normal';
export const ANIMAL_JA: Record<ProfileAnimalId, string> = { dog: 'いぬ', cat: 'ねこ', rabbit: 'うさぎ', sheep: 'ひつじ', wolf: 'おおかみ', deer: 'しか', hamster: 'ハムスター', koala: 'コアラ' };
export const animalJaOf = (a: ProfileAnimalId): string => ANIMAL_JA[a];

/**
 * Old animal ids -> the 8. The stored value is never rewritten: it is mapped when drawn. panda -> deer and mouse -> hamster are the owner's swaps; fox (story character, no longer
 * selectable) -> wolf (the nearest canine); the rest of the old 12-face list and the core's wider candidate list go to the nearest of the 8 by look. An id nobody knows is picked by the member id
 * (stable, the same on every screen) so nobody ends up with nothing.
 */
export const LEGACY_ANIMAL: Record<string, ProfileAnimalId> = {
  panda: 'deer', mouse: 'hamster', fox: 'wolf', bear: 'koala', 'polar-bear': 'koala', 'red-panda': 'cat', tiger: 'cat', lion: 'cat', penguin: 'hamster', owl: 'hamster', otter: 'hamster', hedgehog: 'hamster', squirrel: 'hamster',
  capybara: 'hamster', unicorn: 'sheep', dragon: 'wolf', phoenix: 'rabbit', elephant: 'koala', gorilla: 'koala', frog: 'deer', turtle: 'deer', snake: 'wolf', dolphin: 'sheep', shark: 'wolf', whale: 'sheep', octopus: 'rabbit', axolotl: 'rabbit', beetle: 'hamster',
};
const hashOf = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.codePointAt(0)!) >>> 0; return h; };
export function profileAnimalOf(id: string | null | undefined, userId = ''): ProfileAnimalId {
  if (isProfileAnimalId(id)) return id;
  if (id && LEGACY_ANIMAL[id]) return LEGACY_ANIMAL[id];
  return PROFILE_ANIMAL_IDS[hashOf(`${userId}:${id ?? ''}`) % PROFILE_ANIMAL_IDS.length];
}

type SpecInput = { memberColor?: string | null; avatar?: { kind: string; id: string | null } | null; avatarLook?: string | null };
/**
 * The default-profile spec of a profile DTO (own, friend, ring member, chat member), or null when the member is not an animal avatar (face / mask / unknown: those keep their own look).
 * Colour = the member colour (a legacy row without one gets the deterministic colour of the id, like memberLook.ts); look = `avatarLook`, `normal` when absent (old rows, an older core).
 */
export function defaultSpecOf(p: SpecInput | null | undefined, userId = ''): DefaultSpec | null {
  if (!p || p.avatar?.kind !== 'animal') return null;
  return { animal: profileAnimalOf(p.avatar.id, userId), colour: isMemberColorId(p.memberColor) ? p.memberColor : memberColorOf(userId || 'x'), look: isLookId(p.avatarLook) ? p.avatarLook : DEFAULT_LOOK };
}

/** the token that stands for a default figure wherever a `figureUrl` string is carried; drawn through useDefaultFigureUrl (components draw it as an image once it is composed) */
export const DP_PREFIX = 'dp:';
export const dpToken = (s: DefaultSpec): string => `${DP_PREFIX}${s.animal}:${s.colour}:${s.look}`;
export function parseDpToken(u: string | null | undefined): DefaultSpec | null {
  if (!u || !u.startsWith(DP_PREFIX)) return null;
  const [a, c, l] = u.slice(DP_PREFIX.length).split(':');
  return isProfileAnimalId(a) && isMemberColorId(c) && isLookId(l) ? { animal: a, colour: c, look: l } : null;
}

/** the base art and its region ids (decoded) */
export type DefaultBase = { rgba: Uint8Array | Uint8ClampedArray; w: number; h: number; labels: Uint8Array };
export const LOOK_SPRITES = ['blush', 'brow', 'lash', 'swirl-round', 'swirl-wolf'] as const;

/** recolour (the look's blush-off tints) then the look on top: the pixels of one default profile at full size (1024 x 1536). Pure, deterministic; the same maths as scripts/profile/looks.mjs applyLook. */
export function composeDefault(spec: DefaultSpec, base: DefaultBase, sprites: Record<string, Sprite>): Uint8ClampedArray {
  const tints = tintsOf(spec.animal, spec.colour);
  const rec = recolourAnimalPixels(base.rgba, base.w, base.h, base.labels, statsOf(spec.animal), recolourTintsFor(spec.animal, spec.look, tints));
  const byName: Record<string, Tint> = {};
  REGION_NAMES.forEach((n, i) => { const t = tints[i]; if (i > 0 && t) byName[n] = t; });
  return applyLook(spec.animal, spec.look, rec, base.w, base.h, sprites, byName, base.labels);
}
export const labelsOfRegionRgba = regionIdsFromRgba;

/** asset urls (apps/web/public/profile-default) */
export const dpBaseUrl = (a: ProfileAnimalId) => `/profile-default/${a}.webp`;
export const dpRegionUrl = (a: ProfileAnimalId) => `/profile-default/${a}.region.png`;
export const dpSpriteUrl = (n: string) => `/profile-default/looks/${n}.png`;
/** the small ready-made card picture (256 x 384, the animal in its own colour, look ふつう) */
export const dpThumbUrl = (a: ProfileAnimalId) => `/profile-default/${a}.thumb.webp`;
