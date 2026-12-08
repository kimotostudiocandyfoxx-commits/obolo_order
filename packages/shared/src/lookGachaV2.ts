import { GACHA_PALETTE } from './lookGachaData';
import type { GachaArchetype, GachaPlanet } from './lookGacha';

/**
 * Client 2026-12-08 — the own-look planet gacha, generation 2 (LOOK_GEN=v2; v1 stays the default until approved).
 *
 * What the client asked for:
 *  1. the chosen colour is a KEY accent inside a designed palette (base + second colour + hardware, mixed materials),
 *     never a head-to-toe one-colour costume;
 *  2. unique beats funny: every one of the 8 is "ユニークだけどかっこいい／ユニークだけどかわいい" — each with its own
 *     nuance (animal ears, secret society, witch/wizard, cosmic, futuristic, beast-like…), 1–2 of them a little more
 *     playful but still something you would pick; the Neo look is NOT story-bound (client 2026-12-08), so it is one
 *     motif among others, not a rule;
 *  3. unisex: the set leans to the person's style (かっこいい寄り / かわいい寄り / ミックス) — guessed privately from the photo
 *     at painting time, never shown or stored, and overridable by the member — while two of the eight are always cut
 *     unisex so a wrong guess still leaves great choices.
 *
 * 8 nuance templates × 9 planet flavours = the 72 v2 archetypes (`<planet>-v2-<template>`), so every planet gets the same
 * eight kinds of design, each in its own planet's motifs, materials and props.
 */

/** the style lean of one pull: cool / cute / mix (a style word, never a gender label) */
export type LookLean = 'cool' | 'cute' | 'mix';
export const LOOK_LEANS: readonly LookLean[] = ['cool', 'cute', 'mix'];

export interface GachaTemplate {
  id: string;
  /** Japanese noun shown after the planet's prefix (潮風の + 宇宙アイドル) */
  ja: string;
  /** the line under the look */
  desc: string;
  tone: 'cool' | 'cute' | 'mix' | 'play';
  /** always cut unisex, whatever the lean */
  unisex?: boolean;
  /** a little more playful (still attractive) */
  playful?: boolean;
  /** the design, with {planet}-free wording; the planet's motif and the palette are added by the prompt */
  design: string;
  /** where the key colour goes in this design */
  keyOn: string;
  /** the bold signature elements that must read at a glance at phone size (client 2026-12-08, round 2: "not timid") */
  signature: string;
  /** the lean cuts (unisex designs use `mix` for every lean) */
  cut: Record<LookLean, string>;
}

const CUT_COOL = 'Cut the cool way: sharp, straight silhouette, trousers, boots or sneakers.';
const CUT_CUTE =
  'Cut the cute way, clearly CUTE: a skirt, skort or short dress (pleated or layered hem), frills or puff sleeves, knee socks or tights, Mary Janes or platform boots, bows; still wearable, not a costume.';
const CUT_MIX = 'Cut unisex: relaxed, oversized, gender-neutral, works on anyone.';

export const GACHA_TEMPLATES: readonly GachaTemplate[] = [
  {
    id: 'idol',
    ja: '宇宙アイドル',
    desc: 'ステージに立つと、まわりに小さな星が集まる。',
    tone: 'cute',
    design: 'a cosmic stage idol: a cropped stage jacket with star-shaped studs and a short structured cape, a layered top, small star earrings, a hand mic that glows softly, sparkle make-up kept natural',
    keyOn: 'the stage jacket',
    signature: 'a big star-shaped hair ornament, the short structured stage cape and the glowing star mic',
    cut: { cool: CUT_COOL, cute: CUT_CUTE, mix: CUT_MIX },
  },
  {
    id: 'agent',
    ja: '秘密結社のエージェント',
    desc: '月の神殿から来た、口のかたいエージェント。',
    tone: 'cool',
    design: 'a secret-society agent: a sharp long coat with a deep hood worn down on the shoulders, a gold sigil pin, thin gold-rimmed round sunglasses (worn, or pushed up on the head), gloves, a sealed envelope with a gold wax seal in hand',
    keyOn: 'the lining of the coat and the hood, plus the tie or scarf',
    signature: 'the deep hood resting on the shoulders, a LARGE gold all-seeing-eye sigil emblem on the chest, the round sunglasses',
    cut: { cool: CUT_COOL, cute: CUT_CUTE, mix: CUT_MIX },
  },
  {
    id: 'witch',
    ja: '月の魔法使い',
    desc: '三日月のかけらで、こっそり魔法をかける。',
    tone: 'mix',
    design: 'a modern moon witch / wizard: a short hooded capelet over a smart casual outfit, a soft wide-brim pointed hat with a crescent charm, a slim wand with a glowing crescent tip, a tiny familiar (a small star-cat) peeking from a pocket',
    keyOn: 'the capelet and the hat band',
    signature: 'a TALL pointed witch hat with a big crescent charm, the hooded capelet and the glowing crescent wand',
    cut: { cool: CUT_COOL, cute: CUT_CUTE, mix: CUT_MIX },
  },
  {
    id: 'beast',
    ja: 'けもみみストリート',
    desc: '耳がぴょこっと動くのは、気分がいいしるし。',
    tone: 'mix',
    design: 'beast-ear streetwear: an oversized hoodie with soft animal ears on the hood (fox, cat, rabbit or bear — pick the one that suits them), a cropped bomber jacket over it, wide cargo pants, chunky sneakers, a small fluffy tail charm on the bag',
    keyOn: 'the bomber jacket and the inner ear lining',
    signature: 'BIG, clearly visible animal ears on the hood and a big fluffy tail',
    cut: { cool: CUT_COOL, cute: CUT_CUTE, mix: CUT_MIX },
  },
  {
    id: 'techmage',
    ja: '未来テックの魔導士',
    desc: 'スマホも呪文も、どっちも使いこなす。',
    tone: 'cool',
    design: 'a future techwear mage: a technical shell jacket with glowing rune circuitry lines, harness straps, a translucent visor pushed up on the head, a floating holographic spell card beside one hand, utility pants, sleek trainers',
    keyOn: 'the glowing circuit lines and the straps',
    signature: 'bright glowing rune-circuit lines all over the jacket, the visor, and the floating holographic spell card',
    cut: { cool: CUT_COOL, cute: CUT_CUTE, mix: CUT_MIX },
  },
  {
    id: 'scholar',
    ja: '星図の学者',
    desc: '夜空の地図をぜんぶ覚えている、物知り。',
    tone: 'mix',
    unisex: true,
    design: 'a star-chart scholar: an oversized knit cardigan over a collared shirt, a long scarf printed with constellation lines, round reading glasses or none (keep their own if they wear glasses), a small brass astrolabe on a chain, a satchel of rolled star maps',
    keyOn: 'the cardigan',
    signature: 'the long constellation-printed scarf and a LARGE brass astrolabe on a chain',
    cut: { cool: CUT_MIX, cute: CUT_MIX, mix: CUT_MIX },
  },
  {
    id: 'knight',
    ja: '星雲の騎士',
    desc: 'たまに剣を、星くずのほうきとまちがえる。',
    tone: 'cool',
    unisex: true,
    design: 'a nebula knight in modern clothes: light, elegant shoulder and arm armour over a turtleneck and wide trousers, a long cape whose inside shows a soft nebula pattern, a slim crystal sword on the back',
    keyOn: 'the cape (the nebula inside) and small armour accents',
    signature: 'a sweeping cape with a vivid nebula lining, sculpted shoulder armour and the crystal sword hilt over the shoulder',
    cut: { cool: CUT_MIX, cute: CUT_MIX, mix: CUT_MIX },
  },
  {
    id: 'pilot',
    ja: 'レトロフューチャーの宇宙飛行士',
    desc: 'ヘルメットの中に、おやつを入れてある。',
    tone: 'play',
    playful: true,
    design: 'a retro-future space pilot with a playful charm: a cropped flight jacket with mission patches (blank), high-waist flight trousers, a round bubble helmet tucked under one arm, goggles on the head, a tiny planet-shaped balloon tied to the wrist — fun, but genuinely stylish and wearable',
    keyOn: 'the flight jacket',
    signature: 'the round bubble helmet under the arm, aviator goggles on the head and the planet balloon',
    cut: { cool: CUT_COOL, cute: CUT_CUTE, mix: CUT_MIX },
  },
];

export interface PlanetFlavour {
  /** the Japanese prefix (潮風の) */
  ja: string;
  /** motifs that thread through every design on this planet */
  motif: string;
  /** materials to mix */
  materials: string;
  /** the planet's own palette when the colour is おまかせ */
  own: string;
  /** one small playful prop for the playful slot */
  prop: string;
}

export const PLANET_FLAVOURS: Record<string, PlanetFlavour> = {
  mercury: { ja: '潮風の', motif: 'sea and sun: sailor collars, wave embroidery, shell buttons, rope details', materials: 'linen, canvas, polished brass', own: 'navy, white and gold', prop: 'a tiny paper boat on the shoulder' },
  venus: { ja: '電波の', motif: 'pastel radio skies: heart-shaped hardware, satin ribbons, little cloud puffs, antenna charms', materials: 'satin, soft tulle, pearl', own: 'peach, lilac and rose gold', prop: 'a mini retro radio hanging from the belt' },
  earth: { ja: '神殿の', motif: 'the secret society temple: gold geometric embroidery, sun-disc emblems, candle-light tones', materials: 'heavy wool, velvet, brushed gold', own: 'black, ivory and gold', prop: 'a small lantern charm' },
  mars: { ja: 'ネオンの', motif: 'a neon cinema city: reflective piping, film-strip trims, a ticket stub pin', materials: 'patent leather, reflective nylon, mesh', own: 'crimson, black and cyan', prop: 'a mini popcorn bucket keychain' },
  jupiter: { ja: '森の', motif: 'forest and sky adventure: leaf embroidery, propeller pins, aviator details, firefly lights', materials: 'suede, waxed cotton, wood beads', own: 'forest green, cream and gold', prop: 'a tiny propeller cap' },
  saturn: { ja: 'レコードの', motif: 'a pastel record world: vinyl-record discs as buttons and badges, ring shapes, rainbow sheen', materials: 'vinyl, holographic film, soft knit', own: 'pink, mint and lavender', prop: 'a record-shaped bag' },
  uranus: { ja: 'ポップな', motif: 'a pop fashion street: candy colours, balloon charms, heart and star patches', materials: 'glossy PVC, faux fur, denim', own: 'candy pink, sky blue and lemon', prop: 'a small bunch of balloons' },
  pluto: { ja: '雪夜の', motif: 'a snowy night library worn, not shown: book-shaped charms, snowflake knit patterns, a tiny lantern charm on the belt', materials: 'chunky knit, tweed, leather', own: 'indigo, snow white and lamp orange', prop: 'a book-shaped pouch' },
  neptune: { ja: '深海の', motif: 'a magical deep sea (not scary): shell and coral shapes, bubble-shaped buttons, fin- and wave-shaped trims, a small soft-white jellyfish charm', materials: 'matte technical nylon, frosted acrylic beads, soft knit, brushed silver', own: 'deep blue, sand and coral', prop: 'a little jellyfish lantern' },
};

/** the v2 archetypes of every planet (ids `<planet>-v2-<template>`), in the template order */
export const GACHA_V2_PLANETS: readonly GachaPlanet[] = Object.entries(PLANET_FLAVOURS).map(([id, f]) => ({
  id,
  ja: id,
  desc: '',
  archetypes: GACHA_TEMPLATES.map(
    (t): GachaArchetype => ({ id: `${id}-v2-${t.id}`, ja: `${f.ja}${t.ja}`, tone: t.tone, desc: t.desc, key: 'green' }),
  ),
}));

export const isV2Archetype = (id: string): boolean => /-v2-/.test(id);
export function v2Parts(id: string): { planet: string; template: GachaTemplate; flavour: PlanetFlavour } | undefined {
  const m = /^([a-z]+)-v2-([a-z]+)$/.exec(id);
  if (!m) return undefined;
  const template = GACHA_TEMPLATES.find((t) => t.id === m[2]);
  const flavour = PLANET_FLAVOURS[m[1]];
  return template && flavour ? { planet: m[1], template, flavour } : undefined;
}

/** the 8 of a v2 pull on a planet */
export function gachaV2ArchetypesOf(planet: string): GachaArchetype[] {
  const p = GACHA_V2_PLANETS.find((x) => x.id === planet);
  if (!p) throw new Error(`unknown planet ${planet}`);
  return [...p.archetypes];
}

/** the lean of a pull: the member's choice, else the private guess, else mix */
export function leanOf(chosen: LookLean | undefined, guess: 'masc' | 'fem' | 'neutral' | null | undefined): LookLean {
  if (chosen) return chosen;
  return guess === 'masc' ? 'cool' : guess === 'fem' ? 'cute' : 'mix';
}

// --- the palette builder --------------------------------------------------------------------------------------------

export interface GachaPaletteDesign {
  key: string;
  base: string;
  second: string;
  metal: string;
  /** one line for the prompt */
  line: string;
}

function hsl(hex: string): { h: number; s: number; l: number } {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return { h, s, l };
}

const WARM_BASES = ['warm cream', 'camel', 'espresso brown', 'oatmeal'];
const COOL_BASES = ['off-white', 'charcoal grey', 'deep navy', 'soft stone grey'];
/** blue keys (round 2): warm or neutral bases only, so blue stays the one accent */
const BLUE_BASES = ['warm sand', 'cream', 'camel', 'oatmeal'];
/** the second colour, picked from the key's hue: a muted partner that suits it */
function secondFor(h: number, s: number): string {
  if (s < 0.12) return 'a soft muted teal';
  if (h < 20 || h >= 330) return 'a dusty navy';
  if (h < 50) return 'a deep teal';
  if (h < 75) return 'a muted lavender';
  if (h < 160) return 'a warm terracotta';
  if (h < 200) return 'a soft coral';
  if (h < 250) return 'a pale butter yellow';
  if (h < 300) return 'a dusty mint';
  return 'a sage green';
}

/**
 * The chosen colour as the KEY accent in a stylist's palette (client 2026-12-08: never a one-colour outfit). `variant`
 * rotates the neutral base so the eight looks are not all on the same base.
 */
export function gachaPaletteOf(colourId: string, keyOn: string, variant: number, planetOwn: string): GachaPaletteDesign {
  const c = GACHA_PALETTE.find((x) => x.id === colourId);
  if (!c || !c.hex || !c.words) {
    const line = `Colour design: the planet's own palette (${planetOwn}), used like a stylist would — one colour leads, the others support; mixed materials, never head-to-toe one colour.`;
    return { key: planetOwn, base: '', second: '', metal: '', line };
  }
  const { h, s, l } = hsl(c.hex);
  const warm = s >= 0.12 && (h < 75 || h >= 300);
  const k = ((variant % 4) + 4) % 4;
  let base = (warm ? WARM_BASES : COOL_BASES)[k];
  // white and black keys get a contrasting base
  if (s < 0.12 && l > 0.85) base = ['charcoal grey', 'deep navy', 'camel', 'black'][k];
  if (s < 0.12 && l < 0.2) base = ['ivory', 'stone grey', 'camel', 'off-white'][k];
  // a blue key on a cool base reads as one colour (sample reviews 2026-12-08): blue keys always sit on a warm neutral
  const blue = s >= 0.12 && h >= 190 && h < 265;
  if (blue) base = BLUE_BASES[k];
  const second = secondFor(h, s);
  const metal = warm || (s < 0.12 && l < 0.2) ? 'gold' : 'silver';
  const line =
    `Colour (a stylist's palette, NEVER head-to-toe one colour): KEY colour ${c.words} (${c.hex}) on ${keyOn}, about a third of the outfit; ` +
    `a ${base} base for the rest; ${second} as a small clear second colour; ${metal} trims; mixed textures. ` +
    `The key colour ONLY there (plus one tiny accessory at most), no glow or iridescence in it, no other ${blue ? 'blue, navy or violet' : 'shade of it'} elsewhere; ` +
    `the planet shows in shapes and materials, never as extra colour.`;
  return { key: c.words, base, second, metal, line };
}
