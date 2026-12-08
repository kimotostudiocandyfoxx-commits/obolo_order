/**
 * Client 2026-12-08, own-look gacha v2 round 2 (design/look-v2-round2-queue.json → design/cast/look-v2-round2/), painted
 * by the art workflow (scripts/ui-art/paint.mjs) from FICTIONAL synthetic portraits only (design/style-samples/human/
 * ref-*.jpg — never real photos), with the app's own prompt builder:
 *
 *  r2-*      the production painter (Seedream 5.0 Flash, 1248×1664) after the round-2 prompt (warm base under blue,
 *            bold signatures, clearly cute skirts, person first in the prompt);
 *  bo-*      the model bake-off: the same prompts on GPT-Image-2.5 Sunburst (medium / low, one picture each; one 8-up
 *            sheet; one transparent background) and Seedream 5.0 Pro, cut by the background-removal model like the app;
 *  tm-*      the template + partial-edit experiment: master looks with a stand-in face (no person), painted once;
 *            pass 2 (`npx tsx scripts/look-lab/mk-v2-round2-queue.ts edits`) swaps the head to a person: GPT masked edit
 *            (mask = the head box, white = edit) vs Seedream Flash reference edit. The accent recolour is done in code
 *            (scripts/look-lab/v2-recolour.py), not by a model.
 *
 *   npx --yes tsx@4.19.2 scripts/look-lab/mk-v2-round2-queue.ts [edits]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { lookGachaPromptV2 } from '../../packages/ai/src/prompts/lookGachaV2';
import { LOOK_GACHA_MODEL, LOOK_GACHA_SIZE } from '../../packages/shared/src/lookGacha';
import { GACHA_TEMPLATES, gachaPaletteOf, gachaV2ArchetypesOf, leanOf, PLANET_FLAVOURS, type LookLean } from '../../packages/shared/src/lookGachaV2';

const D = 'design/cast/look-v2-round2';
const Q = 'design/look-v2-round2-queue.json';
const GPT = 'openai:gpt-image@2.5-sunburst';
const PRO = 'bytedance:seedream@5.0-pro';
const PEOPLE = {
  b: { ja: '16歳・男の子', caption: 'short dark brown messy hair, black rectangular glasses, a slim face', guess: 'masc' as const },
  c: { ja: '18歳・女の子', caption: 'a short ash-pink dyed bob, small silver hoop earrings, a heart-shaped face', guess: 'fem' as const },
  e: { ja: '20歳・中性的', caption: 'a sleek jaw-length black-and-teal two-tone wolf cut, one small black ear cuff, a narrow face', guess: 'neutral' as const },
};
type P = keyof typeof PEOPLE;
const ref = (p: P) => `design/style-samples/human/ref-${p}.jpg`;
const [W, H] = LOOK_GACHA_SIZE;
// GPT at about the same picture area per look as the app shows (3:4); its cost grows with the size
const GW = 960;
const GH = 1280;

const old = existsSync(Q) ? (JSON.parse(readFileSync(Q, 'utf8')) as { items: { id: string }[] }) : { items: [] };
const items: Record<string, unknown>[] = [];
const add = (x: Record<string, unknown>) => items.push({ always: false, size: [x.w, x.h], ...x });

function set(tag: string, person: P, colour: string, planet: string, o: { model?: string; quality?: string; only?: string[]; w?: number; h?: number; cut?: boolean; background?: string } = {}) {
  const p = PEOPLE[person];
  const lean = leanOf(undefined, p.guess);
  gachaV2ArchetypesOf(planet).forEach((a, i) => {
    if (o.only && !o.only.some((x) => a.id.endsWith(x))) return;
    const { prompt } = lookGachaPromptV2({ archetype: a.id, colour, photo: true, lean, caption: p.caption, variant: i });
    add({
      id: `${tag}-${person}-${colour}-${planet}-${String(i + 1).padStart(2, '0')}`,
      ja: `${p.ja} ${colour}/${planet} ${a.ja}`,
      model: o.model ?? LOOK_GACHA_MODEL,
      ...(o.quality ? { quality: o.quality } : {}),
      ...(o.cut ? { cut: true } : {}),
      ...(o.background ? { background: o.background } : {}),
      w: o.w ?? W,
      h: o.h ?? H,
      refs: [ref(person)],
      prompt,
    });
  });
}

/** the 8 designs of a pull in ONE 4×2 picture (the old sheet layout): the shared parts once, a short line per design */
function sheet(person: P, colour: string, planet: string, tag = 'bo-sheet', w = 1920, h = 1280) {
  const p = PEOPLE[person];
  const lean = leanOf(undefined, p.guess);
  const f = PLANET_FLAVOURS[planet];
  const { key } = lookGachaPromptV2({ archetype: `${planet}-v2-idol`, colour, photo: true, lean, caption: p.caption });
  const pal = gachaPaletteOf(colour, 'the main piece', 0, f.own);
  const designs = GACHA_TEMPLATES.map((t, i) => `${i + 1}) ${t.signature}`).join('; ');
  const cut = lean === 'cute' ? 'Cute cut: skirts or short dresses, frills, bows.' : lean === 'cool' ? 'Cool cut: sharp, trousers, boots.' : 'Unisex cut.';
  add({
    id: `${tag}-${person}-${colour}-${planet}`,
    ja: `${p.ja} ${colour}/${planet} 8体を1枚`,
    model: GPT,
    quality: 'medium',
    w,
    h,
    refs: [ref(person)],
    prompt:
      `A character sheet: the SAME person drawn 8 times in a 4×2 grid, 8 different outfits, each FULL BODY head to shoes, evenly spaced, not overlapping; modest, no text, letters or logos, original designs. ` +
      `Flat solid ${key} background edge to edge, nothing on the characters that colour. Draw (never photograph) the person in the attached photo like a skilled caricature illustrator so friends say "that's them": ` +
      `hairstyle, hair colour, glasses, skin tone (never lightened), face shape, eyes. This person: ${p.caption}. ` +
      `Planet world: ${f.motif}; ${f.materials}. The 8 outfits, each with a bold signature readable at phone size: ${designs}. ${cut} ` +
      `${pal.line} High-end Japanese anime character art, stylish 4.5–5 heads tall, clean lines, cel shading, confident poses.`,
  });
}

/** a master look: a stand-in person with a plain face and simple hair, the head clear of the props (it is swapped later) */
function master(tag: string, archetype: string, lean: LookLean, model: string) {
  const { prompt } = lookGachaPromptV2({
    archetype,
    colour: 'blue',
    photo: false,
    lean,
    wish: 'a young adult, plain neutral face, simple short dark hair; the head and hair kept clear of hats, hoods and props',
  });
  add({ id: `${tag}-${archetype}-${lean}`, ja: `マスター ${archetype} ${lean}`, model, ...(model === GPT ? { quality: 'high', w: GW, h: GH } : { w: W, h: H }), prompt });
}

const MASTERS: [string, LookLean][] = [
  ['neptune-v2-agent', 'cool'],
  ['neptune-v2-witch', 'cute'],
  ['neptune-v2-beast', 'mix'],
];

if (process.argv[2] !== 'edits') {
  // the bake-off first (paint.mjs works in order, so a cost stop leaves the production rows for the next run)
  for (const s of [['b', 'blue', 'neptune'], ['c', 'white', 'earth']] as const) {
    set('bo-gpt', s[0], s[1], s[2], { model: GPT, quality: 'medium', only: ['agent', 'witch', 'beast'], w: GW, h: GH, cut: true });
    set('bo-gptlow', s[0], s[1], s[2], { model: GPT, quality: 'low', only: ['agent'], w: GW, h: GH, cut: true });
    set('bo-pro', s[0], s[1], s[2], { model: PRO, only: ['agent', 'witch', 'beast'], cut: true });
    set('bo-flash', s[0], s[1], s[2], { only: ['agent', 'witch', 'beast'], cut: true });
    sheet(s[0], s[1], s[2]);
  }
  set('bo-gptalpha', 'b', 'blue', 'neptune', { model: GPT, quality: 'medium', only: ['agent'], w: GW, h: GH, background: 'transparent' });
  for (const [a, l] of MASTERS) master('tm-gpt', a, l, GPT);
  for (const [a, l] of MASTERS) master('tm-flash', a, l, LOOK_GACHA_MODEL);
  // round 2 on the production painter: the weakest sets again + one new combo
  set('r2', 'b', 'blue', 'neptune');
  set('r2', 'c', 'white', 'earth');
  set('r2', 'e', 'green', 'pluto');
  set('r2', 'c', 'blue', 'neptune', { only: ['agent', 'witch', 'beast', 'idol'] });
} else {
  // pass 2: keep pass 1 as it is (painted ids are skipped), add the head swaps on the masters
  items.push(...(old.items as Record<string, unknown>[]).filter((x) => !String(x.id).startsWith('te-') && !String(x.id).startsWith('bo-sheetxl')));
  // the 8-up sheet came out strong and cheap at 1920×1280 (480×640 a look): again at 2880×1920 (720×960 a look, what the app shows)
  sheet('b', 'blue', 'neptune', 'bo-sheetxl', 2880, 1920);
  sheet('c', 'white', 'earth', 'bo-sheetxl', 2880, 1920);
  // the one prompt iteration on the weakest set (green/Pluto: the idol came with a lantern-and-books scene around her):
  // no scenery in the background line, Pluto's library worn as charms, not shown
  items.splice(0, items.length, ...items.filter((x) => !String(x.id).startsWith('r2b-')));
  set('r2b', 'e', 'green', 'pluto', { only: ['idol', 'agent', 'witch', 'knight'] });
  const swaps: [string, LookLean, P][] = [
    ['neptune-v2-agent', 'cool', 'b'],
    ['neptune-v2-beast', 'mix', 'b'],
    ['neptune-v2-witch', 'cute', 'c'],
    ['neptune-v2-beast', 'mix', 'c'],
  ];
  for (const [a, l, person] of swaps) {
    const p = PEOPLE[person];
    const wish =
      `Edit ONLY the head: replace the face and hair with the person in the second picture, drawn in exactly the same anime art style, line weight, cel shading and lighting as the rest of the picture; ` +
      `keep the body, outfit, hat or hood, pose, colours and background exactly as they are. Likeness through their signature cues: ${p.caption}; skin tone faithful, never lightened. Still an illustration, never a photo.`;
    const gptMaster = `${D}/tm-gpt-${a}-${l}.jpg`;
    const flashMaster = `${D}/tm-flash-${a}-${l}.jpg`;
    add({ id: `te-gpt-${a}-${person}`, ja: `顔の差し替え GPT ${a} ${p.ja}`, model: GPT, quality: 'medium', w: GW, h: GH, refs: [gptMaster, ref(person)], mask: `${D}/mask-gpt-${a}-${l}.png`, prompt: wish });
    add({ id: `te-flash-${a}-${person}`, ja: `顔の差し替え Flash ${a} ${p.ja}`, model: LOOK_GACHA_MODEL, w: W, h: H, refs: [flashMaster, ref(person)], prompt: wish.replace('the second picture', 'the second reference picture').replace('Edit ONLY the head', 'Edit the first reference picture, ONLY the head') });
  }
}

writeFileSync(
  Q,
  JSON.stringify(
    {
      note: '依頼主 2026-12-08：自分の姿のガチャ v2 第2回。架空の人物（合成）だけ。r2 = 本番の Seedream 5.0 Flash、bo = モデル比べ（GPT-Image-2.5 Sunburst / Seedream 5.0 Pro）、tm/te = テンプレ＋部分編集の実験。',
      dir: `../../../${D}`,
      png: false,
      always: '',
      redo: [],
      ledger: `${D}/costs.md`,
      budgetYen: 345,
      expectYen: 0,
      items,
    },
    null,
    2,
  ) + '\n',
);
console.log(`${items.length} items`);
