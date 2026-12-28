import { describe, expect, it } from 'vitest';
import { stageStickers } from './pack';
import { stickerRow, styleRow, STYLE_CHIP_H, STYLE_ROW_H } from './rows';
import { stageBox, uiMetrics } from './layout';
import { WAZA_LIST } from './waza/library';

describe('rows', () => {
  it('the sticker row holds the three kinds in order; the singing row starts with おまかせ', () => {
    const v = stickerRow(stageStickers(), false), s = stickerRow(stageStickers(), true); expect(v[0].kind).toBe('emotion'); expect(v.filter((x) => x.kind === 'dance').length).toBe(6); expect(v.filter((x) => x.kind === 'waza').length).toBe(WAZA_LIST.length);
    expect(s[0].id).toBe('dance-auto'); expect(s[0].name).toBe('おまかせ'); expect(s.length).toBe(v.length + 1); expect(new Set(v.map((x) => x.id)).size).toBe(v.length);
    const kinds = v.map((x) => x.kind); expect(kinds.join(',').replace(/(\w+)(,\1)+/g, '$1')).toBe('emotion,dance,waza');
    expect(v.filter((x) => x.kind === 'emotion').every((x) => !!x.slot)).toBe(true); expect(v.find((x) => x.id === 'jump-dogeza')!.name).toBe('ジャンプどげざ');
  });
  it('the style row: ふつう only in the product, six more behind the test flag', () => { expect(styleRow(false).map((x) => x.name)).toEqual(['ふつう']); expect(styleRow(true).map((x) => x.name)).toEqual(['ふつう', '7頭身', 'ちび', 'でか', 'ちっちゃ', 'ふとい', 'ムキムキ']); });
  it('the style row costs at most ~100 px, chips 36 px with a 44 px hit row, and the layout still fits 390x844 and 360x780', () => {
    expect(STYLE_CHIP_H).toBe(36); expect(STYLE_ROW_H).toBeGreaterThanOrEqual(44);
    for (const [w, h] of [[390, 844], [360, 780], [430, 932], [820, 1180]]) {
      const a = stageBox({ w, h, safeTop: 47, safeBottom: 34 }, -16), b = stageBox({ w, h, safeTop: 47, safeBottom: 34 }, -16, STYLE_ROW_H);
      expect(b.ui.h - a.ui.h).toBe(STYLE_ROW_H); expect(b.ui.h - a.ui.h).toBeLessThanOrEqual(100); expect(b.figH).toBeGreaterThanOrEqual(150); expect(h - b.ui.h).toBeGreaterThan(b.convBottom + 100); // the heads still have room under the conversation
      expect(b.ui.style).toBe(STYLE_ROW_H); expect(b.feetY).toBe(a.feetY - STYLE_ROW_H);
    }
    expect(uiMetrics(390, 844, 34, -16, 44).h).toBe(uiMetrics(390, 844, 34, -16).h + 44);
  });
});
