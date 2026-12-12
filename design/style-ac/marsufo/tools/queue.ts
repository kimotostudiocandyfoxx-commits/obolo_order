// Builds design/style-ac-marsufo-queue.json (client 2026-12-12: 火星もミニキャラの方が合うかも): the 8 synthetic test
// people's production Mars mini — the chibi riding a UFO saucer (planetFigurePrompt('mars'), Qwen-Image, the butterfly
// style refs), the same as production paints. Run: npx --yes tsx@4.19.2 design/style-ac/marsufo/tools/queue.ts
import { writeFileSync } from 'node:fs';
import { planetFigurePrompt } from '../../../../packages/ai/src/prompts/planetFigures';

const PP = ['p1-teen-girl', 'p2-teen-boy', 'p3-woman-20s', 'p4-man-20s', 'p5-woman-40s', 'p6-man-50s', 'p7-woman-70s', 'p8-nb-20s'];
const REF = 'design/style-ac/mini-users/refs';
const items = PP.map((p) => ({
  id: `fig/${p}__mars`,
  model: 'alibaba:qwen-image@2.1-turbo',
  w: 1024,
  h: 1024,
  size: [1024, 1024],
  refs: [`${REF}/look-${p}.jpg`, `${REF}/bstyle-1.jpg`, `${REF}/bstyle-2.jpg`],
  prompt: planetFigurePrompt('mars'),
  cut: true,
}));
writeFileSync(
  'design/style-ac-marsufo-queue.json',
  JSON.stringify(
    {
      note: '依頼主 2026-12-12：火星の人を UFO に乗ったミニ（本番の作り方）にした見本。試しの8人（架空）。',
      dir: '../../../design/style-ac/marsufo',
      png: true,
      always: 'No text, no labels, no letters, no numbers, no logos.',
      maxYen: 40,
      expectYen: 3,
      redo: [],
      ledger: 'design/style-ac/costs.md',
      items,
    },
    null,
    2,
  ) + '\n',
);
console.log(items.length, 'items');
