import { z } from 'zod';
import { acPersonaType } from './acPersona';
import { GACHA_PALETTE, GACHA_PLANETS } from './lookGachaData';
import { GACHA_V2_PLANETS, LOOK_LEANS } from './lookGachaV2';
import { GACHA_V3_PLANETS, LOOK_ANIMAL_IDS, LOOK_BODIES } from './lookGachaV3';
import { GACHA_V1PLUS_PLANETS, gachaV1plusArchetypesOf } from './lookGachaV1plus';

/**
 * Client 2026-11-30 / 12-01 (prototype design/look-lab/, sheets design/refs/2026-11-30-look-gacha/ and
 * 2026-12-01-flash-tuning/): the member's own space look on day 2 (D03-S004) is a "planet gacha" —
 *   photo (or, when no photo may be used, the look said in words) → a favourite COLOUR (glowing orbs over the bowl) →
 *   a favourite PLANET (9, a carousel; the highlighted one shows its 8 archetypes as silhouettes) → ALL 8 archetypes of
 *   that planet are painted at once and appear as each is ready → one is chosen and becomes the profile look.
 * Client decision 2026-12-01 (design/refs/2026-12-01-look-gacha-8/): no random draw of four and no re-roll
 * (〔もう一度呼び出す〕 is gone) — one pull paints the planet's 8, in parallel, and the member chooses out of all 8 (a
 * shorter wait than pull + re-roll, and a nicer choice). A pull is free for the member (run as the absorbed feature
 * 'lookGachaFirst', ≈ ¥25 for the 8 with their cuts); a resident has LOOK_GACHA_MAX_PULLS of them (a reload, a failed
 * pull) — a pull that brought nothing is not counted.
 * Painted by LOOK_GACHA_MODEL at LOOK_GACHA_SIZE, each on its own key colour (gachaKey, M-R370), cut out by the shared
 * model-first cut (apps/api media/cutting.ts); a look that failed is painted once more, then left out. Nothing is rarer
 * than anything else: no odds to show.
 * The menu itself (planets, archetypes, palette) is generated from design/look-lab/archetypes.json into lookGachaData.ts
 * (scripts/look-lab/gacha-export.mjs); the costume words stay in packages/ai.
 */
export const LOOK_GACHA_MODEL = 'bytedance:seedream@5.0-flash';
/** 3:4, the size the flash tuning painted at (design/look-lab/flash-queue.json) */
export const LOOK_GACHA_SIZE: readonly [number, number] = [1248, 1664];
/** the looks in one pull: every archetype of the planet (8) */
export const LOOK_GACHA_PULL = 8;
/** where the pulls are counted on the account (onboardingJson) */
export const LOOK_GACHA_KEY = 'gacha.self';
/** the pulls a resident has (all free; a reload or a lost connection may need a second one) */
export const LOOK_GACHA_MAX_PULLS = 3;
/** how many paintings run at once, and how many after Runware refused a burst (concurrentRequestLimitExceeded) */
export const LOOK_GACHA_AT_ONCE = 8;
export const LOOK_GACHA_AT_ONCE_FALLBACK = 4;
/**
 * the screen: the choice opens when every look is there, or — some still painting — after this long with at least
 * LOOK_GACHA_MIN_READY ready (the late ones still come in)
 */
export const LOOK_GACHA_WAIT_MS = 50_000;
export const LOOK_GACHA_MIN_READY = 4;

export type GachaKeyName = 'green' | 'magenta' | 'blue' | 'red' | 'cyan';
export interface GachaArchetype {
  id: string;
  ja: string;
  tone: string;
  /** the line under the look, in a funny voice */
  desc: string;
  /** its own key colour (おまかせ), M-R370: a colour absent from its costume */
  key: string;
  /** keys its costume always holds (never painted on them) */
  avoidKeys?: string[];
}
export interface GachaPlanet {
  id: string;
  ja: string;
  /** the one line under the planet in the carousel */
  desc: string;
  archetypes: GachaArchetype[];
}
export interface GachaColour {
  id: string;
  ja: string;
  /** null: おまかせ (the archetype's own colours) */
  hex: string | null;
  words: string | null;
  /** the keys that suit a costume in this colour, best first (null: おまかせ — the archetype's own key) */
  keys: string[] | null;
}

export { GACHA_PALETTE, GACHA_PLANETS };
export const GACHA_PLANET_IDS = GACHA_PLANETS.map((p) => p.id) as [string, ...string[]];
export const GACHA_COLOUR_IDS = GACHA_PALETTE.map((c) => c.id) as [string, ...string[]];
export const OMAKASE = 'omakase';

export const gachaPlanet = (id: string): GachaPlanet | undefined => GACHA_PLANETS.find((p) => p.id === id);
export const gachaColour = (id: string): GachaColour | undefined => GACHA_PALETTE.find((c) => c.id === id);
export function gachaArchetype(id: string): (GachaArchetype & { planet: string }) | undefined {
  // client 2026-12-08: the v2 and v3 archetypes (lookGachaV2.ts, lookGachaV3.ts) are found the same way
  for (const p of [...GACHA_PLANETS, ...GACHA_V2_PLANETS, ...GACHA_V3_PLANETS, ...GACHA_V1PLUS_PLANETS]) {
    const a = p.archetypes.find((x) => x.id === id);
    if (a) return { ...a, planet: p.id };
  }
  // client 2026-12-12: the AC persona types (acPersona.ts) the gacha paints with the persona on
  const t = acPersonaType(id);
  if (t) return { id: t.id, ja: t.ja, tone: '', desc: '', key: t.colour === 'green' ? 'magenta' : 'green', planet: t.planet };
  return undefined;
}

/** a pull's looks: every archetype of the planet, in the menu's order */
export function gachaArchetypesOf(planet: string): GachaArchetype[] {
  const p = gachaPlanet(planet);
  if (!p) throw new Error(`unknown planet ${planet}`);
  return [...p.archetypes];
}

/**
 * a look's place in its pull (0–7: its orb and its spot on the water), for every generation. v2 / v3 ids are found in
 * their own planet list (their place there); a v1plus id by its place in the pull of its lean (`lean`, else either).
 * Before 2026-12-09 the screen looked only in the v1 lists, so every v2 / v3 look took place 0.
 */
export function gachaPlaceOf(archetype: string, lean?: 'cool' | 'cute' | 'mix'): number {
  for (const p of [...GACHA_PLANETS, ...GACHA_V2_PLANETS, ...GACHA_V3_PLANETS]) {
    const i = p.archetypes.findIndex((x) => x.id === archetype);
    if (i >= 0) return i % LOOK_GACHA_PULL;
  }
  for (const p of GACHA_V1PLUS_PLANETS) {
    if (!p.archetypes.some((x) => x.id === archetype)) continue;
    for (const l of lean ? [lean] : (['mix', 'cool', 'cute'] as const)) {
      const i = gachaV1plusArchetypesOf(p.id, l).findIndex((x) => x.id === archetype);
      if (i >= 0) return i;
    }
  }
  return 0;
}

/** the screen may choose: every look there, or the wait is over with enough of them ready */
export const gachaCanChoose = (ready: number, allDone: boolean, waited: boolean): boolean => ready > 0 && (allDone || (waited && ready >= LOOK_GACHA_MIN_READY));

const KEY_NAMES: readonly GachaKeyName[] = ['green', 'magenta', 'blue', 'red', 'cyan'];
const asKey = (k: string | undefined): GachaKeyName | null => (k && (KEY_NAMES as readonly string[]).includes(k) ? (k as GachaKeyName) : null);

/**
 * M-R370: the flat key colour one picture is painted on — chosen to avoid the costume's colour: in a palette colour the
 * first of that colour's `keys` the archetype does not hold (`avoidKeys`); おまかせ: the archetype's own `key`.
 */
export function gachaKey(a: Pick<GachaArchetype, 'key' | 'avoidKeys'>, colour: string): GachaKeyName {
  const own = asKey(a.key) ?? 'green';
  const c = gachaColour(colour);
  if (!c || !c.keys) return own;
  const k = c.keys.find((x) => !(a.avoidKeys ?? []).includes(x));
  return asKey(k) ?? own;
}

const Picture = z.object({ mime: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(100).max(2_000_000) });

/**
 * one pull: the photo (never stored) or, when no photo may be used (canUseMedia false), the look described in words
 * (moderated as one's own look: moderateOwnLookWish), the favourite colour and the planet
 */
export const LookGachaBody = z.object({
  photo: Picture.optional(),
  wish: z.string().trim().max(120).optional(),
  /** the photo's way in (`f_d03_photo`) */
  via: z.enum(['folder', 'camera']).optional(),
  colour: z.enum(GACHA_COLOUR_IDS),
  planet: z.enum(GACHA_PLANET_IDS),
  /** client 2026-12-08 (v2): the member's own lean after a pull (〔かっこいい寄り〕〔かわいい寄り〕〔ミックス〕); missing: guessed privately */
  lean: z.enum(LOOK_LEANS as unknown as [string, ...string[]]).optional(),
  /** client 2026-12-08 (v3): the member's animal (LOOK_ANIMALS, or おまかせ); v1/v2 leave it unused */
  animal: z.enum(LOOK_ANIMAL_IDS).optional(),
  /** v3 (the head-ratio comparison): the figure's proportion; missing: LOOK_V3_BODY_DEFAULT (4.5 heads) */
  body: z.enum(LOOK_BODIES as unknown as [string, ...string[]]).optional(),
  /** client 2026-12-13 (persona v7): which set of 8 bodies (かっこいい系 / きれい系); missing: from the photo's look */
  set: z.enum(['cool', 'pretty']).optional(),
});
export type LookGachaBody = z.infer<typeof LookGachaBody>;

/** the own-look gacha's generation (the API's LOOK_GEN): v3 asks for the animal before the planet */
/** 'ac' (client 2026-12-12): the AC persona types, with the persona on for the member (acPersona.ts) */
/** 'p7' (client 2026-12-13): the persona v7 — the member's face on our painted bodies (persona7.ts) */
export type LookGen = 'v1' | 'v2' | 'v3' | 'v1plus' | 'ac' | 'p7';

export interface LookGachaCandidate {
  /** the stored cut-out (POST /me/look/steps/base takes it) */
  id: string;
  url: string;
  /** which archetype it is (gachaArchetype) */
  archetype: string;
  /** client 2026-12-09: its place in this pull (0–7), sent by the server (a v1plus planet's 8 depend on the lean) */
  place?: number;
}
export interface LookGachaResult {
  /** the looks that came, in the planet's order (a look that failed twice is left out) */
  candidates: LookGachaCandidate[];
  /** the pulls so far, this one included */
  pulls: number;
  /** client 2026-12-08: which generation painted it ('v2'/'v3': the screen may offer the lean chips and the tweaks) */
  gen?: LookGen;
  /** 'p7': the set the 8 were made in (the toggle shows it) */
  set?: 'cool' | 'pretty';
}

/** the pulls counted on the account (onboardingJson[LOOK_GACHA_KEY]) */
export function gachaPullsOf(onboarding: unknown): number {
  const raw = ((onboarding ?? {}) as Record<string, unknown>)[LOOK_GACHA_KEY];
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}
