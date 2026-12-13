import { keyedBackground } from '../images';

/**
 * Client decision 2026-11-25: the member's deformed figure on every home planet, painted from their profile look (the
 * FIRST reference picture). The prompts are the lab's (scripts/art-lab/planet_avatar_prompts.json, compared in
 * art/lab/runware-planet-avatar), taken from the story branch's design/mv-art-queue.json (chibi2-*, kor4-*, chibi4-*,
 * ship4-*, p5-<planet>-*). The member's pattern card (M-R279) is the look itself for now: the {pattern} / {accessory} /
 * {top} slots get the lab's own defaults (its runware_planet_avatar.py), so every look is painted with the same words.
 *
 * Backgrounds (client decision M-R370, 2026-11-30): EVERY figure is painted on one flat key colour that appears nowhere
 * in it, chosen per picture from the look's own colours (apps/api media/keying.ts chooseKey: green for white / pink /
 * orange / yellow bodies, magenta or red for green ones …) and cut by the background-removal model, the key only helping
 * (media/matte.ts). The lab's white (kept for the cast's paintings of before) let a white kororin be cut with its paper.
 */
export type PlanetFigureStyle = 'saturnChibi' | 'saturnBall' | 'jupiter' | 'mercury' | 'mars' | 'venus' | 'uranus' | 'pluto' | 'neptune';

/** the style references sent after the look: the butterfly sheet's three cells (bstyle) or the kororin ball's design (kstyle — since 2026-12-12 the K1 crystal master) */
export const PLANET_FIGURE_REFS: Record<PlanetFigureStyle, 'none' | 'bstyle' | 'kstyle'> = {
  saturnChibi: 'none',
  saturnBall: 'kstyle',
  jupiter: 'bstyle',
  mercury: 'bstyle',
  mars: 'bstyle',
  venus: 'bstyle',
  uranus: 'bstyle',
  pluto: 'bstyle',
  neptune: 'bstyle',
};
/** the cells of apps/api/assets/butterfly-style.jpg the lab sent as the style (x, y, w, h) */
export const BUTTERFLY_STYLE_CELLS: [number, number, number, number][] = [
  [600, 0, 300, 300],
  [0, 300, 300, 300],
  [600, 300, 300, 300],
];
/** painted on the key colour (cut from it) or on white (cut from white) */
export const PLANET_FIGURE_BACKGROUND: Record<PlanetFigureStyle, 'key' | 'white'> = {
  saturnChibi: 'key',
  saturnBall: 'key',
  jupiter: 'key',
  mercury: 'key',
  mars: 'key',
  venus: 'key',
  uranus: 'key',
  pluto: 'key',
  neptune: 'key',
};

/**
 * The version of a figure's prompt, kept beside the figure it painted ('f#v' in planet_figures) so a changed prompt's
 * figures can be counted and painted again once. Mars 2 (client decision M-R328): no light under the saucer — the
 * beam was cut straight or broke the cut-out; the touch and the pattern are as before. No entry: version 1.
 */
// client 2026-12-02: Saturn's ball 2 (the character's one or two signature features sticking out of the ball) and the mini
// with a microphone (design/cast/kororin-lab ball2-*, design/cast/kororin-mini mini-*: the cast's, painted by the lab)
// client 2026-12-12 (design/style-ac/satmer, mini test U2): every figure is painted with the member's own colour and
// feature words (FIGURE_WORDS_PROMPT, once per look) and the planet minis on Seedream — version bumps for every figure
// that takes the words
export const PLANET_FIGURE_PROMPT_VERSION: Partial<Record<PlanetFigureStyle, number>> = { mars: 2, mercury: 3, saturnBall: 7, saturnChibi: 2, jupiter: 2, venus: 2, uranus: 2, pluto: 2, neptune: 2 };

/** the lab's default slot words (runware_planet_avatar.py) — used when the member's own words could not be made */
export const FIGURE_SLOTS = {
  pattern: "the character's outfit colours",
  accessory: "the character's glasses or sunglasses, if any",
  top: "the character's hair, ears or hood",
};
export type FigureSlots = typeof FIGURE_SLOTS;

/**
 * client 2026-12-12 (design/style-ac/satmer mini test U2): the member's look turned into short words ONCE per look by the
 * cheap vision model (the LLM chain's perceive: Gemini Flash-Lite through Runware), so each figure is painted in THEIR
 * colours and features — the generic slot words above made every member's wings the style sheet's same red and blue.
 */
export const FIGURE_WORDS_PROMPT =
  'Look at the character in this picture. Answer ONLY with one line of JSON, no other text: ' +
  '{"pattern": "<their 2-3 main outfit colours and one pattern or material, e.g. ivory white and gold, from a white-and-gold robe and a gold staff>", ' +
  '"accessory": "<glasses, sunglasses, earrings or a signature held item if any, else none>", ' +
  '"top": "<hair colour and style, or hood / hat / ears>"}. ' +
  'Short English words, at most 18 words per value. Describe only what is visible; never names, never text.';

/** the member's words from the vision model's answer (null: unclear — the default slot words are used) */
export function parseFigureWords(answer: string | null | undefined): FigureSlots | null {
  if (!answer) return null;
  const m = /\{[\s\S]*\}/.exec(answer);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    const clean = (v: unknown, max = 160): string | null => {
      if (typeof v !== 'string') return null;
      // no quotes, braces or key-colour words that could break the prompt or the cut
      const t = v.replace(/[{}"`<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
      return t && !/^(none|n\/a|unknown)$/i.test(t) ? t : null;
    };
    const pattern = clean(j.pattern);
    const top = clean(j.top);
    if (!pattern || !top) return null;
    const acc = clean(j.accessory);
    return { pattern: `${pattern}`, top: `${top}`, accessory: acc ? `${acc}` : 'no glasses' };
  } catch {
    return null;
  }
}


/**
 * client 2026-12-13 (version 7): the Saturn kororin ball — never a person. The words {pattern} / {top} / {accessory} are
 * the member's (FIGURE_WORDS_PROMPT, made once from the look); the only picture sent is the K1 master.
 */
export const KORORIN_BALL = "A round ball-shaped mascot that is a translucent painted crystal-glass orb: inside the clear glass, the member's colours swirl like a tiny glowing galaxy of soft paint and sparkles, with clean bright highlights. NO ring, NO band, NO belt and NO filigree around it — just one clean round crystal ball. The glass edge takes the ball's own colours: NO white outline, NO white rim and NO white glow or halo around the ball. The body is still a ROUND BALL first, about 62% of the frame wide, with the same simple kororin face as the reference picture painted on the front: two tiny shiny black dot eyes, a small ω-shaped cat mouth and soft round pink blush — this simple mascot face is the ONLY face in the picture. Its colours and patterns: {pattern}. One or two tiny cute ornaments sit on top of the ball as part of the mascot itself, made of the same painted glass and soft paint, hinting at its owner: a small tuft or crest in the colours of {top}; {accessory} drawn small on the mascot face. ABSOLUTELY NO HUMAN: no human face, no human head, no person, no portrait, no human eyes, nose or lips, no skin, no hands, no arms, no legs, no body — nobody peeking out of, inside or behind the ball. Keep the ornaments small, cute and attached to the ball. The glass orb, its swirling galaxy and its highlights are painted exactly like the reference picture (a painterly fantasy anime-film illustration: rich oil-paint brushwork, luminous glazes, soft light from the upper left, crisp and clear colours — NOT a glossy 3D render, NOT a flat sticker). COLOUR RULE: the swirling galaxy inside the glass is painted densely and MAINLY in these colours: {pattern} — they fill most of the orb and are instantly visible; do NOT use the pale blue / lavender of the reference picture (copy only its glass, face and painting style, never its colours). Front view, centered, the ball AND every ornament fully inside the frame with a margin.";
/** the figures painted with the member's look as the FIRST reference picture (the Saturn ball: not since version 7) */
export const PLANET_FIGURE_LOOK_REF: Record<PlanetFigureStyle, boolean> = {
  saturnChibi: true,
  saturnBall: false,
  jupiter: true,
  mercury: true,
  mars: true,
  venus: true,
  uranus: true,
  pluto: true,
  neptune: true,
};

const STYLE_2_4 =
  'In exactly the same art style as the 2nd-4th reference pictures (soft hand-drawn kawaii chibi illustration, gentle watercolour-like colouring, clean dark brown-black outlines around everything, sticker-like): ';
const CHIBI_OF_FIRST =
  "a cute super-deformed chibi of the character in the FIRST reference picture (keep the character's face, age, skin tone, hair style and hair colour and their signature items clearly recognisable), ";
/** the figure's background: its own key colour (M-R370; the lab's 'Plain solid pure white background' of before) */
const keyEnd = (key: string, keyName: string) => `On ${keyedBackground(key)} (nothing on the character or its vehicle is ${keyName}), no shadow, no ground. No text.`;

/**
 * M-R262 / M-R275 (chibi2-user): the 2D anime 2-heads chibi that jumps out of the popped ball — not the glossy 3D vinyl
 * figure of before. `key`: the key colour's words (KEY_WORDS), `keyName`: its name (green / magenta / blue).
 */
export function saturnChibiPrompt(key: string): string {
  return (
    "A super-deformed 2-heads-tall chibi of the character in the reference picture, drawn as a flat 2D Japanese anime illustration (like official chibi art in a popular TV anime or its character goods): a big round head and a tiny body, keeping the character's face, hairstyle, outfit, colours and signature items exactly recognisable. " +
    'Clean confident lineart, anime cel shading with soft gradient shadows, big expressive anime eyes with sparkling highlights, soft blush, bright clear colours. Not 3D, not a figure, not a render. ' +
    'Holding a small handheld microphone and singing happily into it, a big happy smile, the other hand up with the beat. Centered, the whole character inside the frame with a margin. ' +
    `On ${keyedBackground(key)}, no shadow, no ground. Safe for children. No text, no letters.`
  );
}

/**
 * the prompt of one figure; `key` / `keyName` only for the ones on the key colour. `onKey` (M-R326): a figure that is
 * normally painted on white is asked on the key colour instead — the cut-out's retry when the white cut failed its checks.
 */
export function planetFigurePrompt(style: PlanetFigureStyle, key = 'pure chroma-key green (#00FF00)', keyName = 'green', slots = FIGURE_SLOTS, onKey = false): string {
  // (`onKey` is kept for the callers: since M-R370 every figure is on its key)
  void onKey;
  return figurePrompt(style, key, keyName, slots);
}
function figurePrompt(style: PlanetFigureStyle, key: string, keyName: string, slots: typeof FIGURE_SLOTS): string {
  const { pattern, accessory, top } = slots;
  switch (style) {
    case 'saturnChibi':
      return saturnChibiPrompt(key);
    case 'saturnBall':
      // client 2026-12-13 (version 7): some balls showed a HUMAN FACE peeking out — the member's look was the first
      // reference and the prompt asked for "their signature features sticking out". Now the look is NOT sent
      // (PLANET_FIGURE_LOOK_REF): only the K1 master, with the member's colour and feature words (made once from the look)
      // turned into small glass ornaments of the mascot; the mascot's dot-eye face is the only face. Checked after painting
      // (apps/api look/kororinQa.ts: re-rolled, then a code-tinted K1 ball).
      // (version 6: the member's own words, no white rim; version 5: the colourful K1, NO ring)
      return KORORIN_BALL.replaceAll('{pattern}', pattern).replaceAll('{top}', top).replaceAll('{accessory}', accessory) + ' ' + keyEnd(key, keyName);
    case 'jupiter':
      return (
        "Draw the character from the FIRST reference picture as a cute super-deformed chibi, in exactly the same art style as the other reference pictures (soft hand-drawn kawaii chibi illustration, gentle muted watercolour-like colouring, clean brown-black outlines, sticker-like): the character is dressed up as a butterfly — keep the character's face, age, skin tone, hair style and hair colour and their signature items clearly recognisable, give it curly butterfly antennae on the head or hood, " +
        `and butterfly wings growing from its back whose colours and patterns are designed from the character's outfit: ${pattern} (no ${keyName}). ` +
        'The chibi is flying gently and hugging a rolled-up old paper scroll with a red cord in both arms. Front view, centered, the whole character and both wings inside the frame with a margin. ' +
        `On ${keyedBackground(key)}, no shadow. Safe for children. No text, no letters.`
      );
    case 'mercury':
      // client 2026-12-12 (the AC Mercury home: the mystical night sea under the aurora): the chibi rides a glowing
      // jellyfish boat (design/style-ac/motion mercury-ships-compare, pattern C) — version 2
      return (
        STYLE_2_4 +
        CHIBI_OF_FIRST.replace('a cute super-deformed chibi', 'a cute super-deformed 2-heads-tall chibi') +
        `riding a small translucent glowing jellyfish-shaped boat with soft bioluminescent tentacle trails, its glow and pattern designed from the character's outfit: ${pattern}. ` +
        'Made for a mystical night sea under an aurora: soft glowing light, dreamy. No water, no sea. Seen slightly from above at three-quarter view, centered, the whole boat and character inside the frame with a margin. ' +
        keyEnd(key, keyName)
      );
    case 'mars':
      return STYLE_2_4 + CHIBI_OF_FIRST + `riding a small cute round flying saucer UFO whose colours and patterns are designed from the character's outfit: ${pattern}. No light beam, no glow and no sparkles under the saucer; the bottom of the saucer has a clean outline. Centered, everything inside the frame with a margin. ` + keyEnd(key, keyName);
    case 'venus':
      return (
        STYLE_2_4 +
        CHIBI_OF_FIRST +
        `working as a radio DJ: sitting at a tiny cute radio DJ booth desk (with a little mixer and an ON AIR lamp) whose colours and patterns are designed from the character's outfit (${pattern}), wearing headphones and talking happily into a microphone on a desk arm that pops up in front, the whole little booth floating on a small fluffy cloud. Centered, everything inside the frame with a margin. ` +
        keyEnd(key, keyName)
      );
    case 'uranus':
      return STYLE_2_4 + CHIBI_OF_FIRST + `hanging from a bunch of balloons with a gift box whose colours and patterns are designed from the character's outfit: ${pattern}. Centered, everything inside the frame with a margin. ` + keyEnd(key, keyName);
    case 'pluto':
      return STYLE_2_4 + CHIBI_OF_FIRST + `riding on a big open flying book whose cover colours and patterns are designed from the character's outfit (${pattern}), little glowing letters floating. Centered, everything inside the frame with a margin. ` + keyEnd(key, keyName);
    case 'neptune':
      return STYLE_2_4 + CHIBI_OF_FIRST + `floating inside a big transparent bubble holding a game controller whose colours and patterns are designed from the character's outfit: ${pattern}. Centered, everything inside the frame with a margin. ` + keyEnd(key, keyName);
  }
}
