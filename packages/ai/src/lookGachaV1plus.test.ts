import { GACHA_PALETTE, GACHA_V1PLUS_DESIGNS } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { LOOK_GACHA_V1PLUS_PROMPT_MAX, lookGachaPromptV1plus, V1PLUS_COSTUMES } from './prompts/lookGachaV1plus';
import { V1PLUS_COSTUMES_MORE } from './prompts/lookGachaV1plusMore';

describe('v1plus prompt (client 2026-12-09)', () => {
  it('every design has its words; rules first; the colour only as an accent; under the cap for every colour', () => {
    expect([...Object.keys(V1PLUS_COSTUMES), ...Object.keys(V1PLUS_COSTUMES_MORE)].sort()).toEqual(GACHA_V1PLUS_DESIGNS.map((d) => d.id).sort());
    for (const d of GACHA_V1PLUS_DESIGNS) {
      for (const c of GACHA_PALETTE) {
        const { prompt, key } = lookGachaPromptV1plus({ archetype: d.id, colour: c.id, photo: true, caption: 'short dark brown messy hair, black rectangular glasses, a slim face' });
        expect(prompt.startsWith('Rules first:')).toBe(true);
        expect(prompt.length, `${d.id} ${c.id}`).toBeLessThanOrEqual(LOOK_GACHA_V1PLUS_PROMPT_MAX);
        expect(d.avoidKeys ?? []).not.toContain(key);
        if (c.words) expect(prompt).toContain('ONLY an accent');
      }
    }
  });
});
