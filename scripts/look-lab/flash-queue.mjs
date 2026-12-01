#!/usr/bin/env node
/**
 * Flash tuning (client 2026-12-01): the own-look gacha will use Seedream 5.0 FLASH; its skin comes out too photographic
 * for the semi-real, lightly anime 6-head look. The same pulls (3 synthetic samples × 4 archetypes, colour slot on) in
 * the current art direction and in skin/rendering prompt variants; each picture also gets a FLUX.2 klein 4B edit pass
 * ("only make the skin softly painted"). Writes design/look-lab/flash-queue.json, painted and timed by
 * scripts/look-lab/flash-tuning.mjs (run.mjs hands it over: "flash": true). Sheets: scripts/look-lab/flash-sheets.py.
 *   node scripts/look-lab/flash-queue.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const A = JSON.parse(readFileSync('design/look-lab/archetypes.json', 'utf8'));
const ARCH = Object.fromEntries(A.planets.flatMap((p) => p.archetypes.map((a) => [a.id, a])));
const PALETTE = Object.fromEntries(A.palette.map((c) => [c.id, c]));
const KEY_WORDS = { green: 'pure chroma-key green (#00FF00)', magenta: 'pure magenta (#FF00FF)', blue: 'pure chroma-key blue (#0000FF)', red: 'pure red (#FF0000)', cyan: 'pure cyan (#00FFFF)' };
const keyedBackground = (key) =>
  `a perfectly flat, solid ${key} background — one single even colour everywhere around it, also in the gaps, with no gradient, no pattern, no floor, no shadow, no light spill and no other objects; nothing on the character is that colour or close to it`;
const colourKey = (a, cid) => PALETTE[cid].keys.find((k) => !(a.avoidKeys ?? []).includes(k));

// the samples (synthetic people painted earlier, never real photos) and each one's pull: archetype → colour
// (client 2026-12-01: 寝不足ネトゲ野郎 as written — the eye bags and the manic grin are the joke — instead of ボウズの釣り人)
const PULLS = {
  boy: { 'earth-neet': 'sky', 'earth-futon': 'blue', 'neptune-mermaid': 'pink', 'earth-gamer': 'red' },
  girl: { 'earth-neet': 'pink', 'earth-futon': 'purple', 'neptune-mermaid': 'sky', 'earth-gamer': 'purple' },
  man: { 'earth-neet': 'green', 'earth-futon': 'red', 'neptune-mermaid': 'blue', 'earth-gamer': 'black' },
};
const PHOTO = { boy: 'photo-boy-1', girl: 'photo-girl-1', man: 'photo-man-1' };

// --- the skin / rendering variants: each swaps the art direction's skin + rendering sentence (same length class, so
// the prompt is cut at 3000 characters in about the same place) ---
const AD = A.artDirection;
const SKIN0 = AD.match(/with slightly larger, gently stylised anime eyes.*?\(no uncanny stare, no waxy or plastic skin\)\./)[0];
const OPEN0 = 'Art style: a SEMI-REALISTIC illustration tuned slightly toward anime';
const NOT_PHOTO = 'Clearly a painted illustration — never a photo, never photorealistic, never a 3D render — flattering and appealing, natural and friendly (no uncanny stare, no waxy or plastic skin).';
const VARIANTS = {
  // v0: the art direction as it is now
  plain: AD,
  // v1: softly painted skin, cel-like face shading, anime-film finish
  soft: AD.replace(SKIN0,
    'with slightly larger, gently stylised anime eyes with soft highlights; smooth, softly painted skin with NO pores, NO skin texture and no photographic skin detail, gentle cel-like shading on the face (a few soft, clean shadow shapes and a light blush), an anime-film finish; clean, delicate outlines; warm key light and a soft cool rim light. ' + NOT_PHOTO),
  // v2: v1 + "a drawing, not a photo" up front, and do not copy the photo's skin / light / camera look
  illust: AD.replace(OPEN0, 'Art style: a hand-painted 2D ANIME-FILM ILLUSTRATION, semi-realistic and only lightly stylised').replace(SKIN0,
    'with slightly larger, gently stylised anime eyes with soft highlights; smooth, softly painted skin with NO pores, NO skin texture, gentle cel-like shading on the face (a few soft, clean shadow shapes, a light blush); clean outlines around the face and features; warm key light, a soft cool rim light. It must read as a DRAWING at first glance, never a photo or a 3D render: do NOT copy the photo\'s skin, lighting or camera look — only the likeness.'),
  // v3: light airbrushed skin, one even tone + one soft shadow, like polished anime game key art
  airbrush: AD.replace(SKIN0,
    'with slightly larger, gently stylised anime eyes with soft highlights; smooth, lightly airbrushed skin like polished anime game key art — one even skin tone, one soft shadow and a light blush, NO pores, NO skin texture, no photographic detail; clean, delicate outlines; soft, even warm light and a gentle cool rim light. ' + NOT_PHOTO),
};
for (const [k, v] of Object.entries(VARIANTS)) if (k !== 'plain' && v === AD) throw new Error(`variant ${k} did not change the art direction`);

const prompt = (a, cid, touch) => {
  const c = PALETTE[cid];
  const art = touch.replace('{colour}', `${c.words} (${c.hex})`).replace('{accents}', a.accents || 'none');
  return `${A.fromPhoto} The character: ${a.costume} ${art} Background: ${keyedBackground(KEY_WORDS[colourKey(a, cid)])}. ${A.rules}`;
};

const pulls = [];
for (const v of Object.keys(VARIANTS))
  for (const [smp, pull] of Object.entries(PULLS))
    pulls.push({
      id: `${v}-${smp}`,
      variant: v,
      sample: smp,
      items: Object.entries(pull).map(([aid, cid]) => ({ id: `${v}-${smp}-${aid}-${cid}`, prompt: prompt(ARCH[aid], cid, VARIANTS[v]), refs: [`design/look-lab/gacha/${PHOTO[smp]}.jpg`] })),
    });
for (const p of pulls) console.log(p.id, p.items.map((x) => x.prompt.length).join(' / '));

const KLEIN =
  'Edit this picture. Keep everything exactly the same: the same person and face, the same expression, eyes, hair, pose, costume, props, colours, outlines, the flat background colour and the framing. ' +
  'Only change how the skin is rendered: smooth, softly painted anime-film style skin with gentle cel-like shading and a light blush, no pores, no skin texture, no photographic detail.';
writeFileSync(
  'design/look-lab/flash-queue.json',
  JSON.stringify(
    {
      note: 'Flash tuning 2026-12-01 (scripts/look-lab/flash-queue.mjs → flash-tuning.mjs)',
      flash: true,
      out: 'design/look-lab/flash',
      redo: [],
      paint: { model: 'bytedance:seedream@5.0-flash', size: [1248, 1664] },
      klein: { model: 'runware:400@4', sizes: [[1248, 1664], [960, 1280]], prompt: KLEIN },
      pulls,
    },
    null,
    2,
  ) + '\n',
);
console.log(`${pulls.length} pulls → design/look-lab/flash-queue.json`);
