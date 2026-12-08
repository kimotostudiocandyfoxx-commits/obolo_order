/**
 * Client 2026-12-09, own-look gacha "v1plus" (shared lookGachaV1plus.ts): the curation pilot for Saturn and Earth
 * (design/look-v1plus-queue.json → design/cast/look-v1plus/), painted by the art workflow (scripts/ui-art/paint.mjs) from
 * FICTIONAL synthetic portraits only (design/style-samples/human/ref-*.jpg — never real photos), with the app's own
 * v1plus prompt builder, on the production painter (Seedream 5.0 Flash).
 *
 * Every candidate design is painted on two people: the cool designs on b (boy) and e (neutral), the cute ones on c (girl)
 * and e — so each design is judged on two faces before it is kept. Colours differ per planet to test the accent rule.
 *
 *   npx --yes tsx@4.19.2 scripts/look-lab/mk-v1plus-queue.ts [round2 <design-id,…>]
 *   (round2: repaint the named designs, as written now, as `r2-…` ids)
 */
import { writeFileSync } from 'node:fs';
import { lookGachaPromptV1plus } from '../../packages/ai/src/prompts/lookGachaV1plus';
import { LOOK_GACHA_MODEL, LOOK_GACHA_SIZE } from '../../packages/shared/src/lookGacha';
import { GACHA_V1PLUS_DESIGNS } from '../../packages/shared/src/lookGachaV1plus';

const D = 'design/cast/look-v1plus';
const Q = 'design/look-v1plus-queue.json';
export const PEOPLE = {
  b: { ja: '16歳・男の子', caption: 'short dark brown messy hair, black rectangular glasses, a slim face' },
  c: { ja: '18歳・女の子', caption: 'a short ash-pink dyed bob, small silver hoop earrings, a heart-shaped face' },
  e: { ja: '20歳・中性的', caption: 'a sleek jaw-length black-and-teal two-tone wolf cut, one small black ear cuff, a narrow face' },
};
type P = keyof typeof PEOPLE;
/** the member colour per planet and person (the accent rule tested on several colours) */
export const COLOURS: Record<string, Record<P, string>> = {
  saturn: { b: 'red', c: 'pink', e: 'yellow' },
  earth: { b: 'blue', c: 'white', e: 'green' },
};
const ref = (p: P) => `design/style-samples/human/ref-${p}.jpg`;
const [W, H] = LOOK_GACHA_SIZE;

const items: Record<string, unknown>[] = [];
function paint(tag: string, designId: string) {
  const d = GACHA_V1PLUS_DESIGNS.find((x) => x.id === designId);
  if (!d) throw new Error(designId);
  const planet = designId.split('-p-')[0];
  const people: P[] = d.lean === 'cool' ? ['b', 'e'] : ['c', 'e'];
  for (const p of people) {
    const colour = COLOURS[planet][p];
    const { prompt } = lookGachaPromptV1plus({ archetype: d.id, colour, photo: true, caption: PEOPLE[p].caption });
    items.push({ always: false, size: [W, H], id: `${tag}${d.id}--${p}-${colour}`, ja: `${PEOPLE[p].ja} ${colour} ${d.ja}`, model: LOOK_GACHA_MODEL, w: W, h: H, refs: [ref(p)], prompt });
  }
}

for (const d of GACHA_V1PLUS_DESIGNS) if (Object.keys(COLOURS).some((pl) => d.id.startsWith(`${pl}-p-`))) paint('', d.id);
if (process.argv[2] === 'round2') for (const id of (process.argv[3] ?? '').split(',').filter(Boolean)) paint('r2-', id);

writeFileSync(
  Q,
  JSON.stringify(
    {
      note: '依頼主 2026-12-09：自分の姿のガチャ v1 をよくする（v1plus）。土星と地球の試し：候補をぜんぶ2人に描いて厳選する。架空の人物（合成）だけ。r2- = 書き直した候補の描き直し。',
      dir: `../../../${D}`,
      png: false,
      always: '',
      redo: [],
      ledger: `${D}/costs.md`,
      budgetYen: 400,
      expectYen: 3,
      items,
    },
    null,
    2,
  ) + '\n',
);
console.log(`${items.length} items`);
