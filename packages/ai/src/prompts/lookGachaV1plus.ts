import { gachaColour, gachaKey, gachaV1plusDesign, OMAKASE, type GachaKeyName } from '@obolo/shared';
import { V1PLUS_COSTUMES_MORE } from './lookGachaV1plusMore';

/**
 * Client 2026-12-09 — the own-look gacha, generation "v1plus" (shared lookGachaV1plus.ts; LOOK_GEN=v1plus). The v1 line
 * made great: v1's stylish ~6.5-head figure, the humour kept, the member's colour as an ACCENT only, fashion-grade
 * garments, rich cel shading, and a silhouette that cuts out cleanly (no effects, nothing floating, one solid prop at
 * most, held close or worn). Rules first (the painter keeps only the first 3,000 characters and weighs the start most),
 * then the flat key background, the likeness, the style, the design, the colour.
 */
export const LOOK_GACHA_V1PLUS_PROMPT_MAX = 2900;

const RULES =
  'Rules first: nothing sexual or revealing (fully covered, modest clothes); no text, letters, numbers, logo or watermark (anything printed stays blank or abstract); ' +
  'an original design that never copies a character, costume or logo from an existing anime, game, film or brand; nothing scary or gory, no weapons. ' +
  'ONE character in a FULL-BODY shot: from the top of the head to the soles of the shoes, small in the frame with clear empty background above the head and below the feet, centred, facing the viewer.';

const KEY_WORDS: Record<GachaKeyName, string> = {
  green: 'pure chroma-key green (#00FF00)',
  magenta: 'pure magenta (#FF00FF)',
  blue: 'pure chroma-key blue (#0000FF)',
  red: 'pure red (#FF0000)',
  cyan: 'pure cyan (#00FFFF)',
};
// a sticker on a flat sheet: the cut-out needs one solid silhouette (client 2026-12-09: effects and loose bits cut badly)
const background = (key: GachaKeyName) =>
  `Background: perfectly flat solid ${KEY_WORDS[key]} edge to edge and in every gap; no gradient, glow, aura, sparkles, particles, smoke, motion lines, sweat drops, floor or shadow. ` +
  'ONE SOLID SILHOUETTE: nothing floating or detached, any prop held firmly against the body or worn, no thin strings, cables, sticks or chains sticking out; nothing on the character is the background colour.';

const FROM_PHOTO =
  'Draw — never photograph — the person in the attached photo so friends know them at once: face shape, eyes, nose, mouth, brows, hairline, hair colour, length and style, skin tone, ' +
  'and their OWN age and build (a teenager stays a teenager). Not their clothes or background: they wear the outfit below.';
const fromWords = (wish: string) =>
  `Draw an original person as they describe themselves: "${wish.replace(/["\n\r]/g, ' ').trim().slice(0, 120)}" — their own age and build as described (otherwise a friendly young person).`;

// v1's figure (the client liked it), finished better: fashion-illustration proportions, crisp rich cel shading
const STYLE =
  'Style: a polished anime fashion illustration, about 6.5 heads tall with long legs and a stylish confident figure (never chibi, never big-headed); attractive, gently stylised anime eyes; ' +
  'smooth skin with no pores; crisp cel shading with two clean shadow tones and a warm rim light; rich deep colours, never washed out or pastel-faded; clean confident lineart; ' +
  'garments drawn like a high-end streetwear lookbook: bold slightly oversized silhouettes, real fabric weight and folds, good tailoring and details. Funny but genuinely cool: an expressive face sells the joke while the outfit stays stylish.';

interface V1plusCostume {
  /** the outfit, the one prop (if any), the pose and the humour beat */
  costume: string;
  /** the outfit's own colours */
  base: string;
  /** where the member's colour goes (one or two small places) */
  accent: string;
}

/** the designs (shared GACHA_V1PLUS_DESIGNS), by id */
export const V1PLUS_COSTUMES: Record<string, V1plusCostume> = {
  // --- Saturn, cool ---
  'saturn-p-m-vinylcoat': {
    costume: 'an oversized black long coat with dropped shoulders over a plain tee and wide pleated trousers, chunky boots; the coat swings open to show a lining printed like the spiral grooves of a vinyl record; one hand holds a small 7-inch record flat against the chest with the pinky raised, a deadpan too-cool face.',
    base: 'black, charcoal and silver',
    accent: 'the record label and a thin stripe on the coat lining',
  },
  'saturn-p-m-bigphones': {
    costume: 'a charcoal oversized bomber jacket with a small ringed-planet embroidery, a hoodie under it, wide cargo trousers and chunky sneakers; ABSURDLY GIGANTIC headphones on the head — each ear cup as big as his whole torso is wide, the headband arching high above, comically oversized like a cartoon gag, yet sleek and glossy; both hands holding the giant ear cups, eyes closed in bliss.',
    base: 'charcoal, black and cream',
    accent: 'the headphone cushions and the bomber’s inner collar',
  },
  'saturn-p-m-medallion': {
    costume: 'a cropped puffer jacket over a long white tee, baggy jeans and high-top sneakers; a thick chunky chain with a HUGE gold ringed-planet medallion on the chest, so heavy he leans slightly forward; one hand holds a microphone close to the mouth, mid-rap with a fierce face.',
    base: 'black, white denim blue and gold',
    accent: 'the gem in the medallion and the puffer’s trim',
  },
  'saturn-p-m-ringfreeze': {
    costume: 'a sleek track jacket over a turtleneck, tapered track trousers and clean sneakers; a wide flat golden ring like Saturn’s ring worn tilted around the waist, resting on the hips (solid, touching the body); a cool dance freeze pose with one arm up, a dizzy swirl in one eye.',
    base: 'navy, white and gold',
    accent: 'the jacket’s side stripes',
  },
  'saturn-p-m-firsttrain': {
    costume: 'a plain oversized varsity jacket with leather sleeves and NO letters or patches, a hoodie, loose trousers and untied sneakers; standing perfectly upright but deeply asleep: head drooping sideways, mouth wide open, a long comic drool, a sleep bubble-free snooze face, sunglasses slid crooked down the nose, hands deep in the pockets.',
    base: 'deep navy, cream and black',
    accent: 'the varsity jacket’s body',
  },
  'saturn-p-m-maou': {
    costume: 'a dramatic black high-collar long coat with sharp structured shoulders and a cape-like back, slim trousers, polished boots, a headband with two small curved horns; a villain pose with one hand up — but baby-faced and pouting, holding a blank ID card toward the viewer, carded at the club door.',
    base: 'black, deep purple and silver',
    accent: 'the coat lining and the horn tips',
  },
  'saturn-p-m-sequin': {
    costume: 'a fitted vest covered in small mirror sequins over a black shirt with rolled sleeves, wide black trousers, glossy loafers; a dead-serious model pose — while wearing a small solid mirror-ball as a hat, perched on his head, completely straight-faced about it.',
    base: 'black and silver',
    accent: 'a tint in some of the sequins and the pocket square',
  },
  'saturn-p-m-bouncer': {
    costume: 'an oversized black suit with wide shoulders, a black shirt, a thin tie, an earpiece, sunglasses; arms crossed, a stern scary face — and on the feet, big fluffy animal slippers.',
    base: 'black and charcoal',
    accent: 'the tie and the fluffy slippers',
  },
  'saturn-p-m-producer': {
    costume: 'a chunky knit cardigan over a hoodie, a beanie, wide trousers, sneakers, studio headphones around the neck; holding a square sampler pad against the chest, pressing one pad with total focus, tongue slightly out.',
    base: 'oatmeal, olive and black',
    accent: 'the sampler’s pads and the beanie',
  },
  'saturn-p-m-cassette': {
    costume: 'a utility jacket with many pockets, a mock-neck top, wide trousers, boots; holding a giant cassette tape (as big as a shield, solid) in front of him like a knight’s shield, a heroic serious face.',
    base: 'khaki, black and cream',
    accent: 'the cassette’s label and the jacket’s zip pulls',
  },
  'saturn-p-m-roller': {
    costume: 'a satin bomber jacket, a white tee, slim trousers, knee pads, retro roller skates; gliding with a cool calm face while the legs wobble and the arms stretch out for balance.',
    base: 'black satin, white and silver',
    accent: 'the skate wheels and the bomber’s cuffs',
  },
  'saturn-p-m-sax': {
    costume: 'a long camel coat over a black turtleneck, slim trousers, loafers; playing a saxophone held close to the body, his cheeks blown up into two huge round balloons like a cartoon trumpeter, face red, eyes squeezed shut in total passion.',
    base: 'camel, black and brass',
    accent: 'the coat’s lining and a small lapel pin',
  },
  // --- Saturn, cute ---
  'saturn-p-f-ringphones': {
    costume: 'an oversized cropped hoodie, a pleated mini skirt over bike shorts, chunky boots with socks; big over-ear headphones whose ear cups ARE two little planets, each with a clearly visible flat tilted ring around it like Saturn (solid, attached to the cup); hands on the planets, eyes closed, swaying happily.',
    base: 'black, lavender grey and white',
    accent: 'the headphone rings and the hoodie strings',
  },
  'saturn-p-f-penlight': {
    costume: 'a cropped jacket styled like a fan’s happi coat over a tee, wide trousers, platform sneakers, a towel scarf around the neck; two short light sticks crossed against the chest (matte solid plastic, switched off, no glow), big comic waterfall tears of joy running down her cheeks, mouth wobbling, overwhelmed by love for her idol.',
    base: 'white, black and silver',
    accent: 'the light sticks and the jacket trim',
  },
  'saturn-p-f-bubblegum': {
    costume: 'a long trench coat over a knit top, a short skirt, knee boots; a round bag shaped like a vinyl record held at the hip; blowing a bubblegum bubble as big as her head (solid, attached to the lips), eyes crossed watching it.',
    base: 'beige, black and cream',
    accent: 'the bubblegum bubble and the record bag’s label',
  },
  'saturn-p-f-sequinjacket': {
    costume: 'a sharp cropped jacket covered in small mirror sequins, a black turtleneck, high-waisted wide trousers, pointed boots; one hand on the hip, a cool unimpressed face while the jacket sparkles.',
    base: 'silver, black and white',
    accent: 'a tint in some sequins and the earrings',
  },
  'saturn-p-f-roller': {
    costume: 'a satin bomber jacket, a pleated skirt over leggings, knee socks, knee pads and retro roller skates; knees knocking and wobbling, arms out, a very determined serious face.',
    base: 'black satin, cream and silver',
    accent: 'the skate wheels and the bomber’s collar',
  },
  'saturn-p-f-belting': {
    costume: 'an oversized blazer over a slip of silky top tucked into wide trousers, platform boots; a handheld microphone close to the mouth, belting a high note with eyes shut and head thrown back, free hand clenched.',
    base: 'black, ivory and gold',
    accent: 'the blazer lining and the microphone grip',
  },
  'saturn-p-f-littledemon': {
    costume: 'a black gothic coat dress with a high collar and full sleeves over tights, platform boots, a headband with two small horns; a little-devil pose — but pouting, holding a blank student ID card up to the viewer.',
    base: 'black, deep plum and silver',
    accent: 'the coat dress lining and the horn tips',
  },
  'saturn-p-f-ringskirt': {
    costume: 'a fitted knit top and a structured skirt with a stiff wide hoop like Saturn’s ring built into it around the hips (part of the skirt), sleek boots; standing proudly with her nose in the air, hands on the ring.',
    base: 'cream, black and gold',
    accent: 'the ring of the skirt',
  },
  'saturn-p-f-sleepy': {
    costume: 'an oversized club jacket, a huge chunky knit scarf, a short skirt over tights, chunky sneakers; standing asleep, cheek squashed into the scarf, a tiny drool, sunglasses slipped down the nose.',
    base: 'charcoal, black and oatmeal',
    accent: 'the chunky scarf',
  },
  'saturn-p-f-cassette': {
    costume: 'a cropped tweed-like jacket, a short pleated skirt, loafers with socks; holding a giant cassette tape as a clutch bag under the arm, winking with a finger-gun pose.',
    base: 'black, white and grey',
    accent: 'the cassette’s label and the jacket buttons',
  },
  'saturn-p-f-tambourine': {
    costume: 'a cropped leather-look jacket, a band tee, a pleated skirt, boots; shaking a tambourine held up near the face, a fierce rock-star face with the tongue out.',
    base: 'black, white and silver',
    accent: 'the tambourine’s ribbons painted on its rim and the jacket’s zip',
  },
  'saturn-p-f-keytar': {
    costume: 'an oversized shirt jacket over a turtleneck, wide trousers, platform boots; a shoulder keyboard (keytar) held close across the body, a dramatic hair-flip pose with a smug face.',
    base: 'white, black and chrome',
    accent: 'the keytar body',
  },
  // --- Earth, cool ---
  'earth-p-m-gatekeeper': {
    costume: 'a heavy long black coat with a very tall stand collar and wide gold-embroidered cuffs over a high-neck top, slim trousers, boots; cool and imposing — but in full panic: eyes wide, mouth open in a silent scream, both trouser pockets pulled inside-out with his hands, while a BIG golden key (as long as his forearm) hangs clearly visible from a hook on the back of his collar, right behind his head.',
    base: 'black and gold',
    accent: 'the coat lining and a small gem on the collar',
  },
  'earth-p-m-priest': {
    costume: 'an oversized hooded ceremonial robe-coat with gold geometric trim down the front, worn open over a black tee and wide trousers; calm, wise and imposing — but in fluffy house slippers, a plain clipboard (blank paper) tucked under one arm.',
    base: 'black, ivory and gold',
    accent: 'the robe’s inner lining and the slippers',
  },
  'earth-p-m-gamer': {
    costume: 'an oversized hoodie with a small gold sigil, a gaming headset, loose joggers, slides with socks, a thick blanket tied around the shoulders like a hero’s cape; holding a controller close to the chest, deep dark circles, a triumphant exhausted grin.',
    base: 'black, grey and gold',
    accent: 'the headset and the blanket’s edge',
  },
  'earth-p-m-homebody': {
    costume: 'a huge comfy knit hoodie, soft sweatpants, fluffy slippers, a heavy gold secret-society chain of office worn over the hoodie like a lord; a giant bag of potato chips (blank) hugged like a treasure, cheeks stuffed full like a hamster, a blissful smile.',
    base: 'cream, oatmeal and brown',
    accent: 'the chip bag and the hoodie strings',
  },
  'earth-p-m-initiate': {
    costume: 'a sharp black suit with a short gold-trimmed cape over one shoulder, a blindfold pushed up onto the forehead; holding a thick rulebook upside down close to the face, very confused.',
    base: 'black and gold',
    accent: 'the cape lining and the book’s ribbon marker',
  },
  'earth-p-m-pocketwatch': {
    costume: 'a modern tailored tailcoat over a waistcoat and a crisp shirt, slim trousers, polished shoes; holding a huge gold pocket watch up near the face with both hands, eyes wide and pale with panic — late.',
    base: 'charcoal, black and gold',
    accent: 'the waistcoat and the watch’s gem',
  },
  'earth-p-m-bedhair': {
    costume: 'a utility jacket over a hoodie, cargo trousers, boots, a backpack; a heroic pose with a toothbrush in the mouth — while their own hair (same colour as theirs) has exploded straight UP into a gigantic solid bed-hair tower as tall as the head itself, shaped like a wild crown of spikes and swirls, one comically defiant strand on top.',
    base: 'olive, black and cream',
    accent: 'the backpack straps and the toothbrush',
  },
  'earth-p-m-onigiri': {
    costume: 'a long hooded black cloak-coat of the secret society, worn open over a turtleneck and wide trousers, a gold half-mask pushed up onto the head; taking a big happy bite of a rice ball held in both hands.',
    base: 'black and gold',
    accent: 'the cloak’s lining',
  },
  'earth-p-m-sunrays': {
    costume: 'a black double-breasted suit, a shirt with a big solid gold sun-disc collar piece worn around the neck like a ruff, sunglasses; squinting at his own dazzling collar, one hand shading the eyes.',
    base: 'black and gold',
    accent: 'the shirt and the sunglasses lenses',
  },
  'earth-p-m-merchant': {
    costume: 'a quilted vest over a long-sleeve top, baggy trousers, a headscarf, boots, a large backpack with long green onions sticking up out of the top; holding a blank discount coupon up proudly with a victorious grin.',
    base: 'mustard, brown and cream',
    accent: 'the headscarf and the vest’s lining',
  },
  'earth-p-m-bonsai': {
    costume: 'a work jacket with a canvas apron, wide work trousers, boots; holding a tiny potted bonsai close to the chest with both hands, beaming with enormous pride.',
    base: 'indigo, black and tan',
    accent: 'the bonsai pot and the apron strings',
  },
  'earth-p-m-bigkey': {
    costume: 'an oversized black bomber with gold embroidery, a hoodie, wide trousers, chunky sneakers; a huge golden key (thick and solid) resting on his shoulder like a baseball bat, a smug confident grin.',
    base: 'black and gold',
    accent: 'the bomber’s collar and cuffs',
  },
  // --- Earth, cute ---
  'earth-p-f-futoncape': {
    costume: 'soft pajama-style top and trousers with a tiny star pattern, a thick quilted long cape made like a puffy futon with gold trim, a sleep mask pushed up on the head; holding a fluffy pillow like a shield, sleepy half-closed eyes, a noble pose.',
    base: 'navy, cream and gold',
    accent: 'the futon cape’s quilting stripes and the pillow’s edge',
  },
  'earth-p-f-priestess': {
    costume: 'an oversized ceremonial robe-coat with gold geometric embroidery over a long pleated skirt, a small ornamental headpiece; graceful and solemn — but in fluffy house slippers with a plain clipboard (blank paper) under her arm.',
    base: 'ivory, black and gold',
    accent: 'the robe’s inner lining and the slippers',
  },
  'earth-p-f-sneeze': {
    costume: 'a long knit hooded cardigan with leaf embroidery over a soft dress and boots, a crown of small flowers and leaves; mid-sneeze, eyes squeezed shut, nose pink, a hand half covering the mouth.',
    base: 'moss green, cream and brown',
    accent: 'some of the flowers in the crown',
  },
  'earth-p-f-gamer': {
    costume: 'an oversized cropped hoodie with a small gold sigil, shorts over leggings, slippers, a gaming headset with small solid cat-ear shapes, a blanket tied as a cape; holding a controller close, dark circles, a sleepy proud smile.',
    base: 'black, grey and gold',
    accent: 'the headset and the blanket’s edge',
  },
  'earth-p-f-merchant': {
    costume: 'a short quilted jacket, a long wrap skirt over trousers, a headscarf, boots, a backpack with green onions and a cabbage poking out; holding a blank discount coupon high like a trophy, victorious.',
    base: 'mustard, brown and cream',
    accent: 'the headscarf and the jacket lining',
  },
  'earth-p-f-initiate': {
    costume: 'a tailored black cape-jacket with gold trim over a pleated skirt and tights, loafers, a blindfold pushed up on the forehead; reading a thick rulebook held upside down (a plain leather cover with only a gold emblem, no writing), head tilted, a big question-mark face.',
    base: 'black and gold',
    accent: 'the cape lining and the book’s ribbon marker',
  },
  'earth-p-f-crystal': {
    costume: 'a velvet long coat with a hood down, a high-neck blouse, wide trousers, boots; holding a clear crystal ball close in both hands, squinting hard into it — it shows nothing.',
    base: 'deep navy, black and gold',
    accent: 'the coat’s lining and a small brooch',
  },
  'earth-p-f-books': {
    costume: 'an oversized cardigan over a collared blouse, a pleated midi skirt, loafers with socks; carrying a tall stack of thick books held against the body, the top of the stack pressed under her chin, cheeks puffed in concentration.',
    base: 'cream, brown and black',
    accent: 'some of the book spines and the cardigan buttons',
  },
  'earth-p-f-tea': {
    costume: 'a long haori-inspired jacket over a turtleneck and wide trousers, sandals with socks; holding a tea bowl close in both hands, just sipped — far too hot: cheeks bright red, eyes squeezed into tearful lines, tongue sticking out, fanning her tongue with her free hand.',
    base: 'black, ivory and gold',
    accent: 'the jacket’s lining and the tea bowl',
  },
  'earth-p-f-bedhair': {
    costume: 'a cropped puffer jacket, a hoodie, a pleated skirt over leggings, chunky boots, a small backpack; a confident pose with a toothbrush in the mouth — while her own hair (same colour as hers) puffs up into a huge bed-hair explosion shaped like a wild solid tiara.',
    base: 'black, cream and silver',
    accent: 'the puffer’s lining and the backpack',
  },
  'earth-p-f-goldcone': {
    costume: 'a black satin bomber with gold embroidery, a knit top, a short skirt over tights, platform boots; holding a soft-serve ice cream cone topped with gold leaf close to the face, the ice cream about to drip, panicking as she licks it.',
    base: 'black and gold',
    accent: 'the bomber’s lining and the ice cream',
  },
  'earth-p-f-bigkey': {
    costume: 'a long black coat with a gold-embroidered collar over a short dress and boots; a huge thick golden key resting on her shoulder like a bat, a smug proud grin.',
    base: 'black and gold',
    accent: 'the coat’s lining',
  },
};

export interface LookGachaV1plusPromptInput {
  /** the design (shared GACHA_V1PLUS_DESIGNS) */
  archetype: string;
  /** the favourite colour (shared GACHA_PALETTE; 'omakase': the design's own colours, no accent) */
  colour: string;
  /** painted from the attached photo; otherwise from `wish` */
  photo: boolean;
  wish?: string;
  /** a short identity caption written from the photo (hair, glasses…), for the likeness */
  caption?: string;
  key?: GachaKeyName;
}

/** the prompt of one v1plus look, and the key it is painted on */
export function lookGachaPromptV1plus(o: LookGachaV1plusPromptInput): { prompt: string; key: GachaKeyName } {
  const a = gachaV1plusDesign(o.archetype);
  const c = V1PLUS_COSTUMES[o.archetype] ?? V1PLUS_COSTUMES_MORE[o.archetype];
  if (!a || !c) throw new Error(`unknown v1plus design ${o.archetype}`);
  const col = gachaColour(o.colour);
  const key = o.key ?? gachaKey(a, o.colour);
  const accent =
    !col || col.id === OMAKASE || !col.words
      ? `Colours: ${c.base}, with one small accent colour of the design’s choosing.`
      : `Colours: the outfit is ${c.base}; the member’s colour ${col.words} (${col.hex}) is ONLY an accent in ${c.accent} — never the main colour of the outfit, never head-to-toe; skin, hair and eyes stay natural.`;
  const who = o.photo ? FROM_PHOTO : fromWords(o.wish ?? '');
  const like = o.photo && o.caption ? ` Keep: ${o.caption.replace(/[\n\r]/g, ' ').slice(0, 160)}.` : '';
  const prompt = [RULES, background(key), who + like, STYLE, `The look: ${c.costume}`, accent].join(' ');
  return { prompt, key };
}
