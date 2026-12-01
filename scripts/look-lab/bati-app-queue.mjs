#!/usr/bin/env node
/**
 * The food gacha as the app paints it (client 2026-12-01): the app's own forms (packages/ai decideBatiForms — without a
 * model the food's hash; a preset food its hand-made four) and its own prompts (batiFormPrompt, the rules first, each
 * form on its key colour) for one food, written as a bati-flash queue (design/look-lab/bati-app-queue.json): the lab
 * workflow paints the four at once on Seedream 5.0 Flash at the app's 1024 px and cuts each by the model, timed and costed.
 *   pnpm --filter @obolo/ai build && node scripts/look-lab/bati-app-queue.mjs おにぎり
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const ai = req('../../packages/ai/dist/index.js');
const KEY_WORDS = {
  green: 'pure chroma-key green (#00FF00)',
  magenta: 'pure magenta (#FF00FF)',
  blue: 'pure chroma-key blue (#0000FF)',
  red: 'pure red (#FF0000)',
  cyan: 'pure cyan (#00FFFF)',
};
const food = process.argv[2] ?? 'おにぎり';
const id = process.argv[3] ?? 'app';
const { forms, by } = await ai.decideBatiForms(undefined, food, 'food');
const pull = { id, items: forms.map((f, i) => ({ id: `${id}-${i + 1}-${f.shape}`, name: f.name, prompt: ai.batiFormPrompt(food, f, KEY_WORDS[f.key], 'food') })) };
writeFileSync(
  'design/look-lab/bati-app-queue.json',
  JSON.stringify(
    {
      note: `The food gacha as the app paints it: ${food} (${by}) — the app's forms and prompts (scripts/look-lab/bati-app-queue.mjs), painted and cut by scripts/look-lab/bati-flash.mjs`,
      batiFlash: true,
      out: 'design/look-lab/bati-app',
      redo: [],
      model: 'bytedance:seedream@5.0-flash',
      sizes: [[1024, 1024], [1280, 1280], [1536, 1536]],
      pulls: [pull],
    },
    null,
    2,
  ) + '\n',
);
console.log(food, by, pull.items.map((x) => `${x.id} ${x.name} (${x.prompt.length} chars)`).join('\n'));
