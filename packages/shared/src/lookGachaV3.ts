import type { GachaArchetype, GachaPlanet } from './lookGacha';
import { PLANET_FLAVOURS, type LookLean } from './lookGachaV2';

/**
 * Client 2026-12-08 — the own-look planet gacha, generation 3 (LOOK_GEN=v3; v2 stays the default until approved).
 *
 * What the client asked for after the v2 samples:
 *  1. ANIMAL: every look carries the member's own animal, picked like the colour (a short list of safe animals that a
 *     painter draws reliably, plus おまかせ), stored beside colour and planet; across the 8 it shows in different ways
 *     (real ears, ears on a hood, an ear headband, a tail…), always clearly readable at phone size;
 *  2. LOOKS ONLY: no roles or jobs (no knight, pilot, scholar…) and no role names anywhere — eight attractive looks for
 *     15–20-year-olds in eight different vibes (the vibe names below are internal only, never shown);
 *  (2026-12-09) HOOD + SUNGLASSES: the eight became eight hoods x eight sunglasses in calm colours (LOOKS_V3 below);
 *  3. NOTHING IN THE HANDS: no wands, swords, books, lanterns, mics, helmets or hats; hands relaxed in simple poses;
 *  4. RICHER COLOUR: crisp anime cel shading, confident lineart, saturated colours, one-step-deeper shadows, rim light;
 *  5. (coordinator, from the client's look at the v2 samples, measured at 5.7–6.8 heads) a real 4.5-head figure: the
 *     prompt says it in numbers, forbids tall proportions, and the painter gets a grey 4.5-head silhouette as a
 *     proportion-only reference (LOOK_V3_BODIES; the 6–7-head body is kept beside it for the comparison).
 *
 * 8 looks × 9 planet flavours (the v2 flavours, planet shown in shapes and materials only) = 72 v3 archetypes
 * (`<planet>-v3-<look>`); the animal and the body are per pull, not per archetype.
 */

// --- the animals ----------------------------------------------------------------------------------------------------

export interface LookAnimal {
  id: string;
  /** the picker's label */
  ja: string;
  /** the painter's words for the ears (the shape that makes the animal readable) */
  ears: string;
  /** the painter's words for the tail */
  tail: string;
  /** a small motif for details (buttons, a print, an emblem) */
  motif: string;
}

/**
 * The safe animals: ears and a tail that read at a glance and that the painter draws the same every time — nothing with
 * antlers, wings or trunks. おまかせ (`omakase`) lets the painter choose per look from this list (lookV3AnimalOf).
 * Tested on the v3 samples (design/cast/look-v3/).
 */
export const LOOK_ANIMALS: readonly LookAnimal[] = [
  { id: 'cat', ja: 'ねこ', ears: 'pointed triangular cat ears', tail: 'a long slender cat tail', motif: 'little cat-face and paw-print' },
  { id: 'rabbit', ja: 'うさぎ', ears: 'long upright rabbit ears (one may flop softly)', tail: 'a round fluffy pom-pom bunny tail', motif: 'little bunny-face' },
  { id: 'fox', ja: 'きつね', ears: 'big pointed fox ears with fluffy white inner fur', tail: 'a big bushy fox tail with a white tip', motif: 'little fox-face' },
  { id: 'dog', ja: 'いぬ', ears: 'soft floppy puppy ears hanging down beside the face', tail: 'a short curly puppy tail', motif: 'little paw-print' },
  { id: 'bear', ja: 'くま', ears: 'BIG round fluffy bear ears clear above the hair', tail: 'a round fluffy bear tail', motif: 'little bear-face' },
  { id: 'wolf', ja: 'おおかみ', ears: 'tall sharp wolf ears', tail: 'a long thick shaggy wolf tail', motif: 'little crescent-and-wolf' },
  { id: 'panda', ja: 'パンダ', ears: 'BIG round black panda ears clear above the hair', tail: 'a round white panda tail', motif: 'little panda-face' },
  { id: 'squirrel', ja: 'りす', ears: 'small rounded squirrel ears with tufted tips', tail: 'a huge fluffy squirrel tail curling up behind the back', motif: 'little acorn' },
];
export const LOOK_ANIMAL_OMAKASE = 'omakase';
export const LOOK_ANIMAL_IDS = [LOOK_ANIMAL_OMAKASE, ...LOOK_ANIMALS.map((a) => a.id)] as [string, ...string[]];
/** where the pull's animal is kept on the account (onboardingJson), beside colour and planet */
export const LOOK_ANIMAL_KEY = 'f_d03_animal';

export const lookAnimal = (id: string): LookAnimal | undefined => LOOK_ANIMALS.find((a) => a.id === id);
/** the animal of one look: the chosen one, or for おまかせ one per look (the look's place rotates the list) */
export function lookV3AnimalOf(id: string | undefined, variant: number): LookAnimal {
  const a = id ? lookAnimal(id) : undefined;
  if (a) return a;
  return LOOK_ANIMALS[((variant % LOOK_ANIMALS.length) + LOOK_ANIMALS.length) % LOOK_ANIMALS.length];
}

// --- the bodies -----------------------------------------------------------------------------------------------------

/** the figure's proportion: `sd45` the stylish 4.5-head figure (the default), `tall` the 6–7-head one of v2's samples */
export type LookBody = 'sd45' | 'tall';
export const LOOK_BODIES: readonly LookBody[] = ['sd45', 'tall'];
export const LOOK_V3_BODY_DEFAULT: LookBody = 'sd45';
/** the grey 4.5-head silhouette given to the painter as a proportion-only reference (apps/api/assets, design/look-v3) */
export const LOOK_V3_PROPORTION_REF = 'look-proportion-45.png';

// --- the eight looks ------------------------------------------------------------------------------------------------

/**
 * how the animal shows in one look. Client 2026-12-09 (hood + sunglasses): the ears go ON THE HOOD — `hood` the ears
 * only, `hoodtail` the hood's ears and a tail; `ears` / `headband` / `tail` stay for a hood worn down (not used by the
 * eight now).
 */
export type AnimalForm = 'ears' | 'hood' | 'hoodtail' | 'headband' | 'tail';

export interface LookV3 {
  id: string;
  /** internal vibe name (never shown) */
  vibe: string;
  tone: 'cool' | 'cute' | 'mix';
  /** always cut unisex, whatever the lean */
  unisex?: boolean;
  /** the outfit, worn only: nothing held, no hats or helmets */
  design: string;
  /** the look's sunglasses (client 2026-12-09: every look wears them, never novelty glasses) */
  shades: string;
  /** where the key colour goes: ONE accent only */
  keyOn: string;
  /** the bold elements that must read as a small phone thumbnail */
  signature: string;
  /** how the animal shows (on the hood) */
  animal: AnimalForm;
  /** the relaxed, empty-handed pose */
  pose: string;
  cut: Record<LookLean, string>;
}

/**
 * The cuts (client 2026-12-09: plain-looking members look out of place in loud costumes) — the lean changes the line,
 * never adds frills or a costume.
 */
const CUT_COOL = 'Cool cut: straight clean lines, trousers, boots or simple chunky sneakers.';
const CUT_CUTE = 'Soft cute cut: rounder shapes, a short skirt or shorts over leggings, simple shoes; no frills or bows.';
const CUT_MIX = 'Unisex cut: relaxed, gender-neutral.';
const CUTS: Record<LookLean, string> = { cool: CUT_COOL, cute: CUT_CUTE, mix: CUT_MIX };
const UNISEX: Record<LookLean, string> = { cool: CUT_MIX, cute: CUT_MIX, mix: CUT_MIX };

/**
 * Client 2026-12-09: most v3 outfits looked ダサい — loud, costume-like looks only suit very good-looking people, and
 * most members are ordinary-looking, often with plain black hair. The safe formula that is always cool: a HOOD and
 * SUNGLASSES. So the eight are eight different hoods × eight different sunglasses, in calm colours (black, charcoal,
 * navy, off-white, olive, grey) with the chosen colour as ONE accent; clean streetwear / quiet mystic silhouettes, few
 * details, no costume.
 */
export const LOOKS_V3: readonly LookV3[] = [
  {
    id: 'hoodie',
    vibe: 'oversized pullover hoodie',
    tone: 'mix',
    unisex: true,
    design: 'an OVERSIZED plain pullover hoodie with the hood UP, a big kangaroo pocket and long sleeves, relaxed straight trousers, simple chunky sneakers',
    shades: 'small round sunglasses with thin metal frames and black lenses',
    keyOn: 'the hoodie drawstrings and a thin cuff stripe',
    signature: 'the hood up with the ears, the small round black sunglasses, the oversized silhouette',
    animal: 'hood',
    pose: 'hands in the hoodie pocket, weight on one leg, a relaxed cool look',
    cut: UNISEX,
  },
  {
    id: 'layered',
    vibe: 'zip hoodie under a jacket',
    tone: 'cool',
    design: 'a zip hoodie with the hood UP worn under an open short coach jacket, a plain tee, tapered trousers, clean low sneakers',
    shades: 'thin rectangular sunglasses with smoke-grey lenses',
    keyOn: 'the zip hoodie',
    signature: 'the hood up under the open jacket, the slim rectangular smoke sunglasses',
    animal: 'hood',
    pose: 'one hand in a jacket pocket, the other relaxed, chin slightly up',
    cut: CUTS,
  },
  {
    id: 'shell',
    vibe: 'technical shell anorak',
    tone: 'cool',
    design: 'a matte technical shell anorak with the hood UP and a high zipped collar, a small chest pocket, slim utility trousers, sock-sneakers',
    shades: 'sleek wraparound shield sunglasses, one mirrored lens',
    keyOn: 'the zip pulls and a thin trim line on the anorak',
    signature: 'the high-collared hood with the ears, the sleek shield sunglasses',
    animal: 'hood',
    pose: 'hands relaxed at the sides, a calm confident look',
    cut: CUTS,
  },
  {
    id: 'robe',
    vibe: 'quiet mystic robe',
    tone: 'mix',
    unisex: true,
    design: 'a long plain matte hooded robe with the hood UP, open over a simple dark top and trousers, a cord belt, simple boots; quiet and mystical',
    shades: 'oval thin-gold-frame sunglasses, lenses tinted in the key colour',
    keyOn: 'the robe lining and the lens tint',
    signature: 'the deep hood with the ears, the tinted oval sunglasses, the long plain robe',
    animal: 'hoodtail',
    pose: 'hands loosely together in front, a calm mysterious look',
    cut: UNISEX,
  },
  {
    id: 'cape',
    vibe: 'hooded cape',
    tone: 'mix',
    design: 'a short waist-length hooded cape with the hood UP over a plain knit sweater, straight trousers, simple boots',
    shades: 'soft cat-eye sunglasses with dark lenses',
    keyOn: 'the cape',
    signature: 'the short hooded cape with the ears, the soft cat-eye sunglasses',
    animal: 'hoodtail',
    pose: 'one hand at the cape edge by the chest, a small smile',
    cut: CUTS,
  },
  {
    id: 'coat',
    vibe: 'hooded coat',
    tone: 'cool',
    design: 'a clean knee-length hooded coat with the hood UP, plain trousers, simple boots; short legs even under the coat',
    shades: 'aviator sunglasses with thin dark frames and gradient lenses',
    keyOn: 'a thin piping on the coat and the coat lining',
    signature: 'the hooded coat with the ears, the aviator sunglasses',
    animal: 'hood',
    pose: 'hands in the coat pockets, a knowing half-smile',
    cut: CUTS,
  },
  {
    id: 'knit',
    vibe: 'knit hood',
    tone: 'cute',
    design: 'a chunky knit snood hood pulled up over the head, a cosy oversized knit cardigan over a plain top, relaxed trousers or a simple skirt over leggings, soft boots',
    shades: 'half-rim sunglasses with lightly tinted lenses showing the eyes',
    keyOn: 'the knit hood',
    signature: 'the chunky knit hood with the ears, the half-rim tinted sunglasses',
    animal: 'hood',
    pose: 'hands half hidden in the long sleeves, a soft smile',
    cut: CUTS,
  },
  {
    id: 'poncho',
    vibe: 'hooded poncho',
    tone: 'mix',
    design: 'a plain hooded poncho with the hood UP falling to the hips, a simple long-sleeve top under it, slim trousers, simple sneakers',
    shades: 'flat-top square sunglasses with black lenses',
    keyOn: 'the poncho hem band',
    signature: 'the hooded poncho with the ears, the flat-top black sunglasses',
    animal: 'hoodtail',
    pose: 'arms relaxed under the poncho, a cool little smile',
    cut: CUTS,
  },
];

/** the v3 archetypes of every planet (ids `<planet>-v3-<look>`); no role names: the label is empty (client 2026-12-08) */
export const GACHA_V3_PLANETS: readonly GachaPlanet[] = Object.keys(PLANET_FLAVOURS).map((id) => ({
  id,
  ja: id,
  desc: '',
  archetypes: LOOKS_V3.map((t): GachaArchetype => ({ id: `${id}-v3-${t.id}`, ja: '', tone: t.tone, desc: '', key: 'green' })),
}));

export const isV3Archetype = (id: string): boolean => /-v3-/.test(id);
export function v3Parts(id: string): { planet: string; look: LookV3 } | undefined {
  const m = /^([a-z]+)-v3-([a-z]+)$/.exec(id);
  if (!m || !PLANET_FLAVOURS[m[1]]) return undefined;
  const look = LOOKS_V3.find((t) => t.id === m[2]);
  return look ? { planet: m[1], look } : undefined;
}

/** the 8 of a v3 pull on a planet */
export function gachaV3ArchetypesOf(planet: string): GachaArchetype[] {
  const p = GACHA_V3_PLANETS.find((x) => x.id === planet);
  if (!p) throw new Error(`unknown planet ${planet}`);
  return [...p.archetypes];
}

/** the animal kept on the account (onboardingJson[LOOK_ANIMAL_KEY]), if any */
export function lookAnimalOf(onboarding: unknown): string | undefined {
  const raw = ((onboarding ?? {}) as Record<string, unknown>)[LOOK_ANIMAL_KEY];
  return typeof raw === 'string' && (LOOK_ANIMAL_IDS as readonly string[]).includes(raw) ? raw : undefined;
}
