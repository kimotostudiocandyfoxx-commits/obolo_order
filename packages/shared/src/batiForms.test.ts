import { describe, expect, it } from 'vitest';
import { BATI_PRESET_FORMS, BATI_SHAPES, batiPatternName, batiPresetOf, batiShape, batiShapesByHash, cleanBatiFormLine, cleanBatiFormName, foldFood } from './batiForms';

describe('the food gacha (client 2026-12-01)', () => {
  it('~20 shape types, each with a name pattern and English shape words', () => {
    expect(BATI_SHAPES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(BATI_SHAPES.map((s) => s.id)).size).toBe(BATI_SHAPES.length);
    for (const s of BATI_SHAPES) {
      expect(s.name).toContain('{food}');
      expect(s.en).toMatch(/^[\x20-\x7e]+$/);
      // nothing written on them, nothing that hurts
      expect(s.en).not.toMatch(/\b(text|letter|knife|gun|blood)\b/i);
    }
  });
  it('the 16 hand-made forms of the prototype, each on a shape of the list, four per food', () => {
    expect(BATI_PRESET_FORMS.map((p) => p.food)).toEqual(['カレー', 'プリン', 'たこ焼き', 'ラーメン']);
    for (const p of BATI_PRESET_FORMS) {
      expect(p.forms).toHaveLength(4);
      for (const f of p.forms) expect(batiShape(f.shape)).toBeDefined();
      expect(new Set(p.forms.map((f) => f.shape)).size).toBe(4);
    }
    expect(BATI_PRESET_FORMS[0].forms[0]).toMatchObject({ name: 'カレードラゴン', shape: 'dragon' });
  });
  it('a food matches its preset however it is written', () => {
    expect(batiPresetOf('カレー')?.id).toBe('curry');
    expect(batiPresetOf('かれー')?.id).toBe('curry');
    expect(batiPresetOf('カレーライス')?.id).toBe('curry');
    expect(batiPresetOf('ﾌﾟﾘﾝ')?.id).toBe('pudding');
    expect(batiPresetOf('タコヤキ')?.id).toBe('takoyaki');
    expect(batiPresetOf('とんこつラーメン')?.id).toBe('ramen');
    expect(batiPresetOf('おにぎり')).toBeNull();
    expect(foldFood(' プリン！')).toBe('ぷりん');
  });
  it('the fallback: four different shapes, the same for the same food', () => {
    const a = batiShapesByHash('おにぎり');
    expect(a).toHaveLength(4);
    expect(new Set(a).size).toBe(4);
    expect(batiShapesByHash('おにぎり')).toEqual(a);
    expect(batiShapesByHash('オニギリ')).toEqual(a);
    expect(batiShapesByHash('いちご')).not.toEqual(a);
    const b = batiShapesByHash('いちご', 2, ['dragon', 'cat']);
    expect(b).not.toContain('dragon');
    expect(batiPatternName('dragon', 'おにぎり')).toBe('おにぎりドラゴン');
    expect(batiPatternName('ninja', 'とってもながいたべもののなまえ')).toBe('あつあつとってもながいた忍者');
  });
  it("the model's names and lines are sanitised", () => {
    expect(cleanBatiFormName('「カレードラゴン」')).toBe('カレードラゴン');
    expect(cleanBatiFormName('なるとほっぺのねこ')).toBe('なるとほっぺのねこ');
    expect(cleanBatiFormName('Curry Dragon')).toBeNull();
    expect(cleanBatiFormName('<b>x</b>')).toBeNull();
    expect(cleanBatiFormName('あ')).toBeNull();
    expect(cleanBatiFormName('とてもとてもながいなまえのどらごんさんです')).toBeNull();
    expect(cleanBatiFormName(42)).toBeNull();
    expect(cleanBatiFormLine('火をふくつもりが、湯気だけ。')).toBe('火をふくつもりが、湯気だけ。');
    expect(cleanBatiFormLine('see https://x')).toBeUndefined();
    expect(cleanBatiFormLine('english only')).toBeUndefined();
  });
});
