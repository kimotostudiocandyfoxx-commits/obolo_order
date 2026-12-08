import { describe, expect, it } from 'vitest';
import { LOOK_GACHA_PROMPT_MAX } from './prompts/lookGacha';
import { lookGachaPromptV2, parseLookCaption } from './prompts/lookGachaV2';

describe('own-look gacha v2 prompt (client 2026-12-08)', () => {
  it('rules first, the key, the person, the nuance in the planet, the palette, the avoid line — under the cap', () => {
    const { prompt, key } = lookGachaPromptV2({ archetype: 'saturn-v2-witch', colour: 'red', photo: true, lean: 'cute', caption: 'short black bob with straight fringe, round glasses' });
    expect(prompt.startsWith('Rules first')).toBe(true);
    expect(prompt).toMatch(/moon witch/);
    expect(prompt).toMatch(/vinyl-record/); // Saturn's flavour
    expect(prompt).toMatch(/KEY colour bright strawberry red/);
    expect(prompt).toMatch(/round glasses/);
    expect(prompt).toMatch(/cute way/);
    expect(prompt).toMatch(/head-to-toe single-colour/);
    expect(prompt.length).toBeLessThanOrEqual(LOOK_GACHA_PROMPT_MAX);
    expect(key).not.toBe('red');
  });

  it('unisex designs ignore the lean; the playful one gets the planet prop', () => {
    expect(lookGachaPromptV2({ archetype: 'mars-v2-scholar', colour: 'blue', photo: true, lean: 'cool' }).prompt).toMatch(/Styled unisex/);
    expect(lookGachaPromptV2({ archetype: 'mars-v2-pilot', colour: 'blue', photo: true, lean: 'cool' }).prompt).toMatch(/popcorn/);
  });

  it('似せ度 changes how strongly the photo is followed; skin tone is never lightened', () => {
    const soft = lookGachaPromptV2({ archetype: 'earth-v2-agent', colour: 'black', photo: true, lean: 'mix', likeness: 'soft' }).prompt;
    const close = lookGachaPromptV2({ archetype: 'earth-v2-agent', colour: 'black', photo: true, lean: 'mix', likeness: 'close' }).prompt;
    expect(soft).toMatch(/inspired by/);
    expect(close).toMatch(/faithful anime likeness/);
    expect(close).toMatch(/never lightened/);
  });

  it('the caption reader keeps only a short caption and a 3-way guess', () => {
    expect(parseLookCaption('{"caption":"long brown hair","presentation":"fem"}')).toEqual({ caption: 'long brown hair', presentation: 'fem' });
    expect(parseLookCaption('no json').presentation).toBe('neutral');
    expect(parseLookCaption('{"caption":"x","presentation":"other"}').presentation).toBe('neutral');
  });
});
