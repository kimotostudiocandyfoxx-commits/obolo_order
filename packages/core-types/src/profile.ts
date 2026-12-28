import { z } from 'zod';
import { MEMBER_COLOR_IDS, MemberColorId } from './user';
import { Head3dDto } from './head';

/**
 * Profile (name, birth year-month, member colour, robe style, avatar) and the age-tier rules.
 * Contract text: design/spec/moon-core/PROFILE-CONTRACT.md. These are plain functions and zod schemas, so the server and the profile screen
 * (mock adapter) run the SAME validation and the SAME tier table.
 */

// --- display name --------------------------------------------------------------------------------------------------------------
export const DISPLAY_NAME_MIN = 1;
export const DISPLAY_NAME_MAX = 12; // counted in visible characters (graphemes), not bytes

/** the reason codes of a refused name (they are the `details.reason` of the BAD_REQUEST answer; the screen maps them to its own words) */
export type NameProblem = 'name_empty' | 'name_too_long' | 'name_bad_chars' | 'name_reserved' | 'name_looks_like_contact';

const RESERVED_NAMES = new Set(
  ['obolo', 'オボロ', 'bati', 'バティ', 'bluena', 'ブルーナ', 'admin', 'administrator', 'moderator', 'support', 'system', 'staff', 'official', 'moon', '運営', '公式', '管理者', '事務局', 'サポート'].map((s) => foldName(s)),
);

/** NFKC, no control / invisible / private-use characters, whitespace runs collapsed to one space, trimmed */
export function normalizeDisplayName(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, (c) => (/\s/.test(c) ? ' ' : ''))
    .replace(/\s+/g, ' ')
    .trim();
}
function foldName(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}
export function graphemeCount(s: string): number {
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: 'grapheme' }) => { segment(x: string): Iterable<unknown> } }).Segmenter;
  if (Seg) return Array.from(new Seg('ja', { granularity: 'grapheme' }).segment(s)).length;
  return Array.from(s).length;
}

/** `ok:true` carries the normalized name that is stored; names are NOT unique (recommendation in the contract doc) */
export function checkDisplayName(raw: string): { ok: true; name: string } | { ok: false; problem: NameProblem } {
  const name = normalizeDisplayName(raw);
  if (name.length === 0) return { ok: false, problem: 'name_empty' };
  if (/[<>"\\]/.test(name)) return { ok: false, problem: 'name_bad_chars' };
  if (/@|:\/\/|https?:|www\./i.test(name) || /\d{3}[- ]?\d{3,4}[- ]?\d{3,4}/.test(name)) return { ok: false, problem: 'name_looks_like_contact' };
  if (graphemeCount(name) > DISPLAY_NAME_MAX) return { ok: false, problem: 'name_too_long' };
  if (RESERVED_NAMES.has(foldName(name))) return { ok: false, problem: 'name_reserved' };
  return { ok: true, name };
}

// --- member colour, robe style, avatar ------------------------------------------------------------------------------------------
export const ROBE_STYLES = ['whitish', 'full'] as const;
export const RobeStyle = z.enum(ROBE_STYLES);
export type RobeStyle = z.infer<typeof RobeStyle>;

/** `human` (the human maker, migration 0022) = a person built from parts, stored as `humanSpec`, always with one of the 8 animal ears; `fullmask` (added) = a mask that hides the whole face; the only kind a junior-high member may pick (candidate list, art decides the final menu) */
export const AVATAR_KINDS = ['face', 'mask', 'animal', 'fullmask', 'human'] as const;
export type AvatarKind = (typeof AVATAR_KINDS)[number];

/*
 * HOW TO ADD A CHOICE (mask, full mask, animal / ears, glasses shape): add its id to the list below, nothing else. The options endpoint
 * (`GET /v1/profile/options`) serves these lists, the screens render whatever it returns, the PUT validates against the same lists, and the
 * database stores free text (no migration). Ids: lower-case letters, digits and hyphens, 2-24 characters. NEVER remove or rename an id that
 * members may already have chosen (add the new one, keep the old). A new KIND of thing (an accessory) is a new list + new fields: ask first.
 */
/**
 * The ready-made no-face menu. CANDIDATE lists (owner fixes the final menu): masks = the member-43 mask layers, animals = the Bati2 species
 * bases. An id outside the list is refused. Adding an id is a one-line change here (backward compatible); removing one is not.
 */
export const MASK_IDS = ['fasnacht', 'greek', 'hahoe', 'kente', 'kitsune', 'lucha', 'oni', 'opera', 'topeng', 'venice', 'visor'] as const;
export const ANIMAL_IDS = [
  'cat', 'dog', 'rabbit', 'fox', 'wolf', 'panda', 'deer', 'red-panda', 'bear', 'polar-bear', 'penguin', 'owl', 'hamster', 'otter', 'dolphin', 'shark', 'whale',
  'octopus', 'axolotl', 'dragon', 'unicorn', 'phoenix', 'lion', 'tiger', 'capybara', 'hedgehog', 'koala', 'squirrel', 'frog', 'turtle', 'snake',
  'elephant', 'gorilla', 'beetle', 'sheep',
] as const;
/** glasses the member picks for a face avatar (the "secret society" look); ids are fixed, the art comes later */
// the last six are the web's drawn full-face masks (apps/web/lib/profile/masks.ts FULL_MASKS); a pin test in apps/core/test/webProfile.contract.test.ts keeps every web id in this list
export const FULLMASK_IDS = ['fasnacht', 'greek', 'hahoe', 'kente', 'kitsune', 'lucha', 'oni', 'topeng', 'smile', 'cat', 'moon', 'star', 'rabbit', 'plain'] as const;
export const GLASSES_IDS = ['round', 'square', 'cat', 'hexagon', 'heart', 'star', 'oval', 'visor'] as const;
export const GlassesId = z.enum(GLASSES_IDS);
export type GlassesId = z.infer<typeof GlassesId>;
/** how the glasses are worn: on the eyes (face hidden) or pushed up on the forehead (18+ only) */
export const GLASSES_WEARS = ['eyes', 'forehead'] as const;
export const GlassesWear = z.enum(GLASSES_WEARS);
export type GlassesWear = z.infer<typeof GlassesWear>;
/** the animal whose ears a face avatar wears: the same ids as the animal avatars */
export const EarsId = z.enum(ANIMAL_IDS);
export type EarsId = z.infer<typeof EarsId>;
/**
 * The three looks of a default animal profile (Phase D, design/spec/moon-core/PROFILE-FLOW.md): ふんわり soft / ふつう normal / きりっと bold. Only an `animal` avatar has one (the colour is the member
 * colour, the animal is the avatar id). Absent / null everywhere means ふつう. Adding a look = one id here + the web's looks.json; never remove or rename one.
 */
export const AVATAR_LOOK_IDS = ['soft', 'normal', 'bold'] as const;
export const AvatarLookId = z.enum(AVATAR_LOOK_IDS);
export type AvatarLookId = z.infer<typeof AvatarLookId>;
/**
 * THE HUMAN MAKER (design/spec/moon-core/PROFILE-HUMAN-PARTS.md, PROFILE-FLOW.md "Human maker"): avatar kind `human` = `{ kind: 'human', id: null }` + a strict, versioned `humanSpec` (below); the robe colour is
 * `memberColor`, the look is `avatarLook`, the ears are `humanSpec.ears` (and `earsId` in the answer, so an older client can at least draw the animal ears). The ids below are the parts of the web's catalog
 * (apps/web/public/profile-human/catalog.json); a pin test keeps the two equal. Append-only: NEVER remove or rename an id (an unknown id is drawn as nothing by the web).
 */
export const HUMAN_SPEC_VERSION = 1;
/** the head contour: since round 5 EVERY human has the one unified mochi head (the maker has no contour step); `round` / `wide` / `slim` are the retired round-3 ids, still accepted so an old saved spec stays valid (drawn as mochi) */
export const HUMAN_CONTOUR_IDS = ['round', 'wide', 'slim', 'mochi'] as const;
export const HUMAN_CONTOUR_DEFAULT = 'mochi' as const;
export const HUMAN_HAIR_IDS = ['hair-bob', 'hair-boxbraids', 'hair-braids', 'hair-bun', 'hair-buzz', 'hair-cornrows', 'hair-curls', 'hair-elder', 'hair-fade', 'hair-locs', 'hair-long', 'hair-pixie', 'hair-ponytail', 'hair-puffs', 'hair-short', 'hair-spacebuns', 'hair-twintails', 'hair-twists', 'hair-undercut', 'hair-wavy'] as const;
export const HUMAN_BEARD_IDS = ['beard-chinstrap', 'beard-full', 'beard-goatee', 'beard-handlebar', 'beard-long', 'beard-moustache', 'beard-mutton', 'beard-stubble'] as const;
export const HUMAN_COVER_IDS = ['cover-bandana', 'cover-beanie', 'cover-beret', 'cover-cap', 'cover-headband', 'cover-skullcap', 'hijab', 'turban'] as const;
export const HUMAN_MARK_IDS = ['mark-agelines', 'mark-birthmark', 'mark-freckles', 'mark-moles', 'mark-vitiligo'] as const;
/** the animal ears of a human: the 8 of the animal avatars */
export const HUMAN_EARS_IDS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'] as const;
export const HUMAN_LIMITS = { skins: 12, hairColours: 14, clothColours: 12, marksMax: 3 } as const;
/** covers that leave the hair visible (every other cover hides the hair sprite; the stored hair choice stays) */
export const HUMAN_COVERS_KEEP_HAIR = ['cover-skullcap', 'cover-headband'] as const;
const hairColour = z.number().int().min(0).max(HUMAN_LIMITS.hairColours - 1);
export const HumanSpec = z
  .object({
    v: z.literal(HUMAN_SPEC_VERSION),
    /** 0..11, light to dark */
    skin: z.number().int().min(0).max(HUMAN_LIMITS.skins - 1),
    /** optional, default 'mochi' (the one head; the maker never asks) */
    contour: z.enum(HUMAN_CONTOUR_IDS).optional(),
    /** null = bald */
    hair: z.object({ id: z.enum(HUMAN_HAIR_IDS), c: hairColour }).strict().nullable(),
    /** facial hair; c = a hair colour or 'same' (as the hair) */
    facial: z.object({ id: z.enum(HUMAN_BEARD_IDS), c: z.union([hairColour, z.literal('same')]) }).strict().nullable(),
    /** head covering; c = a cloth colour or 'robe' (the member colour) */
    cover: z.object({ id: z.enum(HUMAN_COVER_IDS), c: z.union([z.number().int().min(0).max(HUMAN_LIMITS.clothColours - 1), z.literal('robe')]) }).strict().nullable(),
    /** skin marks: distinct, at most 3 */
    marks: z.array(z.enum(HUMAN_MARK_IDS)).max(HUMAN_LIMITS.marksMax).refine((m) => new Set(m).size === m.length, 'marks must be distinct'),
    ears: z.enum(HUMAN_EARS_IDS),
  })
  .strict();
export type HumanSpec = z.infer<typeof HumanSpec>;
/** the stored form: marks in catalog order (one spec, one string), the contour filled in (absent = 'mochi') */
export const canonicalHumanSpec = (s: HumanSpec): HumanSpec => ({ ...s, contour: s.contour ?? HUMAN_CONTOUR_DEFAULT, marks: [...s.marks].sort((a, b) => HUMAN_MARK_IDS.indexOf(a) - HUMAN_MARK_IDS.indexOf(b)) });
/** what GET /v1/profile/options serves so a screen renders whatever the server knows */
export const HumanPartsDto = z.object({
  v: z.literal(HUMAN_SPEC_VERSION), contours: z.array(z.string()), hair: z.array(z.string()), beard: z.array(z.string()), cover: z.array(z.string()), marks: z.array(z.string()), ears: z.array(z.string()),
  skins: z.number(), hairColours: z.number(), clothColours: z.number(), marksMax: z.number(),
});
export type HumanPartsDto = z.infer<typeof HumanPartsDto>;
export const humanParts = (): HumanPartsDto => ({ v: HUMAN_SPEC_VERSION, contours: [...HUMAN_CONTOUR_IDS], hair: [...HUMAN_HAIR_IDS], beard: [...HUMAN_BEARD_IDS], cover: [...HUMAN_COVER_IDS], marks: [...HUMAN_MARK_IDS], ears: [...HUMAN_EARS_IDS], skins: HUMAN_LIMITS.skins, hairColours: HUMAN_LIMITS.hairColours, clothColours: HUMAN_LIMITS.clothColours, marksMax: HUMAN_LIMITS.marksMax });
export const AVATAR_CATALOG = { mask: MASK_IDS, animal: ANIMAL_IDS, fullmask: FULLMASK_IDS } as const;

/** what the screen sends */
export const AvatarInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('mask'), id: z.enum(MASK_IDS) }).strict(),
  z.object({ kind: z.literal('animal'), id: z.enum(ANIMAL_IDS) }).strict(),
  z.object({ kind: z.literal('fullmask'), id: z.enum(FULLMASK_IDS) }).strict(),
  z.object({ kind: z.literal('face') }).strict(),
  z.object({ kind: z.literal('human') }).strict(),
]);
export type AvatarInput = z.infer<typeof AvatarInput>;
/** what the server returns (face has `id: null`) */
export const AvatarDto = z.union([
  z.object({ kind: z.literal('mask'), id: z.string() }),
  z.object({ kind: z.literal('animal'), id: z.string() }),
  z.object({ kind: z.literal('fullmask'), id: z.string() }),
  z.object({ kind: z.literal('face'), id: z.null() }),
  z.object({ kind: z.literal('human'), id: z.null() }),
]);
export type AvatarDto = z.infer<typeof AvatarDto>;

// --- age tier ------------------------------------------------------------------------------------------------------------------
export const AGE_TIERS = ['elementary', 'junior_high', 'high_school', 'adult'] as const;
export type AgeTier = (typeof AGE_TIERS)[number];
export const MIN_AGE = 8;
export const MAX_AGE = 110;

/**
 * Age in whole years from a birth YEAR-MONTH, on the SAFE side: the day is unknown, so the person is assumed to be born on the LAST day of
 * that month (never older than they may be). month = null (legacy rows with a year only) counts as December.
 */
export function ageFromYearMonth(year: number, month: number | null, now: Date): number {
  const m = month ?? 12;
  return now.getUTCFullYear() - year - (now.getUTCMonth() + 1 <= m ? 1 : 0);
}
/** elementary 8-12, junior_high 13-15, high_school 16-17, adult 18+ (ages on the safe side, see ageFromYearMonth) */
export function ageTierOf(year: number | null | undefined, month: number | null | undefined, now: Date): AgeTier | null {
  if (year == null) return null;
  const age = ageFromYearMonth(year, month ?? null, now);
  if (age < 13) return 'elementary';
  if (age < 16) return 'junior_high';
  if (age < 18) return 'high_school';
  return 'adult';
}

export const BirthInput = z
  .object({ year: z.number().int().min(1900).max(2100), month: z.number().int().min(1).max(12) })
  .strict();
export type BirthInput = z.infer<typeof BirthInput>;
/** null = fine; else the reason code */
export function birthProblem(b: BirthInput, now: Date): 'birth_future' | 'birth_too_young' | 'birth_too_old' | null {
  const nowYm = now.getUTCFullYear() * 12 + now.getUTCMonth();
  if (b.year * 12 + (b.month - 1) > nowYm) return 'birth_future';
  const age = ageFromYearMonth(b.year, b.month, now);
  if (age < MIN_AGE) return 'birth_too_young';
  if (age > MAX_AGE) return 'birth_too_old';
  return null;
}

export type PurchaseRule = 'blocked' | 'needs_guardian_consent' | 'allowed';
export interface TierRule {
  /** may leave the Moon for the planets (elementary = Moon only) */
  planets: boolean;
  /** which avatar kinds the tier may pick IN PRINCIPLE (face is further limited by the server flags and, under 18, by the guardian-permission check mark) */
  avatarKinds: readonly AvatarKind[];
  /** a face needs the guardian-permission check mark (self-declared, legal item L4) */
  faceNeedsGuardianPermission: boolean;
  /** SUPERSEDED (junior high no longer has a face): always false, kept so older clients still parse the field */
  faceMoonOnly: boolean;
  /** glasses may be worn on the forehead (face visible); under 18 they are always on the eyes */
  foreheadGlassesAllowed: boolean;
  /** buying and selling: under 18 only with a recorded guardian consent, 18+ on their own */
  purchases: 'needs_guardian_consent' | 'allowed';
}
export const TIER_RULES: Record<AgeTier, TierRule> = {
  elementary: { planets: false, avatarKinds: ['animal', 'fullmask', 'human'], faceNeedsGuardianPermission: false, faceMoonOnly: false, foreheadGlassesAllowed: false, purchases: 'needs_guardian_consent' },
  junior_high: { planets: true, avatarKinds: ['face', 'fullmask', 'human'], faceNeedsGuardianPermission: true, faceMoonOnly: false, foreheadGlassesAllowed: false, purchases: 'needs_guardian_consent' },
  high_school: { planets: true, avatarKinds: ['face', 'mask', 'animal', 'fullmask', 'human'], faceNeedsGuardianPermission: true, faceMoonOnly: false, foreheadGlassesAllowed: false, purchases: 'needs_guardian_consent' },
  adult: { planets: true, avatarKinds: ['face', 'mask', 'animal', 'fullmask', 'human'], faceNeedsGuardianPermission: false, faceMoonOnly: false, foreheadGlassesAllowed: true, purchases: 'allowed' },
};

export interface ProfileFlags {
  /** FACE_PHOTO_ENABLED and LEGAL_GATE_L1_L12_PASSED must BOTH be true for any face feature */
  facePhoto: boolean;
  /** FACE_FIGURE_ENABLED: the figure generation job runs (a photo is only useful when this is true too); absent = false */
  faceFigure?: boolean;
}
export const PermissionsDto = z.object({
  planets: z.boolean(),
  /** what the PUT accepts NOW: `face` only when tier, server flags and (under 18) the recorded check mark all allow it */
  avatarKinds: z.array(z.enum(AVATAR_KINDS)),
  /** the face path exists for this member (tier + server flags); under 18 it still needs `faceNeedsGuardianPermission` satisfied */
  facePhoto: z.boolean(),
  /** show the guardian-permission check mark before the face choice (under 18) */
  faceNeedsGuardianPermission: z.boolean(),
  /** SUPERSEDED, always false */
  faceMoonOnly: z.boolean(),
  /** glasses on the forehead allowed (18+) */
  foreheadGlassesAllowed: z.boolean(),
  purchases: z.enum(['blocked', 'needs_guardian_consent', 'allowed']),
});
export type PermissionsDto = z.infer<typeof PermissionsDto>;

/**
 * what the member may do now. tier null (no birth known) = the strictest answer. `guardianConsent` is the recorded flag (server-set only,
 * for purchases); `guardianPermissionChecked` is the self-declared check mark that opens a face under 18.
 */
export function permissionsOf(tier: AgeTier | null, flags: ProfileFlags, guardianConsent: boolean, guardianPermissionChecked = false): PermissionsDto {
  if (!tier) return { planets: false, avatarKinds: ['mask', 'animal'], facePhoto: false, faceNeedsGuardianPermission: false, faceMoonOnly: false, foreheadGlassesAllowed: false, purchases: 'blocked' };
  const r = TIER_RULES[tier];
  const facePath = flags.facePhoto && r.avatarKinds.includes('face');
  const faceNow = facePath && (!r.faceNeedsGuardianPermission || guardianPermissionChecked);
  return {
    planets: r.planets,
    avatarKinds: r.avatarKinds.filter((k) => k !== 'face' || faceNow),
    facePhoto: facePath,
    faceNeedsGuardianPermission: r.faceNeedsGuardianPermission,
    faceMoonOnly: false,
    foreheadGlassesAllowed: r.foreheadGlassesAllowed,
    purchases: r.purchases === 'allowed' ? 'allowed' : guardianConsent ? 'allowed' : 'needs_guardian_consent',
  };
}

// --- DTOs ------------------------------------------------------------------------------------------------------------------------
/** PUT /v1/me/profile. `birth` is required until the server holds one, afterwards it may be left out (if sent it must equal the stored one). */
/**
 * The photo consent text (owner-supplied after the legal check, 2026-12): the version string is recorded with the two ticked boxes. Change the TEXT = change this
 * string: every member is asked again (the photo route refuses an older version).
 */
export const FACE_PHOTO_CONSENT_VERSION = 'face-2026-12-v2';
export const PhotoConsentInput = z.object({ version: z.string().min(1).max(40), adultConfirmed: z.boolean(), ownFaceConfirmed: z.boolean() }).strict();
export type PhotoConsentInput = z.infer<typeof PhotoConsentInput>;

export const ProfilePutBody = z
  .object({
    displayName: z.string(),
    birth: BirthInput.optional(),
    memberColor: MemberColorId,
    robeStyle: RobeStyle,
    avatar: AvatarInput,
    /**
     * only with avatar.kind 'face': the consent text version the member accepted (no photo is sent here). Under 18 the check mark
     * `guardianPermissionChecked: true` ("a parent / guardian allows my face") is REQUIRED; it is self-declared (legal item L4).
     */
    faceConsent: z.object({ version: z.string().min(1).max(32), guardianPermissionChecked: z.boolean().optional(), /** the photo consent card (both boxes); needed before POST /v1/me/profile/face-photo */ photoConsent: PhotoConsentInput.optional() }).strict().optional(),
    /** SUPERSEDED (junior high has no face any more): always refused with `not_allowed`; kept only so the field name stays reserved. */
    /**
     * one of GLASSES_IDS. REQUIRED for EVERY face avatar (adults too); not allowed with any other avatar kind (they have none).
     */
    glassesId: GlassesId.nullable().optional(),
    /** with a face: REQUIRED, 'eyes' | 'forehead'; 'forehead' only for 18+. Not allowed without a face. */
    glassesWear: GlassesWear.nullable().optional(),
    /** with a face: REQUIRED, the animal whose ears are worn (same ids as the animal avatars). Not allowed without a face. */
    earsId: EarsId.nullable().optional(),
    planetAvatar: z.discriminatedUnion('kind', [z.object({ kind: z.literal('mask'), id: z.enum(MASK_IDS) }).strict(), z.object({ kind: z.literal('animal'), id: z.enum(ANIMAL_IDS) }).strict()]).optional(),
    /** the look of an `animal` avatar (soft | normal | bold); allowed only with avatar.kind 'animal'; omitted / null = ふつう (Phase D, migration 0021) */
    avatarLook: AvatarLookId.nullable().optional(),
    /** with avatar.kind 'human' ONLY (required there): the parts of the person (migration 0022). The look above applies to a human too. */
    humanSpec: HumanSpec.optional(),
  })
  .strict();
export type ProfilePutBody = z.infer<typeof ProfilePutBody>;

export const FaceConsentDto = z.object({ version: z.string(), acceptedAt: z.string(), guardianConsent: z.boolean(), guardianPermissionChecked: z.boolean(),
  /** the photo consent of the latest record: which text version, both boxes, and whether it is the CURRENT version (else the card is shown again); absent for older cores */
  photoConsent: z.object({ version: z.string().nullable(), adultConfirmed: z.boolean(), ownFaceConfirmed: z.boolean(), current: z.boolean() }).optional() });
export type FaceConsentDto = z.infer<typeof FaceConsentDto>;

/** GET /v1/me/profile and the PUT answer. Birth year / month are NEVER returned, not even to the owner. */
export const ProfileDto = z.object({
  /** false until the first successful PUT: the screen shows the profile step */
  complete: z.boolean(),
  /** false while PROFILE_WRITE_ENABLED is off on the server (PUT answers FEATURE_DISABLED) */
  writable: z.boolean(),
  displayName: z.string(),
  memberColor: MemberColorId.nullable(),
  robeStyle: RobeStyle.nullable(),
  avatar: AvatarDto.nullable(),
  /** what is worn on the planets: the chosen mask / animal for a junior-high face, else the same as `avatar` */
  planetAvatar: AvatarDto.nullable(),
  /** the chosen glasses (face avatars only), else null */
  glassesId: GlassesId.nullable(),
  glassesWear: GlassesWear.nullable(),
  earsId: EarsId.nullable(),
  /** the look of an animal avatar; null / absent = ふつう (older cores do not send it) */
  avatarLook: AvatarLookId.nullable().optional(),
  /** the parts of a human avatar (absent for every other kind and on an older core) */
  humanSpec: HumanSpec.optional(),
  /** true when a birth year AND month are stored (the PUT may then leave `birth` out) */
  birthSet: z.boolean(),
  ageTier: z.enum(AGE_TIERS).nullable(),
  /** the recorded guardian consent (set by the server later through the guardian flow, never by this PUT) */
  guardianConsent: z.boolean(),
  faceConsent: FaceConsentDto.nullable(),
  /** the latest recorded guardian-permission check mark (self-declared). Render the check box from this + `permissions.faceNeedsGuardianPermission`. */
  guardianPermissionChecked: z.boolean(),
  permissions: PermissionsDto,
  /** the member's finished face figure (stage 2B); null / absent until generated */
  figureUrl: z.string().nullable().optional(),
  figureThumbUrl: z.string().nullable().optional(),
  figureVersion: z.number().int().nullable().optional(),
  /** the figure with the robe repainted in the member's colour + style (stage 3B round 4); absent until made */
  robeFigureUrl: z.string().optional(),
  /** the member's 3D head (stage 3B); null / absent until one exists */
  head3d: Head3dDto.nullable().optional(),
});
export type ProfileDto = z.infer<typeof ProfileDto>;

/** GET /v1/users/:id/profile: what a friend (or a visitor the owner's ダチのみ lets in) may see. Nothing else is ever added without a doc change. */
export const PublicProfileDto = z.object({
  id: z.guid(),
  displayName: z.string(),
  memberColor: MemberColorId.nullable(),
  robeStyle: RobeStyle.nullable(),
  avatar: AvatarDto.nullable(),
  /** what the member wears on the planets (differs from `avatar` only for a junior-high face) */
  planetAvatar: AvatarDto.nullable(),
  glassesId: GlassesId.nullable(),
  glassesWear: GlassesWear.nullable(),
  earsId: EarsId.nullable(),
  avatarLook: AvatarLookId.nullable().optional(),
  humanSpec: HumanSpec.optional(),
  figureUrl: z.string().nullable().optional(),
  figureThumbUrl: z.string().nullable().optional(),
  figureVersion: z.number().int().nullable().optional(),
  robeFigureUrl: z.string().optional(),
  head3d: Head3dDto.nullable().optional(),
});
export type PublicProfileDto = z.infer<typeof PublicProfileDto>;

/** GET /v1/profile/options: static menus + rules so the screen needs no hard-coded lists */
export const ProfileOptionsDto = z.object({
  memberColors: z.array(MemberColorId),
  robeStyles: z.array(RobeStyle),
  displayName: z.object({ min: z.number(), max: z.number() }),
  avatarCatalog: z.object({ mask: z.array(z.string()), animal: z.array(z.string()), fullmask: z.array(z.string()) }),
  glasses: z.array(GlassesId),
  glassesWear: z.array(GlassesWear),
  ears: z.array(EarsId),
  /** the looks an animal avatar may have (Phase D); absent on an older core: the web then keeps the look on the device only */
  avatarLooks: z.array(AvatarLookId).optional(),
  /** the human maker's parts (migration 0022 deployed); absent on an older core: the web then hides the human choice */
  humanParts: HumanPartsDto.optional(),
  ageTiers: z.array(z.object({ tier: z.enum(AGE_TIERS), minAge: z.number(), maxAge: z.number().nullable(), planets: z.boolean(), avatarKinds: z.array(z.enum(AVATAR_KINDS)), faceNeedsGuardianPermission: z.boolean(), faceMoonOnly: z.boolean(), foreheadGlassesAllowed: z.boolean(), purchases: z.enum(['needs_guardian_consent', 'allowed']) })),
  birth: z.object({ minAge: z.number(), maxAge: z.number() }),
  facePhoto: z.boolean(),
  /** added: the figure generation job is open too (facePhoto AND FACE_FIGURE_ENABLED). The screen offers the photo path only when this is true. */
  faceFigure: z.boolean().optional(),
});
export type ProfileOptionsDto = z.infer<typeof ProfileOptionsDto>;

export const TIER_AGE_RANGES: Record<AgeTier, [number, number | null]> = { elementary: [MIN_AGE, 12], junior_high: [13, 15], high_school: [16, 17], adult: [18, null] };
export function profileOptions(flags: ProfileFlags): ProfileOptionsDto {
  return {
    memberColors: [...MEMBER_COLOR_IDS],
    robeStyles: [...ROBE_STYLES],
    displayName: { min: DISPLAY_NAME_MIN, max: DISPLAY_NAME_MAX },
    avatarCatalog: { mask: [...MASK_IDS], animal: [...ANIMAL_IDS], fullmask: [...FULLMASK_IDS] },
    glasses: [...GLASSES_IDS],
    glassesWear: [...GLASSES_WEARS],
    ears: [...ANIMAL_IDS],
    avatarLooks: [...AVATAR_LOOK_IDS],
    humanParts: humanParts(),
    ageTiers: AGE_TIERS.map((tier) => ({ tier, minAge: TIER_AGE_RANGES[tier][0], maxAge: TIER_AGE_RANGES[tier][1], ...TIER_RULES[tier], avatarKinds: [...TIER_RULES[tier].avatarKinds] })),
    birth: { minAge: MIN_AGE, maxAge: MAX_AGE },
    facePhoto: flags.facePhoto,
    faceFigure: flags.facePhoto && flags.faceFigure === true,
  };
}
