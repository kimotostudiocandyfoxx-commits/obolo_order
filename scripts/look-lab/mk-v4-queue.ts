/**
 * Client 2026-12-09, own-look gacha v3 rework "hood + sunglasses" (shared lookGachaV3.ts LOOKS_V3), samples
 * (design/look-v4-queue.json → design/cast/look-v4/), painted by the art workflow (scripts/ui-art/paint.mjs) from FICTIONAL
 * synthetic portraits only (design/style-samples/human/ref-*.jpg — never real photos), with the app's own v3 prompt
 * builder, on the production painter (Seedream 5.0 Flash), 4.5 heads with the grey silhouette as the last reference:
 *
 *  hs-*   the 8 hood + sunglasses looks, the same 4 sets as profile-looks-3 (person × colour/planet × animal);
 *  hsb-*  the one iteration on the weakest set (`npx tsx scripts/look-lab/mk-v4-queue.ts iterate <p-colour-planet-animal>`).
 *
 *   npx --yes tsx@4.19.2 scripts/look-lab/mk-v4-queue.ts [iterate <set>]
 */
import { writeFileSync } from 'node:fs';
import { lookGachaPromptV3 } from '../../packages/ai/src/prompts/lookGachaV3';
import { LOOK_GACHA_MODEL, LOOK_GACHA_SIZE } from '../../packages/shared/src/lookGacha';
import { leanOf } from '../../packages/shared/src/lookGachaV2';
import { gachaV3ArchetypesOf } from '../../packages/shared/src/lookGachaV3';

const D = 'design/cast/look-v4';
const Q = 'design/look-v4-queue.json';
const SHAPE = 'design/look-v3/proportion-45.png';
const PEOPLE = {
  b: { ja: '16歳・男の子', caption: 'short dark brown messy hair, black rectangular glasses, a slim face', guess: 'masc' as const },
  c: { ja: '18歳・女の子', caption: 'a short ash-pink dyed bob, small silver hoop earrings, a heart-shaped face', guess: 'fem' as const },
  e: { ja: '20歳・中性的', caption: 'a sleek jaw-length black-and-teal two-tone wolf cut, one small black ear cuff, a narrow face', guess: 'neutral' as const },
};
type P = keyof typeof PEOPLE;
const ref = (p: P) => `design/style-samples/human/ref-${p}.jpg`;
const [W, H] = LOOK_GACHA_SIZE;

const items: Record<string, unknown>[] = [];

export const V4_SETS: [P, string, string, string][] = [
  ['b', 'blue', 'neptune', 'cat'],
  ['c', 'blue', 'neptune', 'fox'],
  ['c', 'white', 'earth', 'rabbit'],
  ['e', 'white', 'earth', 'bear'],
];

function set(tag: string, person: P, colour: string, planet: string, animal: string) {
  const p = PEOPLE[person];
  const lean = leanOf(undefined, p.guess);
  gachaV3ArchetypesOf(planet).forEach((a, i) => {
    const { prompt } = lookGachaPromptV3({ archetype: a.id, colour, animal, photo: true, lean, caption: p.caption, variant: i, body: 'sd45', proportionRef: true });
    items.push({
      always: false,
      size: [W, H],
      id: `${tag}-${person}-${colour}-${planet}-${animal}-${String(i + 1).padStart(2, '0')}`,
      ja: `${p.ja} ${colour}/${planet} ${animal} ${a.id.split('-v3-')[1]}`,
      model: LOOK_GACHA_MODEL,
      w: W,
      h: H,
      refs: [ref(person), SHAPE],
      prompt,
    });
  });
}

for (const [p, c, pl, an] of V4_SETS) set('hs', p, c, pl, an);
if (process.argv[2] === 'iterate') {
  // painted ids are skipped by paint.mjs; the iteration takes the current prompts
  const [p, c, pl, an] = (process.argv[3] ?? 'e-white-earth-bear').split('-') as [P, string, string, string];
  set('hsb', p, c, pl, an);
}

writeFileSync(
  Q,
  JSON.stringify(
    {
      note: '依頼主 2026-12-09：自分の姿のガチャ v3 の作り直し（フード＋サングラス、落ち着いた色に1色だけ差し色、4.5頭身）。架空の人物（合成）だけ。hs = 8つの見た目、hsb = いちばん弱い組の改善1回。',
      dir: `../../../${D}`,
      png: false,
      always: '',
      redo: [],
      ledger: `${D}/costs.md`,
      budgetYen: 200,
      expectYen: 0,
      items,
    },
    null,
    2,
  ) + '\n',
);
console.log(`${items.length} items`);
