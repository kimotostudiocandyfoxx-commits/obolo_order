import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIGURE_SLOTS, PLANET_FIGURE_BACKGROUND, PLANET_FIGURE_PROMPT_VERSION, PLANET_FIGURE_REFS, planetFigurePrompt, type PlanetFigureStyle } from './prompts/planetFigures';

const lab = JSON.parse(readFileSync(resolve(__dirname, '../../../scripts/art-lab/planet_avatar_prompts.json'), 'utf8')) as { styles: { id: string; prompt: string; style_refs: string[] }[] };
const LAB_ID: Record<PlanetFigureStyle, string> = {
  saturnChibi: 'saturn-chibi',
  saturnBall: 'saturn-ball',
  jupiter: 'jupiter-butterfly',
  mercury: 'mercury-ship',
  mars: 'mars-ufo',
  venus: 'venus-dj',
  uranus: 'uranus-balloons',
  pluto: 'pluto-book',
  neptune: 'neptune-bubble',
};
const fill = (p: string) => p.replaceAll('{pattern}', FIGURE_SLOTS.pattern).replaceAll('{accessory}', FIGURE_SLOTS.accessory).replaceAll('{top}', FIGURE_SLOTS.top);

describe('client 2026-11-25: the planet figures are the lab prompts (scripts/art-lab/planet_avatar_prompts.json)', () => {
  for (const [style, id] of Object.entries(LAB_ID) as [PlanetFigureStyle, string][]) {
    it(`${style} = ${id}`, () => {
      const l = lab.styles.find((s) => s.id === id)!;
      const want = fill(l.prompt);
      const got = planetFigurePrompt(style, 'pure magenta (#FF00FF)', 'magenta');
      expect(PLANET_FIGURE_REFS[style]).toBe(l.style_refs[0] ?? 'none');
      // M-R370: the lab's words, every one on the key colour chosen for the picture (never the lab's green or white)
      expect(PLANET_FIGURE_BACKGROUND[style]).toBe('key');
      const body = want.split(/Plain solid bright chroma-key green|Plain solid pure white background/)[0].replace(' (no green)', ' (no magenta)');
      expect(got.startsWith(body)).toBe(true);
      expect(got).toContain('pure magenta (#FF00FF) background');
      expect(got).not.toContain('white background');
    });
  }
  it('the Saturn chibi is the 2D anime chibi2 (M-R275), not the 3D vinyl figure', () => {
    const p = planetFigurePrompt('saturnChibi');
    expect(p).toContain('flat 2D Japanese anime illustration');
    expect(p).toContain('Not 3D, not a figure, not a render');
    expect(p).not.toMatch(/vinyl|studio lighting/);
  });
  it('client 2026-12-12: the Saturn ball is the colourful K1 crystal orb with no ring (version 5, the version-3 text); Mercury is the jellyfish boat (version 2)', () => {
    const b = planetFigurePrompt('saturnBall');
    expect(b).toContain('crystal-glass orb');
    expect(b).toContain('NO ring, NO band');
    expect(b).toContain('swirl like a tiny glowing galaxy');
    expect(PLANET_FIGURE_PROMPT_VERSION.saturnBall).toBe(7);
    expect(planetFigurePrompt('mercury')).toContain('jellyfish-shaped boat');
    expect(PLANET_FIGURE_PROMPT_VERSION.mercury).toBe(3);
  });
  it('M-R328: the Mars UFO has no light under the saucer (prompt version 2); the touch and the pattern are as before', () => {
    const p = planetFigurePrompt('mars');
    expect(p).not.toMatch(/projector beam|glowing under/);
    expect(p).toContain('No light beam, no glow and no sparkles under the saucer; the bottom of the saucer has a clean outline.');
    expect(p).toContain("riding a small cute round flying saucer UFO whose colours and patterns are designed from the character's outfit");
    expect(p).toContain('soft hand-drawn kawaii chibi illustration');
    expect(PLANET_FIGURE_PROMPT_VERSION.mars).toBe(2);
  });
  it('M-R370: every figure — the kororin ball too — is asked on its own flat key colour, named, with nothing of the body that colour', () => {
    for (const style of Object.keys(LAB_ID) as PlanetFigureStyle[]) {
      const p = planetFigurePrompt(style, 'pure red (#FF0000)', 'red');
      expect(p, style).toContain('pure red (#FF0000) background');
      expect(p, style).toContain('no gradient');
      expect(p, style).not.toContain('white background');
      // the retry's `onKey` changes nothing any more
      expect(planetFigurePrompt(style, 'pure red (#FF0000)', 'red', undefined, true)).toBe(p);
    }
    expect(planetFigurePrompt('saturnBall', 'pure red (#FF0000)', 'red')).toContain('nothing on the character or its vehicle is red');
  });
});

import { FIGURE_SLOTS, FIGURE_WORDS_PROMPT, parseFigureWords, planetFigurePrompt as figurePromptOf } from './prompts/planetFigures';
describe('client 2026-12-12: the member own colour and feature words in the figures (design/style-ac/satmer U2)', () => {
  it('reads the vision model answer, even wrapped in text, and drops what could break the prompt', () => {
    expect(FIGURE_WORDS_PROMPT).toContain('JSON');
    const w = parseFigureWords('Sure: {"pattern": "ivory white and gold, from a white-and-gold robe", "accessory": "none", "top": "long brown hair"} ok');
    expect(w).toEqual({ pattern: 'ivory white and gold, from a white-and-gold robe', accessory: 'no glasses', top: 'long brown hair' });
    expect(parseFigureWords('{"pattern": "red {x} \\"y\\"", "top": "black hair"}')?.pattern).toBe('red x y');
    expect(parseFigureWords('no json here')).toBeNull();
    expect(parseFigureWords('{"pattern": "none", "top": "x"}')).toBeNull();
    expect(parseFigureWords(null)).toBeNull();
  });
  it('puts the words into every painted figure, the default words without them', () => {
    const w = { pattern: 'emerald green and copper', accessory: 'round glasses', top: 'short silver hair' };
    for (const f of ['saturnBall', 'jupiter', 'mercury', 'venus', 'uranus', 'pluto', 'neptune'] as const) {
      expect(figurePromptOf(f, 'green', 'green', w)).toContain('emerald green and copper');
      expect(figurePromptOf(f, 'green', 'green')).toContain(FIGURE_SLOTS.pattern);
    }
    expect(figurePromptOf('saturnBall', 'green', 'green', w)).toContain('short silver hair');
  });
});

import { KORORIN_BALL, PLANET_FIGURE_LOOK_REF } from './prompts/planetFigures';
describe('client 2026-12-13: the Saturn kororin ball never shows a person (version 7)', () => {
  it('is painted without the member look — only the K1 master — and the other figures still take the look', () => {
    expect(PLANET_FIGURE_LOOK_REF.saturnBall).toBe(false);
    for (const f of ['saturnChibi', 'jupiter', 'mercury', 'mars', 'venus', 'uranus', 'pluto', 'neptune'] as const) expect(PLANET_FIGURE_LOOK_REF[f], f).toBe(true);
  });
  it('asks for no human at all, the mascot face as the only face, and never for features of "the character" sticking out', () => {
    const b = planetFigurePrompt('saturnBall', 'pure red (#FF0000)', 'red', { pattern: 'emerald green and copper', accessory: 'round glasses', top: 'short silver hair' });
    expect(b).toContain('ABSOLUTELY NO HUMAN');
    expect(b).toContain('no human face');
    expect(b).toContain('the ONLY face in the picture');
    expect(b).not.toMatch(/FIRST reference|SECOND reference|stick OUT|instantly recognisable because/);
    expect(b).toContain('emerald green and copper');
    expect(KORORIN_BALL).toContain('{pattern}');
  });
});
