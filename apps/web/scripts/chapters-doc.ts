/**
 * Writes docs/journey/chapters.md from the one table (packages/shared/src/chapters.ts) — never edit the doc by hand.
 *   npx --yes tsx@4.19.2 apps/web/scripts/chapters-doc.ts [out.md]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ARC_JA, CHAPTERS } from '../../../packages/shared/src/chapters';

const STATUS = { built: 'できている', partly: '作りかけ', not_yet: '未作成' } as const;
const lines: string[] = [
  '# 旅の24章（この表は packages/shared/src/chapters.ts から自動で作っています）',
  '',
  '章は「日」ではありません。待ち時間は別の決まりです：1周目の章と章の間は24時間（〔明日まで待てない〕で飛ばせる）、8章の中は待ちなし、半月編の魔法と魔法の間は88分。',
  '',
  '今のアカウントの数字との対応：journeyDay 1〜7 → 1〜7章、journeyDay 8〜11（早送り・前の9/10日目・太陽の日）→ 8章、入会のあと → 9章＋半月編で覚えた魔法の数。',
  '',
  '半月編（9〜16章）は、できあがるまで会員には見せません（テスターには見えます。スイッチ：api HALF_OPEN / web NEXT_PUBLIC_HALF_OPEN）。',
];
for (const arc of ['first', 'half', 'full'] as const) {
  lines.push('', `## ${ARC_JA[arc]}`);
  for (const c of CHAPTERS.filter((x) => x.arc === arc)) {
    lines.push('', `### ${c.n}章　${c.title}（${STATUS[c.status]}）`, '', c.summary, '');
    lines.push(`- 場面：${c.scenes.join('、') || 'まだない'}`);
    lines.push(`- ひらく機能：${c.opens.join('、')}`);
    lines.push(`- 使う部品（アプリの最新）：${c.parts.join('、') || 'これから決める'}`);
    lines.push(`- 待ち時間：${c.wait}`);
    if (c.todo) lines.push(`- 作りかけ：${c.todo}`);
  }
}
const out = process.argv[2] ?? join(__dirname, '../../../docs/journey/chapters.md');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, lines.join('\n') + '\n');
console.log(`wrote ${out}`);
