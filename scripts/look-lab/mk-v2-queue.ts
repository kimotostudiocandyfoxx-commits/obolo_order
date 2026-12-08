/**
 * Client 2026-12-08: the queue of v1-vs-v2 samples of the own-look gacha (design/look-v2-samples-queue.json), painted by
 * the art workflow (scripts/ui-art/paint.mjs) on the PRODUCTION painter (Seedream 5.0 Flash, 1248×1664) from FICTIONAL
 * synthetic portraits (design/style-samples/human/ref-*.jpg — never real photos), with the app's own prompt builders.
 *
 *   npx --yes tsx@4.19.2 scripts/look-lab/mk-v2-queue.ts
 *
 * The v2 identity caption and style guess are written here from each synthetic person's own description (the app writes
 * them with one vision call on Runware Gemini at painting time; that path is unit-tested, not exercised here).
 */
import { writeFileSync } from 'node:fs';
import { lookGachaPrompt } from '../../packages/ai/src/prompts/lookGacha';
import { lookGachaPromptV2, type LookLikeness } from '../../packages/ai/src/prompts/lookGachaV2';
import { gachaArchetypesOf, LOOK_GACHA_MODEL, LOOK_GACHA_SIZE } from '../../packages/shared/src/lookGacha';
import { gachaV2ArchetypesOf, leanOf } from '../../packages/shared/src/lookGachaV2';

const D = 'design/cast/look-v2-samples';
const PEOPLE = {
  b: { ja: '16歳・男の子', caption: 'short dark brown messy hair, black rectangular glasses, a slim face', guess: 'masc' as const },
  c: { ja: '18歳・女の子', caption: 'a short ash-pink dyed bob, small silver hoop earrings, a heart-shaped face', guess: 'fem' as const },
  e: { ja: '20歳・中性的', caption: 'a sleek jaw-length black-and-teal two-tone wolf cut, one small black ear cuff, a narrow face', guess: 'neutral' as const },
};
type P = keyof typeof PEOPLE;
const COMBOS = { c1: ['red', 'saturn'], c2: ['blue', 'neptune'], c3: ['white', 'earth'], c4: ['yellow', 'jupiter'] } as const;
type C = keyof typeof COMBOS;

const items: Record<string, unknown>[] = [];
const [w, h] = LOOK_GACHA_SIZE;
const add = (id: string, ja: string, prompt: string, person: P) =>
  items.push({ id, ja, model: LOOK_GACHA_MODEL, w, h, size: [w, h], always: false, refs: [`design/style-samples/human/ref-${person}.jpg`], prompt });

function v2Set(person: P, combo: C, likeness: LookLikeness = 'just', only?: string[], round?: 'fix') {
  const [colour, planet] = COMBOS[combo];
  const p = PEOPLE[person];
  const lean = leanOf(undefined, p.guess);
  gachaV2ArchetypesOf(planet).forEach((a, i) => {
    if (only && !only.some((o) => a.id.endsWith(o))) return;
    const { prompt } = lookGachaPromptV2({ archetype: a.id, colour, photo: true, lean, caption: p.caption, likeness, variant: i });
    const tag = round ? `-${round}` : likeness === 'just' ? '' : `-${likeness}`;
    add(`v2-${person}-${combo}${tag}-${String(i + 1).padStart(2, '0')}`, `v2 ${p.ja} ${colour}/${planet} ${a.ja}${tag}`, prompt, person);
  });
}
function v1Set(person: P, combo: C) {
  const [colour, planet] = COMBOS[combo];
  gachaArchetypesOf(planet).forEach((a, i) => {
    const { prompt } = lookGachaPrompt({ archetype: a.id, colour, photo: true });
    add(`v1-${person}-${combo}-${String(i + 1).padStart(2, '0')}`, `v1 ${PEOPLE[person].ja} ${colour}/${planet} ${a.ja}`, prompt, person);
  });
}

// v2: six sets covering the four colour/planet combos across the three people
v2Set('b', 'c1');
v2Set('b', 'c2');
v2Set('c', 'c3');
v2Set('c', 'c4');
v2Set('e', 'c1');
v2Set('e', 'c4');
// v1 (today's generator), one set per person for the side-by-side
v1Set('b', 'c1');
v1Set('c', 'c3');
v1Set('e', 'c4');
// 似せ度: one person, four designs at ふんわり and そっくり (ちょうど is in her v2 set)
v2Set('c', 'c3', 'soft', ['agent', 'idol', 'beast', 'scholar']);
v2Set('c', 'c3', 'close', ['agent', 'idol', 'beast', 'scholar']);
// review round 2: the weakest set (blue on Neptune read as one colour) again, after the palette fix (no navy base under
// a blue key; the planet theme in shapes, not extra colour). Earlier items keep their painted pictures (paint.mjs skips them).
v2Set('b', 'c2', 'just', undefined, 'fix');

writeFileSync(
  'design/look-v2-samples-queue.json',
  JSON.stringify(
    {
      note: '依頼主 2026-12-08：自分の姿のガチャ v2（ユニークだけどかっこいい／かわいい、色は差し色、男女兼用）の見本。架空の人物（合成）だけ。本番と同じ Seedream 5.0 Flash。v1（いまの作り方）と並べる。',
      dir: `../../../${D}`,
      png: false,
      always: '',
      redo: [],
      ledger: `${D}/costs.md`,
      maxYen: 400,
      expectYen: 4,
      items,
    },
    null,
    2,
  ) + '\n',
);
console.log(`${items.length} items`);
