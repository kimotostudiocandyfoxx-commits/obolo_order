import { GACHA_COLOUR_IDS, GACHA_V3_PLANETS, LOOK_ANIMAL_IDS, LOOKS_V3 } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { LOOK_GACHA_V3_PROMPT_MAX, lookGachaPromptV3, lookV3BodyLine } from './prompts/lookGachaV3';

const ROLE_WORDS = /\b(knight|sword|pilot|scholar|astronaut|witch|wizard|agent|wand|lantern|helmet|astrolabe|mic in hand)\b/i;

describe('own-look gacha v3 prompt (client 2026-12-08)', () => {
  it('rules (empty hands) first, the key, the person, the 4.5-head body, the look with the animal, the palette, the cel art', () => {
    const { prompt, key, uncut } = lookGachaPromptV3({ archetype: 'saturn-v3-gothic', colour: 'red', animal: 'cat', photo: true, lean: 'cute', caption: 'short black bob, round glasses', proportionRef: true });
    expect(prompt.startsWith('Rules:')).toBe(true);
    expect(prompt).toMatch(/EMPTY HANDS, nothing held/);
    expect(prompt).toMatch(/round glasses/);
    expect(prompt).toMatch(/EXACTLY 4\.5 heads tall/);
    expect(prompt).toMatch(/NOT tall: no long legs/);
    expect(prompt).toMatch(/LAST reference picture \(a grey silhouette\) is ONLY a proportion guide/);
    expect(prompt).toMatch(/gothic mystic/);
    expect(prompt).toMatch(/clearly a cat: real pointed triangular cat ears/);
    expect(prompt).toMatch(/KEY bright strawberry red/);
    expect(prompt).toMatch(/SATURATED rich colours, never pale, watercolour or coloured-pencil/);
    expect(prompt).toMatch(/Clearly CUTE cut/);
    expect(uncut).toBe(prompt.length);
    expect(key).not.toBe('red');
  });

  it('no role words and nothing held in any look; the animal form varies over the 8', () => {
    for (const t of LOOKS_V3) {
      expect(`${t.design} ${t.signature} ${t.pose}`).not.toMatch(ROLE_WORDS);
      expect(t.pose).not.toMatch(/\bholding\b|\bholds\b/);
    }
    expect(new Set(LOOKS_V3.map((t) => t.animal)).size).toBe(4);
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
    const tall = lookGachaPromptV3({ archetype: 'earth-v3-street', colour: 'blue', animal: 'fox', photo: true, lean: 'mix', body: 'tall', proportionRef: true }).prompt;
    expect(tall).toMatch(/6\.5 heads/);
    expect(tall).not.toMatch(/4\.5 heads/);
  });

  it('おまかせ animal: one per look from the list; words without a photo', () => {
    const a = lookGachaPromptV3({ archetype: 'mars-v3-stage', colour: 'omakase', animal: 'omakase', photo: false, wish: 'a tall girl with a ponytail', lean: 'cute', variant: 2 }).prompt;
    expect(a).toMatch(/clearly a fox/);
    expect(a).toMatch(/a tall girl with a ponytail/);
    expect(a).toMatch(/planet's own palette/);
    expect(() => lookGachaPromptV3({ archetype: 'mars-v2-knight', colour: 'red', photo: true, lean: 'cool' })).toThrow();
  });
});
