/** print one v3 prompt and its length (client 2026-12-08): npx --yes tsx@4.19.2 scripts/look-lab/v3-prompt.ts [archetype] [animal] [body] */
import { lookGachaPromptV3 } from '../../packages/ai/src/prompts/lookGachaV3';
import type { LookBody } from '../../packages/shared/src/lookGachaV3';

const r = lookGachaPromptV3({
  archetype: process.argv[2] ?? 'neptune-v3-society',
  colour: 'blue',
  animal: process.argv[3] ?? 'cat',
  photo: true,
  lean: 'cool',
  caption: 'short dark brown messy hair, black rectangular glasses, a slim face',
  variant: 5,
  body: (process.argv[4] as LookBody) ?? 'sd45',
  proportionRef: true,
});
console.log(r.prompt.length, r.key);
console.log(r.prompt);
