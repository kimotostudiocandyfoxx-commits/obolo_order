import { MEMBER_COLOR_IDS, isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS, isProfileAnimalId, type ProfileAnimalId } from '../defaultProfile';
import { LOOK_IDS, isLookId, type LookId } from '../looksOverlay';
import { gamutAB, oklabToRgb } from '../recolourAnimal';

/**
 * THE HUMAN MAKER (design/spec/moon-core/PROFILE-HUMAN-PARTS.md, PROFILE-FLOW.md "Human maker"): a human avatar is a SPEC of a few ids + palette indexes drawn on one fixed base by lib/profile/human/compose.ts.
 * This file is the pure data part: the ids (the same lists as packages/core-types `HUMAN_*`; a pin test in apps/core/test keeps them equal), the stored `HumanSpec` (v1), validation, the `hp:` token that travels
 * through the existing `figureUrl` slots (like `dp:` in Phase D), the default ear animal of a member colour, presets and the random pick.
 * Ids never change or disappear (append-only); an unknown id draws a safe default (see `humanSpecOf` / `parseHumanToken`: they refuse, the caller draws the stand-in).
 */
export const HUMAN_SPEC_V = 1;
/** since round 5 EVERY human has the one unified mochi head (matched to the 3D human; no contour step in the maker). The retired round-3 ids stay readable (old saved specs, an older web's spec) and are drawn as mochi. */
export const HUMAN_CONTOURS = ['mochi'] as const; export type HumanContour = (typeof HUMAN_CONTOURS)[number];
export const HUMAN_LEGACY_CONTOURS = ['round', 'wide', 'slim'] as const;
export const HUMAN_CONTOUR_DEFAULT: HumanContour = 'mochi';
export const HUMAN_HAIR_IDS = ['hair-bob', 'hair-boxbraids', 'hair-braids', 'hair-bun', 'hair-buzz', 'hair-cornrows', 'hair-curls', 'hair-elder', 'hair-fade', 'hair-locs', 'hair-long', 'hair-pixie', 'hair-ponytail', 'hair-puffs', 'hair-short', 'hair-spacebuns', 'hair-twintails', 'hair-twists', 'hair-undercut', 'hair-wavy'] as const;
export const HUMAN_BEARD_IDS = ['beard-chinstrap', 'beard-full', 'beard-goatee', 'beard-handlebar', 'beard-long', 'beard-moustache', 'beard-mutton', 'beard-stubble'] as const;
export const HUMAN_COVER_IDS = ['cover-bandana', 'cover-beanie', 'cover-beret', 'cover-cap', 'cover-headband', 'cover-skullcap', 'hijab', 'turban'] as const;
export const HUMAN_MARK_IDS = ['mark-agelines', 'mark-birthmark', 'mark-freckles', 'mark-moles', 'mark-vitiligo'] as const;
/** the animal ears every human wears (the 8 of the animal avatars) */
export const HUMAN_EARS = PROFILE_ANIMAL_IDS;
export type HumanHairId = (typeof HUMAN_HAIR_IDS)[number]; export type HumanBeardId = (typeof HUMAN_BEARD_IDS)[number]; export type HumanCoverId = (typeof HUMAN_COVER_IDS)[number]; export type HumanMarkId = (typeof HUMAN_MARK_IDS)[number];
export const HUMAN_SKINS = 12, HUMAN_HAIR_COLOURS = 14, HUMAN_CLOTH_COLOURS = 12, HUMAN_MARKS_MAX = 3;

/** parts that keep the hair visible under them (catalog hidesHair:false); every other cover hides the hair sprite (the stored hair choice stays, removing the cover restores it) */
export const COVER_KEEPS_HAIR: readonly string[] = ['cover-skullcap', 'cover-headband'];
export const coverHidesHair = (id: string | null | undefined): boolean => !!id && !COVER_KEEPS_HAIR.includes(id);

export type HumanSpec = {
  v: 1;
  /** 0..11, light to dark (12 plain swatches, no names) */
  skin: number;
  /** always 'mochi' here (the one head); the core also accepts the retired 'round' | 'wide' | 'slim' and an absent contour, both read as mochi */
  contour: HumanContour;
  /** null = bald; c = 0..13 (hair palette) */
  hair: { id: HumanHairId; c: number } | null;
  /** facial hair; c = 0..13 or 'same' (the hair colour) */
  facial: { id: HumanBeardId; c: number | 'same' } | null;
  /** head covering; c = 0..11 (cloth palette) or 'robe' (the member colour) */
  cover: { id: HumanCoverId; c: number | 'robe' } | null;
  /** skin marks (0..3 distinct, in catalog order) */
  marks: HumanMarkId[];
  /** the animal ears (always one of the 8) */
  ears: ProfileAnimalId;
};
/** everything that is drawn: the stored spec + the member colour (robe) + the look */
export type HumanRender = HumanSpec & { robe: MemberColorId; look: LookId; /** glasses pattern A..E of the mochi bake (tooling / parity only; the maker never sets it, it is not part of the stored spec; absent = the default pair) */ glasses?: string };

export const DEFAULT_HUMAN_LOOK: LookId = 'normal';
/** the animal ears that go with a member colour (the inverse of the animals' own-colour default: wakaba dog, fuji cat, sakura rabbit, coral sheep, ruri wolf, mint deer, tamago hamster, sky koala) */
export const EARS_OF_COLOUR: Record<MemberColorId, ProfileAnimalId> = { sakura: 'rabbit', coral: 'sheep', tamago: 'hamster', wakaba: 'dog', mint: 'deer', sky: 'koala', fuji: 'cat', ruri: 'wolf' };
export const earsOfColour = (c: MemberColorId | null | undefined): ProfileAnimalId => (c ? EARS_OF_COLOUR[c] : 'dog');

export const defaultHumanSpec = (colour?: MemberColorId | null): HumanSpec => ({ v: 1, skin: 3, contour: 'mochi', hair: { id: 'hair-short', c: 1 }, facial: null, cover: null, marks: [], ears: earsOfColour(colour) });

/** palettes (OKLCH skin tones L, C, h; hair and cloth are hex). The same numbers as scripts/profile/hparts-compose.mjs (a test pins them). */
export const SKIN_TONES: readonly { L: number; C: number; h: number }[] = [[0.93, 0.035, 65], [0.89, 0.045, 62], [0.85, 0.055, 60], [0.80, 0.065, 58], [0.74, 0.075, 57], [0.68, 0.08, 55], [0.62, 0.08, 52], [0.55, 0.075, 50], [0.48, 0.07, 48], [0.42, 0.06, 46], [0.38, 0.05, 44], [0.33, 0.04, 42]].map(([L, C, h]) => ({ L, C, h }));
export const HAIR_HEX: readonly string[] = ['#1d1a19', '#3a2a21', '#5a3d2b', '#7b4b2f', '#a8452a', '#c46a35', '#d6b56f', '#eadfb0', '#9a9a9a', '#f1f1ee', '#e87fb0', '#3fb5a6', '#4a77d8', '#8a5ad6'];
export const CLOTH_HEX: readonly string[] = ['#f2efe6', '#bdb8ae', '#7d7870', '#3b3a3f', '#1f2a44', '#3d6e9e', '#2f7a63', '#6b8f4e', '#b7452e', '#c9822f', '#7a3f6e', '#d98aa3'];
/** the swatch colour of a skin tone for the picker (sRGB hex of the tone) */
export const skinHex = (i: number): string => { const s = SKIN_TONES[i]; const ab = gamutAB(s.L, s.C, s.h); const [r, g, b] = oklabToRgb(s.L, ab[0], ab[1]); return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''); };

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const inList = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const MARK_ORDER = (a: string, b: string) => HUMAN_MARK_IDS.indexOf(a as HumanMarkId) - HUMAN_MARK_IDS.indexOf(b as HumanMarkId);

/**
 * Strict validation of a stored / received spec (unknown keys, ids outside the lists, colours out of range, more than 3 marks, repeated marks: all refused). Returns the CANONICAL spec (marks in catalog order) or null.
 * The same rules as the core (packages/core-types `HumanSpec`). The contour is optional and every accepted contour id (mochi, and the retired round / wide / slim) becomes 'mochi': one head, one canonical spec.
 */
export function checkHumanSpec(x: unknown): HumanSpec | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  const keys = Object.keys(o); const allowed = ['v', 'skin', 'contour', 'hair', 'facial', 'cover', 'marks', 'ears'];
  if (keys.some((k) => !allowed.includes(k)) || o.v !== 1 || !isInt(o.skin, 0, HUMAN_SKINS - 1) || !(o.contour === undefined || inList(HUMAN_CONTOURS, o.contour) || inList(HUMAN_LEGACY_CONTOURS, o.contour)) || !isProfileAnimalId(o.ears)) return null;
  const pair = (v: unknown, ids: readonly string[], cOk: (c: unknown) => boolean): { id: string; c: number | string } | null | undefined => {
    if (v === null) return null;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
    const p = v as Record<string, unknown>; if (Object.keys(p).some((k) => k !== 'id' && k !== 'c')) return undefined;
    return inList(ids, p.id) && cOk(p.c) ? { id: p.id as string, c: p.c as number | string } : undefined;
  };
  const hair = pair(o.hair, HUMAN_HAIR_IDS, (c) => isInt(c, 0, HUMAN_HAIR_COLOURS - 1));
  const facial = pair(o.facial, HUMAN_BEARD_IDS, (c) => c === 'same' || isInt(c, 0, HUMAN_HAIR_COLOURS - 1));
  const cover = pair(o.cover, HUMAN_COVER_IDS, (c) => c === 'robe' || isInt(c, 0, HUMAN_CLOTH_COLOURS - 1));
  if (hair === undefined || facial === undefined || cover === undefined) return null;
  if (!Array.isArray(o.marks) || o.marks.length > HUMAN_MARKS_MAX || o.marks.some((m) => !inList(HUMAN_MARK_IDS, m)) || new Set(o.marks).size !== o.marks.length) return null;
  return { v: 1, skin: o.skin as number, contour: HUMAN_CONTOUR_DEFAULT, hair: hair as HumanSpec['hair'], facial: facial as HumanSpec['facial'], cover: cover as HumanSpec['cover'], marks: [...(o.marks as HumanMarkId[])].sort(MARK_ORDER), ears: o.ears as ProfileAnimalId };
}

export const sameHumanSpec = (a: HumanSpec | null | undefined, b: HumanSpec | null | undefined): boolean => !!a && !!b && JSON.stringify(checkHumanSpec(a)) === JSON.stringify(checkHumanSpec(b));

// ---- the `hp:` token --------------------------------------------------------------------------------------------------------------
export const HP_PREFIX = 'hp:';
const pairStr = (p: { id: string; c: number | string } | null) => (p ? `${p.id}+${p.c}` : '_');
/** `hp:1.<skin>.<contour>.<hair+c>.<facial+c>.<cover+c>.<marks joined by +>.<ears>.<robe colour>.<look>`; `_` = none. Deterministic, ids contain no `.`. */
export const hpToken = (r: HumanRender): string => `${HP_PREFIX}${[r.v, r.skin, r.contour, pairStr(r.hair), pairStr(r.facial), pairStr(r.cover), r.marks.length ? r.marks.join('+') : '_', r.ears, r.robe, r.look].join('.')}`;
export const isHpToken = (u: string | null | undefined): u is string => !!u && u.startsWith(HP_PREFIX);
export function parseHpToken(u: string | null | undefined): HumanRender | null {
  if (!isHpToken(u)) return null;
  const f = u.slice(HP_PREFIX.length).split('.'); if (f.length !== 10 || f[0] !== '1') return null;
  const un = (s: string): { id: string; c: number | string } | null => { if (s === '_') return null; const i = s.lastIndexOf('+'); const c = s.slice(i + 1); return { id: s.slice(0, i), c: /^\d+$/.test(c) ? Number(c) : c }; };
  const spec = checkHumanSpec({ v: 1, skin: Number(f[1]), contour: f[2], hair: un(f[3]), facial: un(f[4]), cover: un(f[5]), marks: f[6] === '_' ? [] : f[6].split('+'), ears: f[7] });
  if (!spec || !isMemberColorId(f[8]) || !isLookId(f[9])) return null;
  const t = { ...spec, robe: f[8] as MemberColorId, look: f[9] as LookId };
  return hpToken(t) === u ? t : null; // only the canonical string counts (one picture, one key)
}
export const renderOf = (spec: HumanSpec, robe: MemberColorId, look: LookId = DEFAULT_HUMAN_LOOK): HumanRender => ({ ...spec, robe, look });

// ---- a profile DTO -> the render ---------------------------------------------------------------------------------------------------
type SpecInput = { memberColor?: string | null; avatar?: { kind: string; id: string | null } | null; avatarLook?: string | null; humanSpec?: unknown };
/**
 * The human render of a profile DTO (own, friend, ring, chat member): null when the member is not a human avatar OR the spec is missing / not valid (an older core, a spec of a newer version): then the caller keeps its own stand-in.
 * Colour = the member colour (a legacy row without one: the caller's userId colour), look = `avatarLook` (ふつう when absent).
 */
export function humanRenderOf(p: SpecInput | null | undefined, fallbackColour: MemberColorId): HumanRender | null {
  if (!p || p.avatar?.kind !== 'human') return null;
  const spec = checkHumanSpec(p.humanSpec); if (!spec) return null;
  return renderOf(spec, isMemberColorId(p.memberColor) ? p.memberColor : fallbackColour, isLookId(p.avatarLook) ? p.avatarLook : DEFAULT_HUMAN_LOOK);
}

// ---- random + presets --------------------------------------------------------------------------------------------------------------
export type Rng = () => number;
export const mulberry32 = (seed: number): Rng => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T,>(r: Rng, l: readonly T[]): T => l[Math.floor(r() * l.length) % l.length];
/** 「おまかせ」: a pleasant random human (the ears and the robe stay the member's own; most people get one beard-or-cover at most) */
export function randomHumanSpec(r: Rng, colour?: MemberColorId | null): HumanSpec {
  const skin = Math.floor(r() * HUMAN_SKINS);
  const hair = r() < 0.06 ? null : { id: pick(r, HUMAN_HAIR_IDS), c: Math.floor(r() * 10) }; // the 4 fun colours (pink, teal, blue, violet) are rare
  const roll = r();
  const facial = roll < 0.22 ? { id: pick(r, HUMAN_BEARD_IDS), c: 'same' as const } : null;
  const cover = roll >= 0.22 && roll < 0.34 ? { id: pick(r, HUMAN_COVER_IDS), c: r() < 0.5 ? ('robe' as const) : Math.floor(r() * HUMAN_CLOTH_COLOURS) } : null;
  const marks: HumanMarkId[] = []; if (r() < 0.25) marks.push(pick(r, HUMAN_MARK_IDS));
  return checkHumanSpec({ v: 1, skin, contour: HUMAN_CONTOUR_DEFAULT, hair, facial, cover, marks, ears: earsOfColour(colour) })!;
}
export const HUMAN_COLOUR_COUNT = MEMBER_COLOR_IDS.length;
export { LOOK_IDS };

/** hand-made people for 「おまかせ」 (the first taps; skin, hair, beard, covering, marks; the member's own ears are put on top). Varied on purpose: every skin range, hair kind, a beard, a hijab, a turban. */
const P = (skin: number, hair: HumanSpec['hair'], facial: HumanSpec['facial'], cover: HumanSpec['cover'], marks: HumanMarkId[] = []): HumanSpec => ({ v: 1, skin, contour: HUMAN_CONTOUR_DEFAULT, hair, facial, cover, marks, ears: 'dog' });
export const HUMAN_PRESETS: readonly HumanSpec[] = [
  P(2, { id: 'hair-bob', c: 1 }, null, null),
  P(8, { id: 'hair-curls', c: 0 }, { id: 'beard-full', c: 'same' }, null),
  P(5, { id: 'hair-ponytail', c: 3 }, null, null, ['mark-freckles']),
  P(0, { id: 'hair-wavy', c: 6 }, null, null),
  P(10, { id: 'hair-twists', c: 0 }, null, null),
  P(4, { id: 'hair-long', c: 2 }, null, { id: 'hijab', c: 'robe' }),
  P(3, { id: 'hair-short', c: 1 }, { id: 'beard-goatee', c: 'same' }, { id: 'cover-cap', c: 5 }),
  P(7, { id: 'hair-elder', c: 9 }, { id: 'beard-moustache', c: 'same' }, null, ['mark-agelines']),
];
