/**
 * Client 2026-12-08, own-look gacha v3 samples (design/look-v3-queue.json → design/cast/look-v3/), painted by the art
 * workflow (scripts/ui-art/paint.mjs) from FICTIONAL synthetic portraits only (design/style-samples/human/ref-*.jpg —
 * never real photos), with the app's own v3 prompt builder, on the production painter (Seedream 5.0 Flash, 1248×1664):
 *
 *  v3-*      the 8 looks with the member's animal at 4.5 heads (the grey silhouette design/look-v3/proportion-45.png as
 *            the last reference, like the API) — 2 colour/planet combos × 2 animals;
 *  v3t-*     the same people and looks at 6–7 heads (no silhouette): the head-ratio comparison;
 *  an-*      the other safe animals, two looks each (real ears; ear headband), to see which render reliably;
 *  sh-*      the pilot: GPT-Image-2.5 Sunburst, all 8 looks on ONE 2880×1920 sheet (720×960 a look), with a margin
 *            rule, split by scripts/look-lab/v3-split.py (falls back to Flash when a figure is not found);
 *  v3b-*     the one iteration on the weakest set (`npx tsx scripts/look-lab/mk-v3-queue.ts iterate <set>`).
 *
 *   npx --yes tsx@4.19.2 scripts/look-lab/mk-v3-queue.ts [iterate]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { lookGachaPromptV3, lookV3AnimalLine, lookV3BodyLine, lookV3PaletteLine } from '../../packages/ai/src/prompts/lookGachaV3';
import { LOOK_GACHA_MODEL, LOOK_GACHA_SIZE } from '../../packages/shared/src/lookGacha';
import { leanOf, PLANET_FLAVOURS } from '../../packages/shared/src/lookGachaV2';
import { gachaV3ArchetypesOf, lookAnimal, LOOKS_V3, type LookBody } from '../../packages/shared/src/lookGachaV3';

const D = 'design/cast/look-v3';
const Q = 'design/look-v3-queue.json';
const GPT = 'openai:gpt-image@2.5-sunburst';
const SHAPE = 'design/look-v3/proportion-45.png';
const PEOPLE = {
  b: { ja: '16歳・男の子', caption: 'short dark brown messy hair, black rectangular glasses, a slim face', guess: 'masc' as const },
  c: { ja: '18歳・女の子', caption: 'a short ash-pink dyed bob, small silver hoop earrings, a heart-shaped face', guess: 'fem' as const },
  e: { ja: '20歳・中性的', caption: 'a sleek jaw-length black-and-teal two-tone wolf cut, one small black ear cuff, a narrow face', guess: 'neutral' as const },
};
type P = keyof typeof PEOPLE;
const ref = (p: P) => `design/style-samples/human/ref-${p}.jpg`;
const [W, H] = LOOK_GACHA_SIZE;

const old = existsSync(Q) ? (JSON.parse(readFileSync(Q, 'utf8')) as { items: Record<string, unknown>[] }) : { items: [] };
const items: Record<string, unknown>[] = [];
const add = (x: Record<string, unknown>) => items.push({ always: false, size: [x.w, x.h], ...x });

/** the sets: person × colour/planet × animal (the v2 sets of the same people beside them in the contact sheet) */
export const V3_SETS: [P, string, string, string][] = [
  ['b', 'blue', 'neptune', 'cat'],
  ['c', 'blue', 'neptune', 'fox'],
  ['c', 'white', 'earth', 'rabbit'],
  ['e', 'white', 'earth', 'bear'],
];

function set(tag: string, person: P, colour: string, planet: string, animal: string, body: LookBody, only?: string[]) {
  const p = PEOPLE[person];
  const lean = leanOf(undefined, p.guess);
  gachaV3ArchetypesOf(planet).forEach((a, i) => {
    if (only && !only.some((x) => a.id.endsWith(`-${x}`))) return;
    const withShape = body === 'sd45';
    const { prompt } = lookGachaPromptV3({ archetype: a.id, colour, animal, photo: true, lean, caption: p.caption, variant: i, body, proportionRef: withShape });
    add({
      id: `${tag}-${person}-${colour}-${planet}-${animal}-${String(i + 1).padStart(2, '0')}`,
      ja: `${p.ja} ${colour}/${planet} ${animal} ${a.id.split('-v3-')[1]} ${body}`,
      model: LOOK_GACHA_MODEL,
      w: W,
      h: H,
      refs: withShape ? [ref(person), SHAPE] : [ref(person)],
      prompt,
    });
  });
}

/** the pilot: the 8 looks on one 4×2 sheet, every figure in its own 720×960 cell with a clear margin */
function sheet(person: P, colour: string, planet: string, animal: string) {
  const p = PEOPLE[person];
  const lean = leanOf(undefined, p.guess);
  const f = PLANET_FLAVOURS[planet];
  const { key } = lookGachaPromptV3({ archetype: `${planet}-v3-${LOOKS_V3[0].id}`, colour, animal, photo: true, lean, caption: p.caption });
  const a = lookAnimal(animal)!;
  // the painter keeps 3,000 characters: each look in short, its animal form in a few words
  const form = { ears: "real ears + tail", hood: "ears on the hood", hoodtail: "ears on the hood + tail", headband: "ear headband + tail", tail: "real ears + BIG tail" } as const;
  const looks = LOOKS_V3.map((t, i) => `${i + 1}) ${t.design.split(':')[1]?.split(',').slice(0, 2).join(',').trim()} [${form[t.animal]}]`).join('; ');
  void lookV3AnimalLine;
  const cut = lean === 'cute' ? 'Cute cut: skirts or short dresses, frills, bows (two of the eight unisex).' : lean === 'cool' ? 'Cool cut: sharp, trousers, boots.' : 'Unisex cut.';
  add({
    id: `sh-${person}-${colour}-${planet}-${animal}`,
    ja: `${p.ja} ${colour}/${planet} ${animal} 8体を1枚 (GPT)`,
    model: GPT,
    quality: 'medium',
    w: 2880,
    h: 1920,
    refs: [ref(person), SHAPE],
    prompt:
      `A character sheet: the SAME person drawn 8 times in a 4×2 grid of eight equal invisible cells (each 720×960), 8 different outfits, each FULL BODY head to shoes, centred in its own cell. ` +
      `MARGIN RULE: every figure stays fully inside its cell with at least 60 px of empty background on every side; no figure, hair, ear, tail or cape touches or crosses into a neighbouring cell or the picture edge; feet never cut off. ` +
      `Flat solid pure ${key} background edge to edge, no floor, shadows or dividing lines; nothing on the characters that colour. No text or logos; modest; original designs. EMPTY HANDS: nothing held, no hats or helmets. ` +
      `Draw (never photograph) the person in the FIRST reference picture like a skilled caricature illustrator so friends say "that's them": hairstyle, hair colour, glasses, skin tone (never lightened), face shape, eyes. This person: ${p.caption}. ` +
      `${lookV3BodyLine('sd45', true)} ` +
      `The 8 looks, each with ${a.ears} and ${a.tail} as marked, clearly a ${animal}: ${looks}. ${cut} Subtle planet flavour: ${f.materials}. ` +
      `${lookV3PaletteLine(colour, 'the main piece of each look', 0, f.own)} ` +
      'Crisp Japanese anime cel shading, clean confident lineart, saturated rich colours, hard-edged shadows one step deeper, bright rim light; relaxed confident poses.',
  });
}

const mode = process.argv[2];
{
  // the pilot first (cheap, and paint.mjs works in order)
  sheet('b', 'blue', 'neptune', 'cat');
  sheet('c', 'white', 'earth', 'rabbit');
  for (const [p, c, pl, an] of V3_SETS) set('v3', p, c, pl, an, 'sd45');
  set('v3t', 'b', 'blue', 'neptune', 'cat', 'tall');
  set('v3t', 'c', 'white', 'earth', 'rabbit', 'tall');
  for (const an of ['dog', 'wolf', 'panda', 'squirrel']) set('an', 'e', 'green', 'pluto', an, 'sd45', ['gothic', 'stage']);
}
if (mode === 'iterate') {
  // the same list (painted ids are skipped, the rest take the current prompts) + the iteration on the weakest set
  const [p, c, pl, an] = (process.argv[3] ?? 'e-white-earth-bear').split('-') as [P, string, string, string];
  set('v3b', p, c, pl, an, 'sd45');
}
void old;

writeFileSync(
  Q,
  JSON.stringify(
    {
      note: '依頼主 2026-12-08：自分の姿のガチャ v3（動物・見た目だけ・手に何も持たない・くっきりした色・4.5頭身）。架空の人物（合成）だけ。v3 = 4.5頭身、v3t = 6〜7頭身の比較、an = ほかの動物、sh = GPT の8体1枚（試し）。',
      dir: `../../../${D}`,
      png: false,
      always: '',
      redo: [],
      ledger: `${D}/costs.md`,
      budgetYen: 250,
      expectYen: 0,
      items,
    },
    null,
    2,
  ) + '\n',
);
console.log(`${items.length} items`);
