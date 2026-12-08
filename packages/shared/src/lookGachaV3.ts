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
  { id: 'bear', ja: 'くま', ears: 'small round bear ears', tail: 'a tiny round bear tail', motif: 'little bear-face' },
  { id: 'wolf', ja: 'おおかみ', ears: 'tall sharp wolf ears', tail: 'a long thick shaggy wolf tail', motif: 'little crescent-and-wolf' },
  { id: 'panda', ja: 'パンダ', ears: 'small round black panda ears', tail: 'a tiny round white panda tail', motif: 'little panda-face' },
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

/** how the animal shows in one look (the 8 vary it) */
export type AnimalForm = 'ears' | 'hood' | 'headband' | 'tail';

export interface LookV3 {
  id: string;
  /** internal vibe name (never shown) */
  vibe: string;
  tone: 'cool' | 'cute' | 'mix';
  /** always cut unisex, whatever the lean */
  unisex?: boolean;
  /** the outfit, worn only: nothing held, no hats or helmets */
  design: string;
  /** where the key colour goes */
  keyOn: string;
  /** the bold elements that must read as a small phone thumbnail */
  signature: string;
  /** how the animal shows (the 8 vary it) */
  animal: AnimalForm;
  /** the relaxed, empty-handed pose */
  pose: string;
  cut: Record<LookLean, string>;
}

const CUT_COOL = 'Cool cut: sharp straight lines, trousers, boots or chunky sneakers.';
const CUT_CUTE = 'Clearly CUTE cut: a skirt or short dress with a layered hem, frills or puff sleeves, knee socks, platform shoes, bows.';
const CUT_MIX = 'Unisex cut: relaxed, layered, gender-neutral.';
const CUTS: Record<LookLean, string> = { cool: CUT_COOL, cute: CUT_CUTE, mix: CUT_MIX };
const UNISEX: Record<LookLean, string> = { cool: CUT_MIX, cute: CUT_MIX, mix: CUT_MIX };

export const LOOKS_V3: readonly LookV3[] = [
  {
    id: 'street',
    vibe: 'cosmic street',
    tone: 'mix',
    unisex: true,
    design: 'cosmic streetwear: an oversized zip hoodie with the hood UP, a cropped puffer vest over it, a graphic of planets and orbit lines (no letters), wide cargo pants with many straps, chunky high-top sneakers, a chain belt',
    keyOn: 'the puffer vest',
    signature: 'the hood up with the ears, the chunky sneakers, the orbit-line graphic',
    animal: 'hood',
    pose: 'hands in the hoodie pocket, weight on one leg, a cool little smile',
    cut: UNISEX,
  },
  {
    id: 'gothic',
    vibe: 'gothic mystic',
    tone: 'cool',
    design: 'gothic mystic fashion: a long layered coat with a high collar and a short shoulder cape, silver crescent clasps, a lace-trimmed shirt with a ribbon tie, a corset belt, buckled platform boots',
    keyOn: 'the cape and the coat lining',
    signature: 'the high collar and the short cape',
    animal: 'ears',
    pose: 'one hand lightly at the collar, the other relaxed at the side, a calm mysterious look',
    cut: CUTS,
  },
  {
    id: 'techwear',
    vibe: 'moonlit techwear',
    tone: 'cool',
    design: 'moonlit techwear: a sleek dark technical shell jacket with thin glowing WHITE crescent-shaped light lines, cross-body harness straps, a high neck, tapered utility pants with buckles, sock-sneakers',
    keyOn: "the harness straps and the jacket's side panels",
    signature: 'the ear headband with white-glowing edges, the white crescent light lines',
    animal: 'headband',
    pose: 'hands relaxed at the sides, chin slightly up, confident',
    cut: CUTS,
  },
  {
    id: 'retropop',
    vibe: 'retro-future pop',
    tone: 'mix',
    design: 'retro-future pop fashion: a glossy cropped jacket with big round buttons and rounded space-age shoulders, a striped top, high-waist bottoms with a wide belt and a round buckle, star-shaped earrings, glossy boots with round toes',
    keyOn: 'the cropped jacket',
    signature: 'the BIG tail, the rounded space-age shoulders, the round buttons',
    animal: 'tail',
    pose: 'a playful pose: one hand on the hip, the other giving a small wave, a bright grin',
    cut: CUTS,
  },
  {
    id: 'pastel',
    vibe: 'dreamy pastel fantasy',
    tone: 'cute',
    design: 'dreamy pastel fantasy fashion: a soft layered outfit with a sheer star-dotted overlay, puffy translucent sleeves, ribbons that float a little, small pearl and star hair clips, soft knit leg warmers, ballet-style shoes',
    keyOn: 'the main layer of the outfit',
    signature: 'a ribbon on one ear, the floating ribbons, the sheer star overlay',
    animal: 'ears',
    pose: 'hands loosely together in front, a gentle head tilt, a soft smile',
    cut: CUTS,
  },
  {
    id: 'society',
    vibe: 'secret-society chic',
    tone: 'cool',
    unisex: true,
    design: 'secret-society chic: a sharply tailored long double-breasted coat worn open like a cape over the shoulders, a waistcoat with a gold all-seeing-eye emblem, a crisp shirt and a narrow tie, slim trousers, polished boots, a gold chain from the lapel',
    keyOn: 'the waistcoat and the tie',
    signature: 'the coat worn like a cape, the big gold eye emblem',
    animal: 'ears',
    pose: 'hands relaxed in the trouser pockets, a knowing half-smile',
    cut: UNISEX,
  },
  {
    id: 'stage',
    vibe: 'idol stagewear',
    tone: 'cute',
    design: 'idol stagewear: a cropped stage jacket with sparkling star studs and shoulder fringes, a layered stage top, a short structured cape at the back, star-shaped earrings, stage boots with star buckles, natural sparkle make-up',
    keyOn: 'the stage jacket',
    signature: 'a big bow and stars on the ear headband, the shoulder fringes, the short cape',
    animal: 'headband',
    pose: 'a stage pose: one hand making a small peace sign by the cheek, the other relaxed, a big smile, a wink',
    cut: CUTS,
  },
  {
    id: 'avant',
    vibe: 'soft avant-garde',
    tone: 'mix',
    design: 'soft avant-garde fashion: a sculptural oversized cocoon jacket with a big rounded collar that becomes a structured hood with ears, asymmetric layers and hems, wide pleated trousers or a long pleated skirt over trousers, soft square-toe boots',
    keyOn: 'the cocoon jacket',
    signature: 'the sculptural eared hood resting back on the shoulders (head and hair visible), the asymmetric layers',
    animal: 'hood',
    pose: 'arms relaxed, hands half hidden in the long sleeves, a calm cool look',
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
