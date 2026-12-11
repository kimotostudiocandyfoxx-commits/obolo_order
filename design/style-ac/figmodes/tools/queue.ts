// Builds design/style-ac-figmodes-queue.json: the 8 synthetic test people's production figures for the per-planet
// home modes (Mars riders on GPT Sunburst, Saturn kororin balls and Venus/Pluto/Neptune minis on Qwen) and Mercury's
// night stage (AC, two variants). Run: npx --yes tsx@4.19.2 design/style-ac/figmodes/tools/queue.ts
import { writeFileSync, readFileSync } from 'node:fs';
import { marsRiderPrompt } from '../../../../packages/ai/src/prompts/marsRider';
import { planetFigurePrompt } from '../../../../packages/ai/src/prompts/planetFigures';

const PP = ['p1-teen-girl', 'p2-teen-boy', 'p3-woman-20s', 'p4-man-20s', 'p5-woman-40s', 'p6-man-50s', 'p7-woman-70s', 'p8-nb-20s'];
const COL = ['pink', 'red', 'sky', 'green', 'purple', 'orange', 'yellow', 'blue'];
const REF = 'design/style-ac/mini-users/refs';
const look = (p: string) => `${REF}/look-${p}.jpg`;
const items: unknown[] = [];

const homes = JSON.parse(readFileSync('design/style-ac-homes-queue.json', 'utf8'));
const merc = homes.items.find((x: { id: string }) => x.id === 'stage/mercury-a');
const night = (merc.prompt as string)
  .replace(
    /Huge bright sun haze, an aurora ribbon in the sky[^.]*\./,
    'It is NIGHT: a deep indigo and violet starry night sky filled with a huge, bright, flowing AURORA (curtains of emerald green, cyan and soft violet light) reflected in the sea, a big glowing moon low on the horizon, faraway tiny islands with warm lantern lights, small glowing sailing ships made of light far away like music notes, bioluminescent sparkles on the water.',
  )
  .replace('Colours: turquoise, aquamarine, white and warm sunlight gold.', 'Colours: deep indigo night, aurora emerald and cyan, violet, with small warm lantern-gold accents; the island house windows glow warmly. The foreground sand and shallow water are softly lit by the aurora and moonlight so figures standing there still read clearly, and glowing boats on the water will stand out against the dark sea.');
for (const v of ['a', 'b']) items.push({ ...merc, id: `stage/mercury-night-${v}`, prompt: night, refs: v === 'a' ? merc.refs : [...merc.refs].reverse() });

PP.forEach((p, i) => {
  items.push({ id: `rider/${p}`, model: 'openai:gpt-image@2.5-sunburst', w: 1024, h: 1536, size: [1024, 1536], refs: [look(p)], prompt: marsRiderPrompt(COL[i]), cut: true });
  items.push({ id: `fig/${p}__saturnBall`, model: 'alibaba:qwen-image@2.1-turbo', w: 1024, h: 1024, size: [1024, 1024], refs: [look(p), 'apps/api/assets/kororin-style-dot.jpg'], prompt: planetFigurePrompt('saturnBall'), cut: true });
  for (const s of ['venus', 'pluto', 'neptune'] as const)
    items.push({ id: `fig/${p}__${s}`, model: 'alibaba:qwen-image@2.1-turbo', w: 1024, h: 1024, size: [1024, 1024], refs: [look(p), `${REF}/bstyle-1.jpg`, `${REF}/bstyle-2.jpg`], prompt: planetFigurePrompt(s), cut: true });
});

writeFileSync(
  'design/style-ac-figmodes-queue.json',
  JSON.stringify(
    {
      note: '依頼主 2026-12-11：惑星ごとの人の見せ方（月＝等身大／土星＝コロリン／水星・火星＝専用の船と台／ほか＝ミニ＋なじませ加工）の見本。試しの8人（架空）。水星は夜とオーロラのステージ。',
      dir: '../../../design/style-ac/figmodes',
      png: true,
      always: 'No text, no labels, no letters, no numbers, no logos.',
      maxYen: 220,
      expectYen: 4,
      redo: [],
      ledger: 'design/style-ac/costs.md',
      items,
    },
    null,
    2,
  ) + '\n',
);
console.log(items.length, 'items');
