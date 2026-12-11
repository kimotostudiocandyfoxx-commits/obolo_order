import { describe, expect, it } from 'vitest';
import { isManaAsk, manaLeftLine } from './batiAssist';

describe('client 2026-12-11: 「マナはいくつ？」 (no top bar)', () => {
  it('hears the balance question', () => {
    for (const t of ['マナはいくつ？', 'マナ いくつある', 'のこりのマナは？', 'マナってどのくらいある？', 'マナ残ってる？', 'いまのマナ']) expect(isManaAsk(t), t).toBe(true);
  });
  it('leaves other talk alone', () => {
    for (const t of ['マナってなに？', '木星に行きたい', 'マナジェムを買いたいんだけど、どこで買えるのか教えてほしいな']) expect(isManaAsk(t), t).toBe(false);
  });
  it('says the balance, never a number on the first trip', () => {
    expect(manaLeftLine(1234, false)).toContain('1,234');
    expect(manaLeftLine(1234, true)).not.toMatch(/\d/);
    expect(manaLeftLine(null, false)).toContain('設定');
  });
});
