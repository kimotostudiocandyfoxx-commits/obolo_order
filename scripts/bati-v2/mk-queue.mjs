#!/usr/bin/env node
/**
 * Client 2026-12-08 (Bati v2 samples): the birth forms of four foods on the production birth model (Seedream 5.0 Flash),
 * v1 (today's food gacha) against v2 (food body + moon familiar marks + four vibes, two colour accents). The prompts are
 * the app's own builders (packages/ai dist: build it first). Without a language model the non-preset foods take their
 * shapes from the food's hash, exactly as the app does when the model is down.
 *
 *   node scripts/bati-v2/mk-queue.mjs            → design/bati-v2-art-queue.json (the forms)
 *   node scripts/bati-v2/mk-queue.mjs sheets a b → design/bati-v2-sheet-art-queue.json (expression sheets of two picks)
 */
import { writeFileSync } from 'node:fs';
import { batiFormPrompt, batiFormPromptV2, decideBatiForms, decideBatiFormsV2 } from '../../packages/ai/dist/index.js';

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
const TOUCHES = [
  ['a', { accent: 'coral pink', planet: 'Saturn' }],
  ['b', { accent: 'teal', planet: 'Neptune' }],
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
        prompt: `Edit the first picture: keep the same creature exactly — the same body, colours, materials, accessory, marks, size, framing and light, on a perfectly flat solid background of the same colour as the first picture's background — and change only its expression to ${words}. A small natural change of pose that fits the expression is fine. Cute, kids-friendly. No text, no letters.`,
      });
  }
  writeFileSync('design/bati-v2-sheet-art-queue.json', JSON.stringify({ note: '依頼主 2026-12-08（バティ v2 の表情シート：選んだ2体 × 6表情）', dir: '../../../design/cast/bati-v2', png: false, always: '', redo: [], ledger: 'design/cast/bati-v2/costs.md', budgetYen: 300, maxYen: 80, expectYen: 5, items }, null, 2) + '\n');
  console.log(`${items.length} sheet items`);
} else {
  const items = [];
  for (const [id, food] of FOODS) {
    const v2 = await decideBatiFormsV2(undefined, food);
    for (const [t, touch] of TOUCHES)
      for (const p of v2.forms) items.push({ ...base, id: `v2-${id}-${t}-${p.vibe}`, ja: `v2 ${food} ${p.name}（${p.vibe}・${touch.accent}）`, prompt: batiFormPromptV2(food, p, KEY_WORDS[p.key], 'food', touch) });
  }
  for (const [id, food] of FOODS) {
    const v1 = await decideBatiForms(undefined, food);
    for (const p of v1.forms) items.push({ ...base, id: `v1-${id}-${p.shape}`, ja: `v1 ${food} ${p.name}`, prompt: batiFormPrompt(food, p, KEY_WORDS[p.key], 'food') });
  }
  writeFileSync('design/bati-v2-art-queue.json', JSON.stringify({ note: '依頼主 2026-12-08（バティの見た目 v2 の見本：4つの食べ物 × v1 / v2、Seedream 5.0 Flash＝本番のバティ誕生モデル）', dir: '../../../design/cast/bati-v2', png: false, always: '', redo: [], ledger: 'design/cast/bati-v2/costs.md', budgetYen: 300, maxYen: 230, expectYen: 5, items }, null, 2) + '\n');
  console.log(`${items.length} form items`);
}
