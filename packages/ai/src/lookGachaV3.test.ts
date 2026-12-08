import { GACHA_COLOUR_IDS, GACHA_V3_PLANETS, LOOK_ANIMAL_IDS, LOOKS_V3 } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { lightHex, LOOK_GACHA_V3_PROMPT_MAX, LOOK_V3_CALM_BASES, lookGachaPromptV3, lookV3BodyLine, lookV3PaletteLine } from './prompts/lookGachaV3';

const ROLE_WORDS = /\b(knight|sword|pilot|scholar|astronaut|witch|wizard|agent|wand|lantern|helmet|astrolabe|mic in hand)\b/i;

describe('own-look gacha v3 prompt (client 2026-12-08)', () => {
  it('rules (empty hands) first, the key, the person, the 4.5-head body, the look with the animal, the palette, the cel art', () => {
    const { prompt, key, uncut } = lookGachaPromptV3({ archetype: 'saturn-v3-cape', colour: 'red', animal: 'cat', photo: true, lean: 'cute', caption: 'short black bob, round glasses', proportionRef: true });
    expect(prompt.startsWith('Rules:')).toBe(true);
    expect(prompt).toMatch(/EMPTY HANDS, nothing held/);
    expect(prompt).toMatch(/round glasses/);
    expect(prompt).toMatch(/EXACTLY 4\.5 heads tall/);
    expect(prompt).toMatch(/NOT tall: no long legs/);
    expect(prompt).toMatch(/LAST reference picture \(a grey silhouette\) is ONLY a proportion guide/);
    expect(prompt).toMatch(/short hooded cape/);
    expect(prompt).toMatch(/SUNGLASSES always on: soft cat-eye/);
    expect(prompt).toMatch(/dark or tinted lenses, never clear, replacing any own glasses/);
    expect(prompt).toMatch(/clearly a cat: big pointed triangular cat ears sewn on the hood, and a long slender cat tail/);
    expect(prompt).toMatch(/Colour: calm black outfit; the ONE accent is .* \(#[0-9A-Fa-f]{6}\) on the cape only/);
    expect(prompt).toMatch(/rich deep colours/);
    expect(prompt).toMatch(/Soft cute cut: .*no frills or bows/);
    expect(prompt).toMatch(/novelty or comic glasses/);
    expect(uncut).toBe(prompt.length);
    expect(key).not.toBe('red');
  });

  it('client 2026-12-09: eight hoods × eight different sunglasses, ears on the hood, no costume words, two unisex', () => {
    for (const t of LOOKS_V3) {
      expect(`${t.design} ${t.signature} ${t.pose}`).not.toMatch(ROLE_WORDS);
      expect(t.pose).not.toMatch(/\bholding\b|\bholds\b/);
      expect(t.design).toMatch(/hood/i);
      expect(t.shades).toMatch(/sunglasses/);
      expect(t.animal).toMatch(/^hood/);
      expect(t.design).not.toMatch(/frill|lace|sparkl|stud|ribbon|corset|fringe/i);
    }
    expect(new Set(LOOKS_V3.map((t) => t.shades)).size).toBe(8);
    expect(LOOKS_V3.filter((t) => t.unisex)).toHaveLength(2);
  });

  it('every look × planet × animal × colour × lean fits the v3 cap uncut, even with the longest caption', () => {
    for (const p of GACHA_V3_PLANETS)
      for (const a of p.archetypes)
        for (const animal of LOOK_ANIMAL_IDS)
          for (const colour of GACHA_COLOUR_IDS)
            for (const lean of ['cool', 'cute', 'mix'] as const) {
              const r = lookGachaPromptV3({ archetype: a.id, colour, animal, photo: true, lean, caption: 'x'.repeat(200), variant: 7, proportionRef: true });
              expect(r.uncut, `${a.id} ${animal} ${colour} ${lean}`).toBeLessThanOrEqual(LOOK_GACHA_V3_PROMPT_MAX);
            }
  });

  it('the 6–7-head comparison body has no silhouette line; the silhouette line only when it is attached', () => {
    expect(lookV3BodyLine('tall', true)).toMatch(/6\.5 heads/);
    expect(lookV3BodyLine('tall', true)).not.toMatch(/silhouette/);
    expect(lookV3BodyLine('sd45', false)).not.toMatch(/silhouette/);
    const tall = lookGachaPromptV3({ archetype: 'earth-v3-hoodie', colour: 'blue', animal: 'fox', photo: true, lean: 'mix', body: 'tall', proportionRef: true }).prompt;
    expect(tall).toMatch(/6\.5 heads/);
    expect(tall).not.toMatch(/4\.5 heads/);
  });

  it('おまかせ animal: one per look from the list; words without a photo', () => {
    const a = lookGachaPromptV3({ archetype: 'mars-v3-knit', colour: 'omakase', animal: 'omakase', photo: false, wish: 'a tall girl with a ponytail', lean: 'cute', variant: 2 }).prompt;
    expect(a).toMatch(/clearly a fox/);
    expect(a).toMatch(/a tall girl with a ponytail/);
    expect(a).toMatch(/ONE quiet accent from the planet's palette/);
    expect(() => lookGachaPromptV3({ archetype: 'mars-v2-knight', colour: 'red', photo: true, lean: 'cool' })).toThrow();
  });

  it('a light chosen colour sits on a dark base (it vanished on off-white in the samples)', () => {
    expect(lightHex('#FFFFFF')).toBe(true);
    expect(lightHex('#2F5BD3')).toBe(false);
    expect(LOOK_V3_CALM_BASES[3]).toBe('off-white');
    expect(lookV3PaletteLine('blue', 'the cape', 3, 'x')).toMatch(/calm off-white outfit/);
    expect(lookV3PaletteLine('white', 'the cape', 3, 'x')).not.toMatch(/off-white|heather/);
  });
});
