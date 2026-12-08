#!/usr/bin/env node
/**
 * Client 2026-12-08 (Bati v2 samples): the birth forms of four foods on the production birth model (Seedream 5.0 Flash).
 * Round 1 put v1 (today's food gacha) against v2 (food body + moon familiar marks + four vibes, two colour accents) —
 * those pictures stay in design/cast/bati-v2 as v1-* / v2-*. Round 2 (v3-*): the same foods × moon / sun egg × two
 * members' colours, with the food-first rule, the egg's familiar crest, the seeded accessories and the visible accent.
 * The prompts are the app's own builders (packages/ai dist: build it first). Without a language model the non-preset
 * foods take their shapes from the food's hash, exactly as the app does when the model is down.
 *
 *   node scripts/bati-v2/mk-queue.mjs            → design/bati-v2-art-queue.json (the forms)
 *   node scripts/bati-v2/mk-queue.mjs sheets a b → design/bati-v2-sheet-art-queue.json (expression sheets of picks)
 */
import { writeFileSync } from 'node:fs';
import { batiFormPromptV2, decideBatiFormsV2 } from '../../packages/ai/dist/index.js';

const KEY_WORDS = {
  green: 'pure chroma-key green (#00FF00)',
  magenta: 'pure magenta (#FF00FF)',
  blue: 'pure chroma-key blue (#0000FF)',
  red: 'pure red (#FF0000)',
  cyan: 'pure cyan (#00FFFF)',
};
const FOODS = [
  ['takoyaki', 'たこ焼き'],
  ['melonpan', 'メロンパン'],
  ['daifuku', 'いちご大福'],
  ['ramen', 'ラーメン'],
];
const EGGS = ['moon', 'sun'];
// two members' look-gacha choices, as batiTouchOf words them (GACHA_PALETTE words, the planet's name)
const TOUCHES = [
  ['a', { accent: 'bright strawberry red', planet: 'Saturn' }],
  ['b', { accent: 'clear sky blue', planet: 'Neptune' }],
];
const base = { model: 'bytedance:seedream@5.0-flash', w: 1024, h: 1024, size: [768, 768], always: false, refs: [], cut: true };

if (process.argv[2] === 'sheets') {
  // the faces of the expression sheet, as apps/api look.service FACE_WORDS words them (v2 adds shy); plus a talking mouth
  const FACES = {
    smile: 'a big happy smile, eyes curved with joy',
    sparkle: 'wide open eyes with big star-shaped highlights, cheeks glowing, excited and curious, leaning forward a little',
    surprise: 'a surprised face, eyes wide and round, mouth a small open "o"',
    think: 'eyes gently closed, thinking hard, a tiny paw or hand near its chin',
    shy: 'a shy, bashful face: cheeks blushing pink, eyes looking a little aside, a small embarrassed smile, both little paws held together in front of its chest',
    talk: 'talking happily: mouth open in a friendly "ah" shape mid-word, eyes bright',
  };
  const items = [];
  for (const pick of process.argv.slice(3)) {
    for (const [f, words] of Object.entries(FACES))
      items.push({
        ...base,
        id: `sheet-${pick}-${f}`,
        refs: [`design/cast/bati-v2/${pick}.jpg`],
        prompt: `Edit the first picture: keep the same creature exactly — the same body, colours, materials, accessory, crest, marks, size, framing and light, on a perfectly flat solid background of the same colour as the first picture's background — and change only its expression to ${words}. A small natural change of pose that fits the expression is fine. Cute, kids-friendly. No text, no letters.`,
      });
  }
  writeFileSync('design/bati-v2-sheet-art-queue.json', JSON.stringify({ note: '依頼主 2026-12-08（バティ v2 第2回の表情シート：月の卵と太陽の卵から1体ずつ × 6表情）', dir: '../../../design/cast/bati-v2', png: false, always: '', redo: [], ledger: 'design/cast/bati-v2/costs.md', budgetYen: 250, maxYen: 55, expectYen: 3, items }, null, 2) + '\n');
  console.log(`${items.length} sheet items`);
} else {
  const items = [];
  for (const [id, food] of FOODS)
    for (const egg of EGGS)
      for (const [t, touch] of TOUCHES) {
        // a different member per egg × colour, so the accessories show their spread
        const v2 = await decideBatiFormsV2(undefined, food, 'food', `${egg}-${t}`);
        for (const p of v2.forms)
          items.push({
            ...base,
            id: `v3-${id}-${egg}-${t}-${p.vibe}`,
            ja: `v2 第2回 ${food} ${p.name}（${egg === 'sun' ? '太陽' : '月'}・${p.vibe}・${touch.accent}・${p.accessory}）`,
            prompt: batiFormPromptV2(food, p, KEY_WORDS[p.key], 'food', { ...touch, egg }),
          });
      }
  writeFileSync('design/bati-v2-art-queue.json', JSON.stringify({ note: '依頼主 2026-12-08（バティの見た目 v2 第2回：4つの食べ物 × 月／太陽の卵 × 2色、Seedream 5.0 Flash＝本番のバティ誕生モデル）', dir: '../../../design/cast/bati-v2', png: false, always: '', redo: [], ledger: 'design/cast/bati-v2/costs.md', budgetYen: 250, maxYen: 195, expectYen: 3, items }, null, 2) + '\n');
  console.log(`${items.length} form items`);
}
