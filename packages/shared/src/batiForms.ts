import { GACHA_PALETTE, GACHA_PLANETS } from './lookGachaData';

/**
 * Client 2026-12-01 (prototype design/look-lab/bati-forms.json, design/refs/2026-12-01-bati-gacha/): a {bati} is born as
 * a "food gacha". The favourite food is asked exactly as before; the chosen egg cracks over the Moon water bowl, four
 * orbs of light rise, and four DIFFERENT forms born from that food come out of them — the member taps one and that is
 * {bati}. Each form is the food itself × one creature shape (about 2–2.5 heads, cute, a bit funny, nothing scary).
 *
 * The shapes are a fixed list (BATI_SHAPES): the language model picks four different ones that fit the food and writes a
 * short funny name for each (packages/ai decideBatiForms); without a model, or with a bad answer, four are picked by the
 * food's hash (batiShapesByHash) and named by the shape's pattern. Common foods have hand-made presets
 * (BATI_PRESET_FORMS: the 16 forms of the prototype), whose prompts are used as they are.
 */
/** the flat key colours a form is painted on (apps/api media/keying.ts KEY_WORDS; M-R370) */
export const BATI_FORM_KEYS = ['blue', 'green', 'magenta', 'cyan', 'red'] as const;
export type BatiFormKey = (typeof BATI_FORM_KEYS)[number];

/** how many forms one birth offers */
export const BATI_BIRTH_FORMS = 4;

export interface BatiShape {
  id: string;
  /** the shape's Japanese label (for the model's list) */
  ja: string;
  /** a name made from the food when the model names nothing ({food} = the food's name) */
  name: string;
  /** the English shape words of the painting (the food becomes the body of this) */
  en: string;
}

/**
 * The ~20 creature shape types (client 2026-12-01). Every one reads cute at 2–2.5 heads; a shape that holds something
 * holds a spoon or the food, never a weapon.
 */
export const BATI_SHAPES: readonly BatiShape[] = [
  { id: 'dragon', ja: 'ドラゴン', name: '{food}ドラゴン', en: 'a small chubby baby dragon with two tiny stubby wings and a short round tail, puffing a little curl of steam instead of fire' },
  { id: 'bear', ja: 'くま', name: '{food}ぐま', en: 'a round little bear cub with small round ears, standing proudly' },
  { id: 'cat', ja: 'ねこ', name: '{food}ねこ', en: 'a little cat with pointed ears and a curled tail' },
  { id: 'penguin', ja: 'ペンギン', name: '{food}ペンギン', en: 'clearly a PENGUIN (not a chick, not a duck): flat flippers at its sides, a small orange beak, orange webbed feet, waddling' },
  { id: 'fairy', ja: '妖精', name: '{food}の妖精', en: 'a tiny fairy with translucent warm wings and a puffy dress, holding a big shiny spoon like a magic wand' },
  { id: 'ghost', ja: 'おばけ', name: '{food}おばけ', en: 'a soft round friendly little ghost with a wavy skirt-like bottom, two little floating arms and rosy cheeks, a proud "boo!" face that is not scary at all' },
  { id: 'slime', ja: 'スライム', name: 'ぷるぷる{food}スライム', en: 'a jiggly round blob creature, wider at the bottom, with two tiny nub arms, wobbling happily' },
  { id: 'knight', ja: '騎士', name: '{food}の騎士', en: 'a tiny brave knight in rounded armour, a round cookie shield and a little silver spoon held up like a sword' },
  { id: 'turtle', ja: 'かめ', name: '{food}がめ', en: 'a small turtle with a big round shell, slow and proud' },
  { id: 'chick', ja: 'ひよこ', name: '{food}ひよこ', en: 'a round fluffy baby chick with tiny wings, half out of its shell' },
  { id: 'rabbit', ja: 'うさぎ', name: '{food}うさぎ', en: 'a little rabbit with long floppy ears and a round fluffy tail, hopping' },
  { id: 'ryu', ja: '龍', name: 'ずるずる{food}龍', en: 'a cute long Eastern-style dragon with little whiskers and small soft antlers, coiled playfully' },
  { id: 'sparrow', ja: 'すずめ', name: 'まんまる{food}すずめ', en: 'a puffed-up round sparrow with tiny wings and short legs' },
  { id: 'hedgehog', ja: 'はりねずみ', name: '{food}ハリネズミ', en: 'a round hedgehog whose spines are small soft pieces of the food, offering one with a smile' },
  { id: 'ninja', ja: '忍者', name: 'あつあつ{food}忍者', en: 'a round little ninja with a mask band, hiding badly and giving itself away with rising steam' },
  { id: 'octopus', ja: 'たこ', name: '{food}だこ', en: 'a little octopus with a big round head and short round wiggly legs' },
  { id: 'fox', ja: 'きつね', name: '{food}ぎつね', en: 'a little fox with a big fluffy tail and pointed ears, grinning' },
  { id: 'owl', ja: 'ふくろう', name: '{food}ふくろう', en: 'a round little owl with big round eyes and small ear tufts, looking wise but sleepy' },
  { id: 'dog', ja: 'いぬ', name: '{food}わんこ', en: 'a little puppy with floppy ears, wagging its tail' },
  { id: 'whale', ja: 'くじら', name: '{food}くじら', en: 'a small round whale floating in the air, spouting a little fountain' },
  { id: 'hamster', ja: 'ハムスター', name: 'ほおばり{food}ハムスター', en: 'a round hamster with its cheeks stuffed full, holding a piece of the food' },
];
export const BATI_SHAPE_IDS = BATI_SHAPES.map((s) => s.id);
export const batiShape = (id: string): BatiShape | undefined => BATI_SHAPES.find((s) => s.id === id);

/** one form as the member sees it (Me.bati.forms) — the picture once painted and cut out */
export interface BatiFormView {
  id: string;
  shape: string;
  /** the short funny Japanese name (カレードラゴン) */
  name: string;
  /** a one-line joke about it (the presets'; the model's when it wrote one) */
  line?: string;
  url: string;
}

/** a hand-made form of a common food (its English words are the painting's, as they are) */
export interface BatiPresetForm {
  id: string;
  shape: string;
  name: string;
  line: string;
  en: string;
  /** its own key colour when the food's is in it (the ghost of steam over curry: magenta) */
  key?: BatiFormKey;
}
export interface BatiPresetFood {
  id: string;
  food: string;
  /** the ways it is said (matched after NFKC, kana folded, spaces dropped) */
  names: string[];
  key: BatiFormKey;
  forms: BatiPresetForm[];
}

/** NFKC, katakana → hiragana, spaces and the usual end marks dropped (how a food is matched to a preset) */
export function foldFood(s: string): string {
  return s
    .normalize('NFKC')
    .replace(/[\s。、.,!！?？♪〜~…「」『』"']/gu, '')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .toLowerCase();
}

/** the preset of a food (カレー, プリン, たこ焼き, ラーメン and the ways they are said), or null */
export function batiPresetOf(food: string): BatiPresetFood | null {
  const f = foldFood(food);
  if (!f) return null;
  return BATI_PRESET_FORMS.find((p) => p.names.some((n) => foldFood(n) === f)) ?? null;
}

/** FNV-1a of the folded food (a stable number per food) */
export function foodHash(food: string): number {
  let h = 0x811c9dc5;
  for (const c of foldFood(food)) {
    h ^= c.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** four different shapes for a food, the same every time for the same food (the fallback without a model) */
export function batiShapesByHash(food: string, n = BATI_BIRTH_FORMS, avoid: readonly string[] = []): string[] {
  const pool = BATI_SHAPE_IDS.filter((s) => !avoid.includes(s));
  let x = foodHash(food) || 1;
  const out: string[] = [];
  while (out.length < n && pool.length) {
    // xorshift32
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    out.push(pool.splice(x % pool.length, 1)[0]);
  }
  return out;
}

/** the pattern name of a shape for a food (the food cut to 8 characters so the name stays short) */
export function batiPatternName(shape: string, food: string): string {
  const s = batiShape(shape);
  const f = [...food.trim()].slice(0, 8).join('') || 'ごはん';
  return (s?.name ?? '{food}').replace('{food}', f);
}

/**
 * A form's name as the model wrote it, made safe: Japanese letters (kana, kanji, ー・〜), with a few latin letters or
 * numbers allowed, 2–16 characters; anything else (quotes, a sentence, a URL, an empty answer) → null (the pattern name).
 */
export function cleanBatiFormName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw
    .normalize('NFKC')
    .trim()
    .replace(/^[「『"'【]+|[」』"'】。.!！]+$/gu, '')
    .trim();
  const len = [...s].length;
  if (len < 2 || len > 16) return null;
  if (!/^[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー・〜!?A-Za-z0-9]+$/u.test(s)) return null;
  if (/https?|www|\d{4,}/i.test(s)) return null;
  return s;
}

/** a one-line joke as the model wrote it: Japanese, no markup, at most 32 characters (else none) */
export function cleanBatiFormLine(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const s = raw.normalize('NFKC').trim().replace(/^[「『"']+|[」』"']+$/gu, '').trim();
  if (!s || [...s].length > 32 || /[<>{}\[\]\\/]|https?/i.test(s)) return undefined;
  if (!/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(s)) return undefined;
  return s;
}

/**
 * The 16 hand-made forms of the prototype (design/look-lab/bati-forms.json, client 2026-12-01): their prompts are used
 * directly when the food matches.
 */
export const BATI_PRESET_FORMS: readonly BatiPresetFood[] = [
  {
    id: "curry",
    food: "カレー",
    names: ["カレー", "カレーライス", "ライスカレー", "かれー", "かれーらいす"],
    key: "blue",
    forms: [
      { id: "curry-1", shape: "dragon", name: "カレードラゴン", line: "火をふくつもりが、出てくるのはいいにおいの湯気だけ。", en: "a small chubby baby dragon whose whole body is glossy golden-brown curry roux, its round belly a soft mound of white steamed rice, little potato and carrot chunks as the spikes along its back, two tiny stubby wings, proudly puffing a little curl of fragrant steam from its mouth instead of fire" },
      { id: "curry-2", shape: "bear", name: "カレーマントのごはんぐま", line: "マントが重くて、いつもちょっと前のめり。", en: "a round little bear made of fluffy white steamed rice (the rice grains visible), wearing a flowing cape of glossy golden curry sauce tied at the neck with a round carrot-slice brooch, standing heroically but leaning a little forward under the heavy cape" },
      { id: "curry-3", shape: "fairy", name: "スプーンを持ったカレー妖精", line: "スプーンは魔法の杖じゃなくて、味見用。", en: "a tiny fairy creature with a puffy dress made of golden curry and white rice ruffles, a carrot-shaped hair ornament, translucent warm golden wings, holding up a big shiny silver spoon like a magic wand, sneaking a taste from it" },
      { id: "curry-4", shape: "ghost", name: "湯気のおばけ", line: "おどかすつもりが、みんなのおなかが鳴っちゃう。", key: "magenta", en: "a soft fluffy little ghost made of warm white steam, rising out of a small bowl of curry rice that it wears like a skirt, round rosy cheeks, two little floating arms, a proud 'boo!' face that is not scary at all" },
    ],
  },
  {
    id: "pudding",
    food: "プリン",
    names: ["プリン", "ぷりん", "カスタードプリン", "焼きプリン", "プリンアラモード"],
    key: "green",
    forms: [
      { id: "pudding-1", shape: "penguin", name: "プリンペンギン", line: "ぷるんと歩くので、よくころぶ。", en: "clearly a PENGUIN (not a chick, not a duck): a round penguin made of glossy wobbly custard pudding \u2014 the dark glossy caramel covers its head and its back like a penguin's dark coat, its front belly is pale cream custard like a penguin's white front, flat penguin flippers at its sides, a small orange beak and orange webbed feet, waddling and wobbling as it walks; plain body, no marks or letters on the belly" },
      { id: "pudding-2", shape: "cat", name: "カラメル帽子のねこ", line: "帽子をなめたくて、ずっと上を向いている。", en: "a little cream-coloured cat wearing a small glossy custard pudding as a hat, sweet caramel sauce dripping down the brim, the cat looking upward with its tongue out trying to lick the hat" },
      { id: "pudding-3", shape: "slime", name: "ぷるぷるスライム", line: "なでると、いつまでもぷるぷるしている。", en: "a jiggly blob creature made entirely of glossy custard pudding, shaped like a pudding (wider at the bottom) with a shiny caramel top, a small dollop of whipped cream and a red cherry on its head, two tiny nub arms, wobbling happily" },
      { id: "pudding-4", shape: "knight", name: "プリンの騎士", line: "よろいがぷるぷるで、守れるのは気持ちだけ。", en: "a tiny brave knight whose armour is made of wobbly custard pudding, a caramel-brown pudding helmet with a whipped-cream plume, a round wafer-cookie shield and a little silver spoon held up as a sword, standing proudly while the armour jiggles" },
    ],
  },
  {
    id: "takoyaki",
    food: "たこ焼き",
    names: ["たこ焼き", "たこやき", "タコヤキ", "タコ焼き", "蛸焼き"],
    key: "cyan",
    forms: [
      { id: "takoyaki-1", shape: "octopus", name: "たこ焼きだこ", line: "かつおぶしの髪が、一日じゅう踊っている。", en: "a little octopus whose round head is a golden takoyaki ball with brown sauce and mayonnaise lines, dancing bonito flakes as hair, short pink octopus legs" },
      { id: "takoyaki-2", shape: "hedgehog", name: "つまようじハリネズミ", line: "背中のトゲは、ぜんぶおすそわけ用。", en: "a round hedgehog whose body is a takoyaki ball, its spines made of little toothpicks each holding a tiny takoyaki, offering one with a smile" },
      { id: "takoyaki-3", shape: "ninja", name: "あつあつたこ焼き忍者", line: "かくれても、湯気でバレる。", en: "a round little ninja whose body is a takoyaki ball, a strip of nori seaweed as the ninja mask, green aonori sprinkles, hiding but giving itself away with rising steam" },
      { id: "takoyaki-4", shape: "sparrow", name: "まんまるたこ焼きすずめ", line: "ソースのほっぺが自慢です。", en: "a puffed-up round sparrow whose body is a takoyaki ball, brown sauce cheeks, a mayonnaise zigzag on its chest, tiny bonito-flake feathers" },
    ],
  },
  {
    id: "ramen",
    food: "ラーメン",
    names: ["ラーメン", "らーめん", "拉麺", "中華そば", "醤油ラーメン", "しょうゆラーメン", "とんこつラーメン", "味噌ラーメン", "みそラーメン", "塩ラーメン"],
    key: "magenta",
    forms: [
      { id: "ramen-1", shape: "ryu", name: "ずるずるラーメン龍", line: "長すぎて、しっぽはいつもどんぶりの中。", en: "a cute Eastern-style dragon whose long body is curly ramen noodles, a naruto swirl on its forehead, menma whiskers, its tail still dipped in a bowl" },
      { id: "ramen-2", shape: "cat", name: "なるとほっぺのねこ", line: "ほっぺのうずまきを見ると、目がまわる。", en: "a little cat with naruto fish-cake swirl cheeks, wearing a ramen bowl as a hat with noodles hanging like hair" },
      { id: "ramen-3", shape: "turtle", name: "チャーシューこうらのかめ", line: "こうらがおいしそうで、いつもねらわれている。", en: "a small turtle whose shell is a big slice of chashu pork, a nori sheet as a little cape, slow and proud" },
      { id: "ramen-4", shape: "chick", name: "煮たまごひよこ", line: "半熟なので、いつも半分ねむい。", en: "a chick hatching from a soft-boiled ramen egg (ajitama), the jammy orange yolk as its body, half-asleep eyes" },
    ],
  },
];

/**
 * Client 2026-12-08 (Bati v2, BATI_GEN=v2): a {bati} is still born from the food (the food IS the body), but every form
 * also speaks one shared "moon familiar" design language (2 heads, softly glowing eyes, a tiny crescent rune mark, one
 * small moon-temple accessory) so it plainly belongs to this world. Bati has no gender: the four forms of a birth are four
 * VIBES instead — かわいい / かっこいい / ふしぎ / いたずら — each still lovable.
 */
export const BATI_VIBES = [
  {
    id: 'kawaii',
    ja: 'かわいい',
    en: 'its vibe is CUTE AND CUDDLY: extra round and soft, sparkling big eyes, rosy cheeks, a happy little bounce',
  },
  {
    id: 'kakkoii',
    ja: 'かっこいい',
    en: 'its vibe is COOL AND SLEEK: a confident little smirk, a slightly sharper silhouette (still round and chibi), a small heroic pose',
  },
  {
    id: 'fushigi',
    ja: 'ふしぎ',
    // sample round 1 (2026-12-08): "calm half-lidded eyes" read as sleepy or bored; now dreamy eyes and a knowing smile
    en: 'its vibe is MYSTERIOUS AND DREAMY: floating a little above the ground, big dreamy eyes with tiny stars reflected in them, a soft knowing smile, a gentle glowing aura',
  },
  {
    id: 'itazura',
    ja: 'いたずら',
    en: 'its vibe is PLAYFUL AND MISCHIEVOUS: a cheeky grin, one eye winking, a sneaky tiptoe or hop',
  },
] as const;
export type BatiVibe = (typeof BATI_VIBES)[number]['id'];
export const batiVibe = (id: string) => BATI_VIBES.find((v) => v.id === id);

/** which vibe a shape carries best (earlier = better); shapes not listed fit any */
const VIBE_AFFINITY: Record<BatiVibe, readonly string[]> = {
  kawaii: ['hamster', 'chick', 'slime', 'bear', 'rabbit', 'sparrow', 'penguin', 'dog'],
  kakkoii: ['dragon', 'knight', 'fox', 'ryu', 'ninja', 'owl', 'whale'],
  fushigi: ['ghost', 'fairy', 'whale', 'owl', 'ryu', 'turtle'],
  itazura: ['cat', 'octopus', 'hedgehog', 'ninja', 'fox', 'penguin'],
};

/**
 * One vibe per form, all different: shapes that fit the fewest vibes choose first, each takes the free vibe it fits
 * best — so a birth of four shows かわいい / かっこいい / ふしぎ / いたずら once each, whatever the shapes.
 */
export function assignBatiVibes(shapes: readonly string[]): BatiVibe[] {
  const ids = BATI_VIBES.map((v) => v.id) as BatiVibe[];
  const score = (shape: string, v: BatiVibe) => {
    const i = VIBE_AFFINITY[v].indexOf(shape);
    return i < 0 ? 99 : i;
  };
  const fits = (shape: string) => ids.filter((v) => score(shape, v) < 99).length || 99;
  const order = shapes.map((_, i) => i).sort((a, b) => fits(shapes[a]) - fits(shapes[b]));
  const out: (BatiVibe | undefined)[] = shapes.map(() => undefined);
  const free = new Set(ids);
  for (const i of order) {
    const best = [...free].sort((a, b) => score(shapes[i], a) - score(shapes[i], b))[0];
    if (best) {
      out[i] = best;
      free.delete(best);
    }
  }
  // more than four shapes (never in a birth): the extra ones repeat the list
  return out.map((v, i) => v ?? ids[i % ids.length]);
}

/**
 * client 2026-12-08 (round 2): each vibe's signature accessory, drawn from a pool so a member's four forms and two
 * members never wear the same thing by rote (the かっこいい one was always a navy cape). Small: it decorates the food
 * body, it never covers it.
 */
export const BATI_VIBE_ACCESSORIES: Record<BatiVibe, readonly string[]> = {
  kawaii: [
    'a tiny star-tipped tail',
    'a small soft scarf tied in a bow',
    'a little flower-petal collar',
    'a tiny pom-pom beret',
    'a small ribbon on the top of its head',
    'a little knitted mitten pair',
  ],
  kakkoii: [
    'a short flowing mini cape',
    'a long trailing scarf that waves behind it',
    'a single small shoulder guard and an arm bracer',
    'round adventurer goggles pushed up on its head',
    'a diagonal sash with a small badge',
    'a tiny hooded traveller cloak thrown back',
    'a small belt with a pouch',
    'a pilot scarf and a little flight cap',
  ],
  fushigi: [
    'a slowly orbiting ring of tiny glowing runes and star motes',
    'a small floating lantern that follows it',
    'a little veil of starlight over its head',
    'a few small floating crystal shards circling it',
    'a tiny open spellbook floating beside it',
  ],
  itazura: [
    'a tiny tilted hood',
    'a little crooked crown',
    'a small jester collar with bells',
    'a mask band over its eyes',
    'a tiny backpack stuffed with snacks',
    'a little folded paper hat',
  ],
};

/** a small stable hash (FNV-1a) of a string */
function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * The accessory of each form of one birth: seeded by the member (and the food), so the same birth repaints the same,
 * two members drift apart, and no two forms of a birth share one.
 */
export function batiAccessoriesOf(vibes: readonly BatiVibe[], seed: string): string[] {
  const used = new Set<string>();
  return vibes.map((v, i) => {
    const pool = BATI_VIBE_ACCESSORIES[v] ?? BATI_VIBE_ACCESSORIES.kawaii;
    let k = hash32(`${seed}|${v}|${i}`) % pool.length;
    for (let n = 0; n < pool.length && used.has(pool[k]); n++) k = (k + 1) % pool.length;
    used.add(pool[k]);
    return pool[k];
  });
}

/**
 * client 2026-12-08: the egg chosen on day 2 marks its {bati} as a moon familiar or a sun familiar — one art family,
 * two emblems. The crest must read at phone size (a clear emblem, not a speck).
 */
export const BATI_FAMILIARS = {
  moon: {
    crest: "a clear glowing silver crescent-moon crest emblem (about a quarter of the head's width) on its forehead or chest",
    glow: 'softly glowing silver-blue eyes',
    trim: 'silver and pale moonstone-blue trims with a tiny crescent charm',
    light: 'a soft silver-blue moonlit rim light',
  },
  sun: {
    crest: "a clear glowing golden sun-disc crest emblem with short rays (about a quarter of the head's width) on its forehead or chest",
    glow: 'softly glowing warm amber-gold eyes',
    trim: 'warm gold and sunset-orange trims with a tiny sun charm',
    light: 'a warm golden sunlit rim light',
  },
} as const;
export type BatiFamiliar = keyof typeof BATI_FAMILIARS;

/** round 2: the member's latest look-gacha choice, kept on onboardingJson so the {bati} birth can wear it */
export const BATI_TOUCH_COLOUR_KEY = 'gacha.colour';
export const BATI_TOUCH_PLANET_KEY = 'gacha.planet';
/**
 * the colour accent and planet charm a v2 {bati} wears: the palette's English words for the member's chosen colour
 * (none for おまかせ), the chosen planet's English name
 */
export function batiTouchOf(json: Record<string, unknown> | null | undefined): { accent?: string; planet?: string } {
  const c = GACHA_PALETTE.find((p) => p.id === json?.[BATI_TOUCH_COLOUR_KEY]);
  const p = GACHA_PLANETS.find((q) => q.id === json?.[BATI_TOUCH_PLANET_KEY]);
  return {
    ...(c?.words ? { accent: c.words } : {}),
    ...(p ? { planet: p.id.charAt(0).toUpperCase() + p.id.slice(1) } : {}),
  };
}
