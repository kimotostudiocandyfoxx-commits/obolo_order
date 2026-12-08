import { gachaColour, gachaPaletteOf, lookV3AnimalOf, PLANET_FLAVOURS, v3Parts, LOOK_V3_BODY_DEFAULT, type AnimalForm, type GachaKeyName, type LookAnimal, type LookBody, type LookLean } from '@obolo/shared';
import { lookGachaV2Key } from './lookGachaV2';

/**
 * Client 2026-12-08 — the own-look gacha, generation 3 (shared lookGachaV3.ts; LOOK_GEN=v3). One look of a pull, in the
 * order the painter weighs most (it keeps ~3,000 characters): rules (nothing in the hands), the key background, the
 * person (photo + identity caption), the BODY in numbers (4.5 heads with the grey silhouette as a proportion-only
 * reference, or the 6–7-head comparison body), the look with the member's animal in this look's form, the palette with
 * the chosen colour as the key accent, the planet as a subtle flavour, then the crisp cel-shaded art and the avoid line.
 */

const RULES =
  'Rules: modest; no text or logos; an original design copying no character or brand. ONE character, FULL BODY head to shoes, space above and below, centred, front three-quarter view. ' +
  'EMPTY HANDS, nothing held (no wand, weapon, book, lantern, mic, phone, card, balloon); no hat, helmet or goggles.';

const KEY_WORDS: Record<GachaKeyName, string> = {
  green: 'pure chroma-key green (#00FF00)',
  magenta: 'pure magenta (#FF00FF)',
  blue: 'pure chroma-key blue (#0000FF)',
  red: 'pure red (#FF0000)',
  cyan: 'pure cyan (#00FFFF)',
};
const background = (key: GachaKeyName) => `Background: flat solid ${KEY_WORDS[key]} edge to edge, no gradient, floor or shadow; nothing on the character in that colour.`;

/** v3's cap: the painter keeps 3,000 characters; v3 says more (animal, body), so it may use up to 2,900 */
export const LOOK_GACHA_V3_PROMPT_MAX = 2900;

const CUES =
  'hairstyle, fringe and HAIR COLOUR; glasses and accessories; skin tone (faithful, never lightened); face, eyebrow and eye shape. Never change ethnicity or age; not their clothes.';
const FROM_PHOTO = "Draw (never photograph) the person in the FIRST reference picture like a skilled caricature illustrator, so friends say \"that's them\" at a glance: " + CUES;
const fromWords = (wish: string) =>
  `Draw an original person as they describe themselves: "${wish.replace(/["\n\r]/g, ' ').trim().slice(0, 120)}" — their own age and look as described (otherwise a friendly young person).`;

/** the body: the numbers first, then what it must NOT be (the painter drifts to tall fashion figures) */
export function lookV3BodyLine(body: LookBody, withRef: boolean): string {
  if (body === 'tall')
    return 'Body: a slim stylish anime figure about 6.5 heads tall (head 1/6.5 of the height), long legs, fashion-illustration proportions.';
  return (
    'Body: a stylish SD figure EXACTLY 4.5 heads tall (head, crown to chin, = 1/4.5 of the height): large head, compact torso, SHORT legs (about 2 heads), small hands and feet; ' +
    'not a baby chibi, and NOT tall: no long legs, no fashion-model or realistic 6–8-head proportions; short legs even under long coats.' +
    (withRef ? ' The LAST reference picture (a grey silhouette) is ONLY a proportion guide: copy its head-to-body ratio, nothing else.' : '')
  );
}

const FORM: Record<AnimalForm, (a: LookAnimal) => string> = {
  ears: (a) => `real ${a.ears} on the head, lighter than the hair, and ${a.tail}`,
  hood: (a) => `big ${a.ears} sewn on the hood`,
  hoodtail: (a) => `big ${a.ears} sewn on the hood, and ${a.tail}`,
  headband: (a) => `an ear headband with ${a.ears}, and ${a.tail}`,
  tail: (a) => `real ${a.ears} on the head and ${a.tail}, BIG, swishing out to the side`,
};
/** the animal line of one look: the animal, in this look's form, readable at phone size */
export function lookV3AnimalLine(a: LookAnimal, form: AnimalForm): string {
  return `ANIMAL, obvious even as a tiny thumbnail and clearly a ${a.id}: ${FORM[form](a)}; ${a.motif} motif on one detail.`;
}

const ART =
  'Art: crisp TV-anime key-visual cel shading: clean confident lineart; rich deep colours (calm tones rendered rich, never pale, watercolour or coloured-pencil); ' +
  'hard-edged shadows one step deeper, bright rim light, glossy eyes; never realistic or 3D.';

const AVOID = 'Avoid: props in hand, hats, a costume look, frills, loud patterns, many colours, novelty or comic glasses, clutter, pale colour.';

/**
 * Client 2026-12-09 (hood + sunglasses): the base is calm — one of these per look (rotated by the look's place), the
 * chosen colour only as ONE accent.
 */
export const LOOK_V3_CALM_BASES = ['black', 'charcoal grey', 'deep navy', 'off-white', 'olive', 'heather grey', 'black and charcoal', 'navy and off-white'] as const;

/**
 * The palette in short: a calm base (LOOK_V3_CALM_BASES) and the chosen colour as ONE accent on this look's piece —
 * never a loud outfit (client 2026-12-09). おまかせ / no colour: a calm base with one quiet accent.
 */
export function lookV3PaletteLine(colour: string, keyOn: string, variant: number, planetOwn: string): string {
  void gachaPaletteOf;
  const c = gachaColour(colour);
  // a light chosen colour (white, a pastel) vanishes on a light base: the samples' white set had no accent at all
  const bases = c?.hex && lightHex(c.hex) ? LOOK_V3_DARK_BASES : LOOK_V3_CALM_BASES;
  const base = bases[((variant % bases.length) + bases.length) % bases.length];
  if (!c?.hex) return `Colour: calm ${base} outfit, ONE quiet accent from the planet's palette (${planetOwn}) on ${keyOn}; never loud.`;
  return `Colour: calm ${base} outfit; the ONE accent is ${c.words ?? colour} (${c.hex}) on ${keyOn} only, small and clean; never loud or many colours.`;
}

/** the calm bases a light accent shows on (no off-white / light grey) */
export const LOOK_V3_DARK_BASES = ['black', 'charcoal grey', 'deep navy', 'olive', 'black and charcoal', 'deep navy and black', 'dark grey', 'charcoal and olive'] as const;

/** a colour light enough to vanish on off-white (relative luminance over 0.6) */
export function lightHex(hex: string): boolean {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6;
}

/**
 * The look's sunglasses (client 2026-12-09: every look wears them, the safe cool formula with the hood). The person's
 * own glasses, if any, become these sunglasses; the lenses are clearly dark or tinted (the samples' white lens tint
 * read as plain glasses), the eyes only faintly showing for the likeness.
 */
export function lookV3ShadesLine(shades: string): string {
  return `SUNGLASSES always on: ${shades}, never comic; dark or tinted lenses, never clear, replacing any own glasses; eyes faintly visible.`;
}

export interface LookGachaV3Input {
  /** a v3 archetype id (`<planet>-v3-<look>`) */
  archetype: string;
  colour: string;
  /** the member's animal (LOOK_ANIMALS id, or おまかせ / missing: one per look) */
  animal?: string;
  photo: boolean;
  wish?: string;
  lean: LookLean;
  caption?: string;
  /** index in the pull: rotates the palette's base and the おまかせ animal */
  variant?: number;
  /** the figure's proportion (default 4.5 heads) */
  body?: LookBody;
  /** the 4.5-head silhouette is attached as the last reference picture */
  proportionRef?: boolean;
}

export function lookGachaPromptV3(o: LookGachaV3Input): { prompt: string; key: GachaKeyName; uncut: number } {
  const parts = v3Parts(o.archetype);
  if (!parts) throw new Error(`unknown v3 archetype ${o.archetype}`);
  const { look: t, planet } = parts;
  const f = PLANET_FLAVOURS[planet];
  const key = lookGachaV2Key(o.colour, f.own);
  const animal = lookV3AnimalOf(o.animal, o.variant ?? 0);
  const body = o.body ?? LOOK_V3_BODY_DEFAULT;
  const who = o.photo ? FROM_PHOTO : fromWords(o.wish ?? '');
  const caption = o.photo && o.caption ? ` This person: ${o.caption.replace(/["\n\r]/g, ' ').slice(0, 200)}.` : '';
  const cut = t.unisex ? t.cut.mix : t.cut[o.lean];
  // client 2026-12-09: a hood and sunglasses, simple and clean, that suits an ordinary-looking person with plain hair;
  // the planet only as a tiny detail
  const design =
    `Look, simple and cool on an ordinary person (no costume), clean, not plain (good fit, layers): ${t.design}; face and fringe visible under the hood. ${lookV3ShadesLine(t.shades)} ${lookV3AnimalLine(animal, t.animal)} ` +
    `Must read: ${t.signature}. Pose: ${t.pose}. ${cut} At most one tiny planet detail (${f.motif.split(':')[0]}).`;
  const prompt = [RULES, background(key), who + caption, lookV3BodyLine(body, body === 'sd45' && !!o.proportionRef), design, lookV3PaletteLine(o.colour, t.keyOn, o.variant ?? 0, f.own), ART, AVOID].join(' ');
  return { prompt: prompt.length > LOOK_GACHA_V3_PROMPT_MAX ? prompt.slice(0, LOOK_GACHA_V3_PROMPT_MAX) : prompt, key, uncut: prompt.length };
}
