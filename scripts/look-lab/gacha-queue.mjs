#!/usr/bin/env node
/**
 * Look gacha prototype (client 2026-11-30): how should the member's own space look (day 2, from a photo) be made?
 * Writes design/look-lab/gacha-queue.json (painted by .github/workflows/look-lab.yml → scripts/look-lab/run.mjs into
 * design/look-lab/gacha/); scripts/look-lab/gacha-sheets.py cuts them out and lays out the comparison sheets.
 *
 *   node scripts/look-lab/gacha-queue.mjs 1   stage 1: two synthetic sample "member photos" + the style references
 *   node scripts/look-lab/gacha-queue.mjs 2   stage 2: A / B / C from the chosen photos and references (SETUP below)
 *
 *  A 今のやり方: lookPick4Prompt × 4 (3 / 4 / 5 / 6 heads) on the photo, the live model (LOOK_MODEL runware:400@4)
 *  B 見本つき:   photo + one curated style reference per touch (same four touches), on the live model and on Seedream
 *  C ガチャ:     the member's favourite planet → 4 of that planet's archetypes (design/look-lab/archetypes.json)
 *
 *   node scripts/look-lab/gacha-queue.mjs 4   stage 4 (client 2026-11-30, round 2): 8 archetypes a planet + the favourite
 *                                             colour. D: the 36 added archetypes from the boyish photo, each in a different
 *                                             palette colour (SETUP.colours), and お布団の守り神 in 4 colours (SETUP.futon)
 *   node scripts/look-lab/gacha-queue.mjs 5   the model race (client 2026-11-30): design/look-lab/model-race-queue.json —
 *                                             the same pulls (SETUP.race: 4 archetypes, boy photo then girl photo) in
 *                                             the semi-real touch: Seedream 5.0 Pro both, the cheaper candidates one first
 *                                             (pre-screen), timed by scripts/look-lab/model-race.mjs (RACE_MODELS)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const stage = Number(process.argv[2] ?? 2);
const OUT = 'design/look-lab/gacha';
const LIVE = 'runware:400@4'; // FLUX.2 [klein] 4B — LOOK_MODEL default (apps/api config.ts, deploy-api.yml)
const SEEDREAM = 'bytedance:seedream@5.0-pro';
const A = JSON.parse(readFileSync('design/look-lab/archetypes.json', 'utf8'));

/** the choices after stage 1 (looked at by eye): which photo, which reference, the key from the photo (keying chooseKey) */
const SETUP = {
  samples: {
    boy: { photo: 'photo-boy-1', key: 'green' },
    girl: { photo: 'photo-girl-1', key: 'green' },
    // client 2026-11-30: a third synthetic sample, an ordinary man in his 40s (an invented person, painted below)
    man: { photo: 'photo-man-1', key: 'green' },
  },
  refs: ['ref-3h-a', 'ref-4h-a', 'ref-5h-a', 'ref-6h-a'],
  // C (client updates 2026-11-30): the member picks a planet; the gacha makes THAT planet's 4 archetypes. All 9 × 4 = 36
  // from each sample photo
  planets: {
    boy: ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'pluto', 'neptune'],
    girl: ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'pluto', 'neptune'],
  },
  // D (stage 4): the colour each added archetype is painted in — every planet's four in four different colours, all ten
  // palette colours used 3–4 times, so the colour slot is visibly working
  colours: {
    'mercury-flame': 'orange', 'mercury-surf': 'sky', 'mercury-kakigori': 'pink', 'mercury-sunscreen': 'yellow',
    'venus-letter': 'white', 'venus-cloudsinger': 'purple', 'venus-postcard': 'blue', 'venus-petals': 'green',
    'earth-priest': 'black', 'earth-druid': 'red', 'earth-merchant': 'orange', 'earth-bedhair': 'sky',
    'mars-director': 'red', 'mars-projector': 'blue', 'mars-horror': 'yellow', 'mars-camel': 'pink',
    'jupiter-thunder': 'yellow', 'jupiter-spirit': 'green', 'jupiter-bonodori': 'purple', 'jupiter-bugnet': 'orange',
    'saturn-record': 'white', 'saturn-hoops': 'pink', 'saturn-maou': 'black', 'saturn-penlight': 'sky',
    'uranus-rainbow': 'blue', 'uranus-alchemist': 'green', 'uranus-balloonwiz': 'red', 'uranus-paint': 'white',
    'pluto-shh': 'purple', 'pluto-iceknight': 'sky', 'pluto-popup': 'orange', 'pluto-scarf': 'red',
    'neptune-dice': 'black', 'neptune-jelly': 'pink', 'neptune-villager': 'yellow', 'neptune-mimic': 'blue',
  },
  futon: ['red', 'green', 'yellow', 'purple'],
  // the semi-real touch on eight of the added archetypes (one colour each: pink, white, sky, yellow, black, green, red, blue)
  // the semi-real 6-head gacha (client 2026-11-30): two pulls a photo
  gacha6: {
    boy: [
      { 'earth-futon': 'blue', 'earth-gamer': 'red', 'earth-neet': 'yellow', 'earth-priest': 'white' },
      { 'neptune-mermaid': 'pink', 'neptune-angler': 'orange', 'neptune-pirate': 'purple', 'neptune-dice': 'green' },
    ],
    girl: [
      { 'earth-futon': 'pink', 'earth-gamer': 'purple', 'earth-neet': 'sky', 'earth-druid': 'green' },
      { 'mars-kaiju': 'blue', 'mars-villain': 'black', 'mars-horror': 'orange', 'mars-director': 'red' },
    ],
    // the man: one Earth pull (client 2026-12-01: one pull a sample)
    man: [
      { 'earth-futon': 'green', 'earth-gamer': 'black', 'earth-neet': 'pink', 'earth-priest': 'white' },
    ],
  },
  semi: ['mercury-kakigori', 'venus-letter', 'earth-bedhair', 'jupiter-thunder', 'saturn-maou', 'uranus-alchemist', 'pluto-scarf', 'neptune-mimic'],
  // the model race: two cool, two gag, each in one palette colour
  race: { 'earth-futon': 'red', 'neptune-mermaid': 'sky', 'saturn-mirrorball': 'white', 'pluto-overdue': 'purple' },
};
// the candidates (Runware AIR ids that take a reference picture; sizes 3:4, the first the model takes is used)
const SD = [[1248, 1664], [1152, 1536], [960, 1280]];
const FL = [[960, 1280], [768, 1024], [1248, 1664]];
const GG = [[896, 1200], [928, 1152]]; // Nano Banana's own sizes (its 400 lists them: 896x1200 is its 3:4)
const RACE_MODELS = [
  { slug: 'seedream-5-pro', model: SEEDREAM, sizes: SD, maxRefs: 10, pulls: [0, 1], ja: 'Seedream 5.0 Pro' },
  { slug: 'seedream-5-flash', model: 'bytedance:seedream@5.0-flash', sizes: SD, maxRefs: 10, pulls: [0, 1], ja: 'Seedream 5.0 Flash' },
  { slug: 'nano-banana-2-lite', model: 'google:nano-banana@2-lite', sizes: GG, maxRefs: 10, pulls: [0], ja: 'Nano Banana 2 Lite' },
  { slug: 'qwen-image-2-1-turbo', model: 'alibaba:qwen-image@2.1-turbo', sizes: FL, maxRefs: 3, pulls: [0, 1], ja: 'Qwen-Image 2.1 Turbo' },
  { slug: 'flux2-klein-9b', model: 'runware:400@2', sizes: FL, maxRefs: 4, pulls: [0], ja: 'FLUX.2 klein 9B' },
  { slug: 'flux2-klein-4b', model: LIVE, sizes: FL, maxRefs: 4, pulls: [0], ja: 'FLUX.2 klein 4B（今の本番）' },
];

// --- the server's key words (apps/api/src/media/keying.ts KEY_WORDS) and background words (packages/ai images.ts) ---
const KEY_WORDS = {
  green: 'pure chroma-key green (#00FF00)',
  magenta: 'pure magenta (#FF00FF)',
  blue: 'pure chroma-key blue (#0000FF)',
  red: 'pure red (#FF0000)',
  cyan: 'pure cyan (#00FFFF)',
};
const keyedBackground = (key) =>
  `a perfectly flat, solid ${key} background — one single even colour everywhere around it, also in the gaps, with no gradient, no pattern, no floor, no shadow, no light spill and no other objects; nothing on the character is that colour or close to it`;

// --- A: packages/ai/src/prompts/lookSteps.ts lookPick4Prompt, verbatim as of 9a7d8422 (photo: true) ---
const HEADS = [3, 4, 5, 6];
const PICK4_TOUCHES = [
  'a cute 2D anime character with a big head and a small body, clean outlines and bright cel colours — drawn straight on the background: NO white outline, NO white border, NO sticker edge or halo around the body',
  'a Japanese battle-manga style character: bold dynamic ink line art, strong contrast, sharp cel shading with crisp shadows, confident heroic stance, energetic shonen-manga look in full colour',
  'a Japanese anime feature-film character in the most beautifully animated, high-budget "kami-sakuga" style: delicate expressive line art, rich painterly cel shading, luminous eyes and hair highlights, cinematic film lighting',
  'a semi-realistic, mysterious character: realistic anatomy and proportions, refined painterly rendering between anime and realism, subtle moody lighting, an enigmatic calm expression and an air of mystery',
];
const lookPick4Prompt = (i, key) =>
  'Draw, do not photograph: turn the person in the attached photo into a drawn anime character — keep a clear likeness of their face shape, hairstyle, hair colour and the clothes they wear, as they are (do not make them more boyish or more girlish). Never a retouched photo. ' +
  `Style: ${PICK4_TOUCHES[i]}. Body proportions: exactly ${HEADS[i]} heads tall. ` +
  `One single character, full body from head to toe, standing, facing the viewer, centred, on ${keyedBackground(key)}. ` +
  'No outline or border around the figure. No text, no letters, no logo, no watermark. It must not resemble or copy any character from an existing anime, game, film or brand; nothing sexual or revealing; nothing violent.';

const RULES = 'No text, no letters, no logo, no watermark. It must not resemble or copy any character from an existing anime, game, film or brand; nothing sexual or revealing; nothing violent.';

// --- stage 1: the sample photos (synthetic people, never real ones) ---
const PHOTO = {
  man:
    'An ordinary profile photo of an ordinary Japanese man in his mid-40s, short cropped black hair with a little grey at the sides, a roundish friendly face, ' +
    'a light, neatly trimmed goatee, a warm friendly smile, wearing a dark navy business suit, a white shirt and a plain dark blue tie, chest-up, facing the camera, ' +
    'in front of a plain grey concrete wall, soft even daylight, an ordinary phone-camera photo with slight noise, natural skin, not retouched. ' +
    'An ordinary, fictional person — not a model, not a celebrity, not any real person, not resembling anyone famous. No text, no watermark.',
  boy:
    'A casual smartphone selfie photo of an ordinary Japanese teenage boy, about 17 years old, short slightly messy black hair with a natural fringe, ' +
    'wearing a plain navy zip hoodie over a white T-shirt, a relaxed friendly half-smile, holding the phone at arm\'s length, chest-up, ' +
    'in his room at home with soft window daylight, an ordinary phone-camera photo with slight noise, natural skin, not retouched. ' +
    'An ordinary, fictional person — not a model, not a celebrity, not any real person. No text, no watermark.',
  girl:
    'A casual smartphone selfie photo of an ordinary Japanese teenage girl, about 16 years old, shoulder-length soft brown hair with see-through bangs, ' +
    'wearing an oversized beige knit cardigan over a light blue striped shirt, a small happy smile, holding the phone at arm\'s length, chest-up, ' +
    'at a bright café table by a window, an ordinary phone-camera photo with slight noise, natural skin, not retouched. ' +
    'An ordinary, fictional person — not a model, not a celebrity, not any real person. No text, no watermark.',
};

// --- stage 1: one curated style reference per touch (a neutral original character on a flat key) ---
const REF_CHARACTER =
  'an original neutral teenage character (15 to 18 years old, androgynous), medium-length dark grey hair, a plain light grey long-sleeved shirt, plain charcoal trousers and simple dark shoes, no accessories';
const REF_STYLE = [
  `a cute chibi-like 2D anime character exactly 3 heads tall: a big round head, a small body with short limbs, big sparkling eyes, clean even outlines and bright flat cel colours with one soft shadow tone — drawn straight on the background with NO white outline, NO sticker border`,
  `a Japanese battle-manga (shonen) character exactly 4 heads tall: bold dynamic ink line art with varied line weight, strong contrast, sharp two-tone cel shading with crisp black shadows, spiky energetic hair strands, a confident heroic stance with clenched fist`,
  `a Japanese anime feature-film character exactly 5 heads tall, in the most beautifully animated, high-budget "kami-sakuga" style: delicate expressive line art, rich painterly cel shading, luminous detailed eyes, soft glowing hair highlights, cinematic rim light`,
  `a semi-realistic, mysterious character exactly 6 heads tall (realistic anatomy and proportions): refined painterly digital rendering between anime and realism, subtle moody lighting, an enigmatic calm expression, an air of mystery`,
];
const refPrompt = (i) =>
  `A character design style reference sheet picture: ${REF_STYLE[i]}. The character is ${REF_CHARACTER}. ` +
  `One single character, the whole body from head to toe, standing, facing the viewer, centred, on ${keyedBackground(KEY_WORDS.green)}. ` +
  'Original character design. ' +
  RULES;

// --- B: photo + reference ---
const bPrompt = (i, key) =>
  'Draw, do not photograph: turn the person in the FIRST image (a photo) into a drawn character. ' +
  `Match exactly the art style of the SECOND image — its line work, shading, colouring, eyes, rendering and its body proportions (exactly ${HEADS[i]} heads tall). ` +
  'The second image is only a style reference: do not copy its character, face, hair or clothes. ' +
  'From the photo take the hair colour, the hairstyle, the face shape, the clothes they wear and their vibe, as they are (do not make them more boyish or more girlish), so they can see it is them. Never a retouched photo. ' +
  `One single character, full body from head to toe, standing, facing the viewer, centred, on ${keyedBackground(key)}. ` +
  'No outline or border around the figure. ' +
  RULES;

// --- C: archetype gacha ---
const cPrompt = (a, key) => `${A.fromPhoto} The character: ${a.costume} ${A.artDirection} Background: ${keyedBackground(key)}. ${A.rules}`;
/** the key of an archetype: its own, chosen against its costume */
const archKey = (a) => KEY_WORDS[a.key];
// --- D: archetype gacha with the favourite colour (artDirection's colour slot) ---
const PALETTE = Object.fromEntries(A.palette.map((c) => [c.id, c]));
/** the picture's key from the chosen colour (M-R370): the colour's first key the archetype doesn't avoid; おまかせ: its own */
const colourKey = (a, cid) => (cid === 'omakase' ? a.key : PALETTE[cid].keys.find((k) => !(a.avoidKeys ?? []).includes(k)));
// the art direction as the g- / s- / race pictures were painted (before "their own age", 2026-12-01)
const TEEN = A.artDirection.replace(/good-looking and flattering, looking their own age as in the photo \([^)]*\), keeping their facial hair, face shape and build/, 'a good-looking 15 to 20 year old');
const dPrompt = (a, cid, touch = A.artDirection) => {
  const c = PALETTE[cid];
  const art = touch.replace('{colour}', c.words ? `${c.words} (${c.hex})` : a.own).replace('{accents}', a.accents || 'none');
  return `${A.fromPhoto} The character: ${a.costume} ${art} Background: ${keyedBackground(KEY_WORDS[colourKey(a, cid)])}. ${A.rules}`;
};
const ARCH = Object.fromEntries(A.planets.flatMap((p) => p.archetypes.map((a) => [a.id, a])));

const items = [];
const photoPath = (s) => `${OUT}/${SETUP.samples[s].photo}.jpg`;
if (stage === 1) {
  for (const s of ['boy', 'girl']) for (const v of ['1', '2']) items.push({ id: `photo-${s}-${v}`, engine: 'runware', model: SEEDREAM, prompt: PHOTO[s], w: 1536, h: 1536 });
  for (let i = 0; i < 4; i++) for (const v of ['a', 'b']) items.push({ id: `ref-${HEADS[i]}h-${v}`, engine: 'runware', model: SEEDREAM, prompt: refPrompt(i), w: 1536, h: 1536 });
} else if (stage === 5) {
  // (painted at 6 heads, the touch's first wording, so every model and pull stays comparable)
  const six = TEEN.replace(/Body proportions about 6 heads tall, only lightly deformed \([^)]*\), (.*?) — the likeness comes first\./, 'Body proportions about 6 heads tall, $1.');
  const pulls = ['boy', 'girl'].map((smp) => Object.entries(SETUP.race).map(([aid, cid]) => ({ id: `${smp}-${aid}-${cid}`, prompt: dPrompt(ARCH[aid], cid, six), refs: [photoPath(smp)] })));
  const rq = 'design/look-lab/model-race-queue.json';
  writeFileSync(rq, JSON.stringify({ note: 'Look gacha model race 2026-11-30 (scripts/look-lab/gacha-queue.mjs 5 → model-race.mjs)', race: true, out: 'design/look-lab/models', redo: [], models: RACE_MODELS, pulls }, null, 2) + '\n');
  console.log(`${RACE_MODELS.length} models × ${pulls.flat().length} pictures → ${rq}`);
  process.exit(0);
} else if (stage === 4) {
  const photo = photoPath('boy');
  // (painted in the anime-film touch, before the client chose the semi-real one)
  const d = (aid, cid) => ({ id: `d-boy-${aid}-${cid}`, engine: 'runware', model: SEEDREAM, prompt: dPrompt(ARCH[aid], cid, A.artDirectionAnimeFilm), refs: [photo], w: 1248, h: 1664 });
  for (const [aid, cid] of Object.entries(SETUP.colours)) items.push(d(aid, cid));
  for (const cid of SETUP.futon) items.push(d('earth-futon', cid));
  // the unified semi-real touch (client decision 2026-11-30): eight of the added archetypes again, same colours
  // (the eight were painted with the touch's first wording: about 6 heads, before "only lightly deformed")
  const six = TEEN.replace(/Body proportions about 6 heads tall, only lightly deformed \([^)]*\), (.*?) — the likeness comes first\./, 'Body proportions about 6 heads tall, $1.');
  for (const aid of SETUP.semi) items.push({ id: `s-boy-${aid}-${SETUP.colours[aid]}`, engine: 'runware', model: SEEDREAM, prompt: dPrompt(ARCH[aid], SETUP.colours[aid], six), refs: [photo], w: 1248, h: 1664 });
  // the man's sample photo (synthetic), painted first in the same run (run.mjs waits for a reference painted alongside)
  if (!existsSync(photoPath('man'))) items.push({ id: SETUP.samples.man.photo, engine: 'runware', model: SEEDREAM, prompt: PHOTO.man, w: 1536, h: 1536 });
  // a real gacha in the semi-real touch at about 6 heads (client 2026-11-30): two pulls of four from each photo, each
  // pull one planet's archetypes (two cool, two gag), every look in a different palette colour
  for (const [smp, pulls] of Object.entries(SETUP.gacha6))
    for (const pull of pulls)
      for (const [aid, cid] of Object.entries(pull))
        items.push({ id: `g-${smp}-${aid}-${cid}`, engine: 'runware', model: SEEDREAM, prompt: dPrompt(ARCH[aid], cid, TEEN), refs: [photoPath(smp)], w: 1248, h: 1664 });
  // the man (2026-12-01): "a good-looking 15 to 20 year old" made him a smooth young man and dropped his goatee — once
  // more with his own age and facial hair kept (the -age pictures), side by side with the first ones
  const ownAge = TEEN.replace('a good-looking 15 to 20 year old', 'looking their own age as in the photo (an adult stays an adult: a man in his 40s stays in his 40s), keeping their facial hair (such as a goatee), face shape and build');
  for (const [aid, cid] of Object.entries(SETUP.gacha6.man[0]))
    items.push({ id: `g-man-${aid}-${cid}-age`, engine: 'runware', model: SEEDREAM, prompt: dPrompt(ARCH[aid], cid, ownAge), refs: [photoPath('man')], w: 1248, h: 1664 });
} else {
  for (const s of ['boy', 'girl']) {
    const key = KEY_WORDS[SETUP.samples[s].key];
    const photo = photoPath(s);
    for (let i = 0; i < 4; i++) {
      items.push({ id: `a-${s}-${HEADS[i]}h`, engine: 'runware', model: LIVE, prompt: lookPick4Prompt(i, key), refs: [photo], w: 1024, h: 1024 });
      const ref = `${OUT}/${SETUP.refs[i]}.jpg`;
      items.push({ id: `b-${s}-${HEADS[i]}h`, engine: 'runware', model: LIVE, prompt: bPrompt(i, key), refs: [photo, ref], w: 1024, h: 1024 });
      items.push({ id: `b-${s}-${HEADS[i]}h-sd`, engine: 'runware', model: SEEDREAM, prompt: bPrompt(i, key), refs: [photo, ref], w: 1536, h: 1536 });
    }
    for (const pid of SETUP.planets[s]) {
      const planet = A.planets.find((x) => x.id === pid);
      for (const a of planet.archetypes) {
        items.push({ id: `c-${s}-${a.id}`, engine: 'runware', model: LIVE, prompt: cPrompt(a, archKey(a)), refs: [photo], w: 1024, h: 1024 });
        items.push({ id: `c-${s}-${a.id}-sd`, engine: 'runware', model: SEEDREAM, prompt: cPrompt(a, archKey(a)), refs: [photo], w: 1248, h: 1664 }); // 3:4 (square made Seedream crop the gags at the knees)
      }
    }
  }
}
// painted again once, looked at by eye (2026-11-30): Seedream cropped these at the waist / thighs / knees on a square
// canvas; saturn-firsttrain (girl) painted a dawn scene instead of the flat key
// (first redo, 26 pictures: mercury-sunburn, venus-crydj / cupid / poem, mars-villain / credits, jupiter-yatai /
// butterflies, pluto-bookmarks, earth-gatekeeper / gamer for both photos; uranus-candymage (boy); uranus-cottoncandy,
// saturn-firsttrain, mercury-seasick (girl). uranus-genius was missed under a wrong id: painted again second.)
const REDO = ['c-boy-uranus-genius-sd', 'c-girl-uranus-genius-sd'];
// stage 4, looked at by eye (2026-11-30): the camel's shoulders came out bare, the horror hero in a skin-tight suit, the
// one-petal daisy too small to read — painted again once with the costume words made clearer
const REDO4 = []; // done once (2026-11-30): d-boy-mars-camel-pink, d-boy-mars-horror-yellow, d-boy-venus-petals-green
const path = 'design/look-lab/gacha-queue.json';
let keep = [];
try {
  keep = JSON.parse(readFileSync(path, 'utf8')).items.filter((x) => !items.some((y) => y.id === x.id))
    // stage 1 leftovers: only what was painted, and the references still wanted (painted again if missing)
    .filter((x) => existsSync(`${OUT}/${x.id}.jpg`) || SETUP.refs.includes(x.id));
} catch {}
writeFileSync(path, JSON.stringify({ note: 'Look gacha prototype 2026-11-30 (scripts/look-lab/gacha-queue.mjs)', out: OUT, redo: stage === 3 ? REDO : stage === 4 ? REDO4 : [], items: [...keep, ...items] }, null, 2) + '\n');
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/setup.json`, JSON.stringify(SETUP, null, 2) + '\n'); // read by gacha-sheets.py
console.log(`${items.length} items (stage ${stage}), ${keep.length} kept`);
