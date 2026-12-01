#!/usr/bin/env node
/**
 * Bati gacha prototype (client 2026-12-01): the forms of design/look-lab/bati-forms.json (カレー + プリン, 4 each) in
 * four Japanese anime touches → design/look-lab/bati-queue.json → design/look-lab/bati/<touch>-<form>.jpg
 * (painted by .github/workflows/look-lab.yml / scripts/look-lab/run.mjs on push; existing pictures are never repainted).
 * Every picture is painted on one flat key colour absent from its body (M-R370) and cut model-first: its mask is
 * queued as bati-<id> in design/cut-mask-queue.json (`node scripts/look-lab/bati-queue.mjs masks`).
 * Not the app: a prototype for choosing the touch.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';

const FORMS = JSON.parse(readFileSync('design/look-lab/bati-forms.json', 'utf8'));
const PAINT = ['curry', 'pudding'];
const MODEL = 'bytedance:seedream@5.0-pro';

/** the touches — described generically, no studio, artist or character named */
export const TOUCHES = [
  {
    id: 'kami',
    ja: '神作画アニメ映画風',
    en: 'drawn in the style of a high-budget Japanese anime feature film with "kami-sakuga" quality: delicate, fine and expressive hand-drawn line art, lush painterly colouring with soft gradients inside the shapes, luminous glowing colour, gentle warm rim light and sparkling highlights, rich but soft and cinematic',
  },
  {
    id: 'water',
    ja: '水彩あったか手描き風',
    en: 'drawn in a soft, warm hand-drawn Japanese anime picture-book style: gentle pencil-like line art, transparent watercolour washes with soft blooms and paper-like texture inside the character, warm cosy colours, a tender nostalgic hand-made feeling',
  },
  {
    id: 'cel',
    ja: 'くっきりTVアニメセル風',
    en: 'drawn in a crisp modern Japanese TV-anime style: clean confident even outlines, flat bright cel colours with one sharp shadow tone and one crisp highlight, very clean and readable, like a polished anime key frame',
  },
  {
    id: 'yuru',
    ja: 'パステルゆるかわマスコット風',
    en: 'drawn as a pastel Japanese "yuru-kawa" mascot: very simple soft round shapes, thick soft rounded outlines, a gentle pastel palette, tiny dot eyes and a small happy mouth, minimal detail, flat soft colours with a light blush, relaxed, silly and adorable like a Japanese mascot sticker character but with no sticker border',
  },
];

const KEY_WORDS = {
  green: 'pure chroma-key green (#00FF00)',
  magenta: 'pure magenta (#FF00FF)',
  blue: 'pure chroma-key blue (#0000FF)',
  red: 'pure red (#FF0000)',
  cyan: 'pure cyan (#00FFFF)',
};
const KEY_NAMES = { green: 'green', magenta: 'magenta or pink-purple', blue: 'blue', red: 'red', cyan: 'cyan or light blue' };
const keyedBackground = (k) =>
  `a perfectly flat, solid ${KEY_WORDS[k]} background — one single even colour everywhere around it, also in the gaps, with no gradient, no pattern, no floor, no shadow, no light spill and no other objects; nothing on the character is ${KEY_NAMES[k]} or close to it`;

const prompt = (t, food, f, key) =>
  `One single cute mascot creature, full body from head to toe, standing, facing the viewer, centred with space around it, on ${keyedBackground(key)}. ` +
  `The creature is the food "${food.ja}" itself turned into a living partner character: ${f.en}. ` +
  `Proportions: about 2 to 2.5 heads tall — a big round head, a small soft body, short stubby limbs. Big friendly eyes, a happy, slightly silly and funny expression; cute and lovable, absolutely nothing scary, no sharp teeth, no angry face. ` +
  `Art style: ${t.en}. A Japanese 2D anime illustration — NOT western 3D CG, NOT a 3D render, NOT a plastic toy or clay figure, NOT a western cartoon. ` +
  `No writing anywhere on the character or its props. An original design, not any existing character, mascot or brand. No text, no letters, no logo, no watermark, no frame, no white outline or sticker border around the body.`;

if (process.argv[2] === 'masks') {
  // the background-removal model's masks (cut-masks.yml), one per painted picture
  const Q = 'design/cut-mask-queue.json';
  const q = JSON.parse(readFileSync(Q, 'utf8'));
  const have = new Set(q.items.map((x) => x.name));
  let n = 0;
  for (const f of existsSync('design/look-lab/bati') ? readdirSync('design/look-lab/bati').sort() : [])
    if (/\.jpg$/.test(f) && !have.has(`bati-${f.slice(0, -4)}`)) {
      q.items.push({ name: `bati-${f.slice(0, -4)}`, src: `design/look-lab/bati/${f}` });
      n++;
    }
  writeFileSync(Q, JSON.stringify(q, null, 1) + '\n');
  console.log(`${n} masks queued`);
  process.exit(0);
}

const items = [];
for (const t of TOUCHES)
  for (const food of FORMS.foods.filter((x) => PAINT.includes(x.id)))
    for (const f of food.forms)
      items.push({ id: `${t.id}-${f.id}`, engine: 'runware', model: MODEL, prompt: prompt(t, food, f, f.key ?? food.key), w: 1536, h: 1536 });
const QP = 'design/look-lab/bati-queue.json';
const old = existsSync(QP) ? JSON.parse(readFileSync(QP, 'utf8')) : {};
writeFileSync(
  QP,
  JSON.stringify({ note: 'Bati gacha prototype 2026-12-01 (scripts/look-lab/bati-queue.mjs)', out: 'design/look-lab/bati', redo: old.redo ?? [], items }, null, 2) + '\n',
);
console.log(`${items.length} items`);
