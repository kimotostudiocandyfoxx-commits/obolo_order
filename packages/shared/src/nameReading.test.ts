import { describe, expect, it } from 'vitest';
import { cleanReading, hasKanji, nameWithReadingOk, readNamesAloud, spokenName, toKatakana } from './nameReading';
import { AcceptInviteBody, UpdateProfileBody } from './schemas';

describe('M-R350: a 呼び名 with kanji has a reading', () => {
  it('kanji is found; hiragana typed in the reading becomes katakana', () => {
    expect(hasKanji('太郎')).toBe(true);
    expect(hasKanji('佐々木')).toBe(true);
    expect(hasKanji('たろう')).toBe(false);
    expect(toKatakana('たろう ゔぁ')).toBe('タロウ ヴァ');
    expect(toKatakana('Taroー')).toBe('Taroー');
  });
  it('the reading is needed only with kanji', () => {
    expect(nameWithReadingOk('太郎')).toBe(false);
    expect(nameWithReadingOk('太郎', 'たろう')).toBe(false); // the field converts it first
    expect(nameWithReadingOk('太郎', 'タロウ')).toBe(true);
    expect(nameWithReadingOk('ゆう太', 'ユウタ')).toBe(true);
    expect(nameWithReadingOk('タロウ')).toBe(true);
    expect(nameWithReadingOk('Taro')).toBe(true);
    expect(nameWithReadingOk('たろう😀')).toBe(false);
    expect(nameWithReadingOk('太郎😀', 'タロウ')).toBe(false);
    expect(nameWithReadingOk('太郎', 'Taro')).toBe(false);
  });
  it('kept only for a name with kanji; voices read it', () => {
    expect(cleanReading('太郎', 'たろう')).toBe('タロウ');
    expect(cleanReading('タロウ', 'タロウ')).toBeNull();
    expect(cleanReading('太郎', '')).toBeNull();
    expect(spokenName('太郎', 'タロウ')).toBe('タロウ');
    expect(spokenName('タロウ', null)).toBe('タロウ');
    expect(readNamesAloud('太郎、元気？ 太郎丸じゃないよ', [{ name: '太郎', reading: 'タロウ' }, { name: '太郎丸', reading: 'タロウマル' }])).toBe('タロウ、元気？ タロウマルじゃないよ');
    expect(readNamesAloud('隊長、元気？', [{ name: '太郎', reading: null }])).toBe('隊長、元気？');
  });
  it('the API bodies keep the reading in katakana (empty = none)', () => {
    expect(UpdateProfileBody.parse({ displayName: '太郎', nameReading: ' たろう ' })).toEqual({ displayName: '太郎', nameReading: 'タロウ' });
    expect(UpdateProfileBody.parse({ nameReading: '' })).toEqual({ nameReading: null });
    expect(UpdateProfileBody.safeParse({ nameReading: 'taro' }).success).toBe(false);
    expect(AcceptInviteBody.parse({ displayName: '太郎', nameReading: 'タロウ' }).nameReading).toBe('タロウ');
  });
});
