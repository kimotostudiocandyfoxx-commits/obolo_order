/** the longest v3 prompt over every look × planet × animal × colour × lean (client 2026-12-08: must fit the 2,600 cap uncut) */
import { lookGachaPromptV3 } from '../../packages/ai/src/prompts/lookGachaV3';
import { GACHA_COLOUR_IDS } from '../../packages/shared/src/lookGacha';
import { GACHA_V3_PLANETS, LOOK_ANIMAL_IDS } from '../../packages/shared/src/lookGachaV3';

let max = 0;
let at = '';
for (const p of GACHA_V3_PLANETS)
  for (const a of p.archetypes)
    for (const animal of LOOK_ANIMAL_IDS)
      for (const colour of GACHA_COLOUR_IDS)
        for (const lean of ['cool', 'cute', 'mix'] as const) {
          const r = lookGachaPromptV3({ archetype: a.id, colour, animal, photo: true, lean, caption: 'x'.repeat(200), variant: 7, proportionRef: true });
          if (r.uncut > max) [max, at] = [r.uncut, `${a.id} ${animal} ${colour} ${lean}`];
        }
console.log(max, at);
