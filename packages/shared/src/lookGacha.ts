import { z } from 'zod';
import { GACHA_PALETTE, GACHA_PLANETS } from './lookGachaData';

/**
 * Client 2026-11-30 / 12-01 (prototype design/look-lab/, sheets design/refs/2026-11-30-look-gacha/ and
 * 2026-12-01-flash-tuning/): the member's own space look on day 2 (D03-S004) is a "planet gacha" —
 *   photo (or, when no photo may be used, the look said in words) → a favourite COLOUR (glowing orbs over the bowl) →
 *   a favourite PLANET (9, a carousel; the highlighted one shows its 8 archetypes as silhouettes) → 4 looks appear, each a
 *   DIFFERENT archetype drawn at random from that planet's 8 → one is tapped and becomes the profile look.
 * 〔もう一度呼び出す〕 draws 4 again: the first pull of a round is free, every re-roll costs MakeKind 'lookGacha'.
 * Painted by LOOK_GACHA_MODEL at LOOK_GACHA_SIZE, the four at once, each on its own key colour (gachaKey, M-R370), cut out
 * by the shared model-first cut (apps/api media/cutting.ts). Nothing is rarer than anything else: no odds to show.
 * The menu itself (planets, archetypes, palette) is generated from design/look-lab/archetypes.json into lookGachaData.ts
 * (scripts/look-lab/gacha-export.mjs); the costume words stay in packages/ai.
 */
export const LOOK_GACHA_MODEL = 'bytedance:seedream@5.0-flash';
/** 3:4, the size the flash tuning painted at (design/look-lab/flash-queue.json) */
export const LOOK_GACHA_SIZE: readonly [number, number] = [1248, 1664];
/** the looks in one pull */
export const LOOK_GACHA_PULL = 4;
/** where the pulls of the round are counted on the account (onboardingJson): the first is free */
export const LOOK_GACHA_KEY = 'gacha.self';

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
  for (const p of GACHA_PLANETS) {
    const a = p.archetypes.find((x) => x.id === id);
    if (a) return { ...a, planet: p.id };
  }
  return undefined;
}

/** `n` DIFFERENT archetypes of the planet, at random (a partial Fisher–Yates; `rand` in [0, 1)) */
export function drawArchetypes(planet: string, n: number = LOOK_GACHA_PULL, rand: () => number = Math.random): GachaArchetype[] {
  const p = gachaPlanet(planet);
  if (!p) throw new Error(`unknown planet ${planet}`);
  const a = [...p.archetypes];
  const k = Math.min(n, a.length);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(Math.max(0, Math.min(0.999999, rand())) * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, k);
}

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

/** a re-roll is paid; the first pull of a round is free (pulls: the pulls made before this one) */
export const lookGachaPaid = (pulls: number): boolean => Math.max(0, Math.floor(Number(pulls) || 0)) > 0;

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
});
export type LookGachaBody = z.infer<typeof LookGachaBody>;

export interface LookGachaCandidate {
  /** the stored cut-out (POST /me/look/steps/base takes it) */
  id: string;
  url: string;
  /** which archetype it is (gachaArchetype) */
  archetype: string;
}
export interface LookGachaResult {
  candidates: LookGachaCandidate[];
  /** the mana this pull took (0: the free first pull, or nothing came) */
  mana: number;
  /** the pulls of this round so far, this one included */
  pulls: number;
}

/** the pulls counted on the account (onboardingJson[LOOK_GACHA_KEY]) */
export function gachaPullsOf(onboarding: unknown): number {
  const raw = ((onboarding ?? {}) as Record<string, unknown>)[LOOK_GACHA_KEY];
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}
