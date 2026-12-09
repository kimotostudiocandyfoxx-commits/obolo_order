import { describe, expect, it } from 'vitest';
import { voiceSpellAnswer } from './songTurn';
import { isYes, spellReply } from './plan';

/**
 * Client 2026-12-09 (R66 on a tablet): after 「このスペルで作る？」 the member said 「そのスペルで作るから作ってみて。」 and
 * {bati} asked again, every time. Each magic's yes / change / no, typed or voice-heard (no punctuation, small slips).
 */
const YES = [
  'そのスペルで作るから作ってみて。',
  'そのスペルで作って',
  'このスペルで作って',
  'それで作って',
  '作ってみて',
  'それでいい',
  'OK',
  'ok!',
  'いいよ',
  'うん',
  'おねがい',
  'お願いします！',
  '唱えて',
  'うん、唱えて！',
  'それで！',
  'はい',
  'はい、それで',
  'じゃあそれで作って',
  'そのまま作って',
  'このままでいいよ',
  'よし作ろう',
  'オッケー作って',
  'いいね作って',
  'そのスペルで作るから作ってみて', // voice: no punctuation
  'そのすぺるでつくってみて', // voice: kana
  'それでつくってちょうだい',
  '作ってみてー',
  'ばっちり、それで',
];
const EDIT = ['ロックで作って', 'ピアノも足して', '暗いのは外して', '夏の歌にして', 'もっと明るくして', '猫じゃなくて犬にして', 'いいね、でも色をもっと青くして', '背景を海に変えて', '速くして'];
const CANCEL = ['やめて', 'やっぱりいい', 'いらない', 'ううん', 'キャンセル', 'やっぱやめる', 'もう作らなくていい', 'また今度'];
const UNCLEAR = ['うーん', 'えっと', ''];

/** each magic with a spell of its own words */
const MAGICS: { kind: string; words: string[]; ownYes: string }[] = [
  { kind: 'art', words: ['マレーシア料理', 'ナシレマ', 'ラクサ', '写真風'], ownYes: 'ナシレマとラクサで作って' },
  { kind: 'song', words: ['夏', '海', 'ポップ', 'ギター'], ownYes: '夏の海のポップで作って' },
  { kind: 'video', words: ['星空', 'ゆっくり', 'シネマ風'], ownYes: '星空で作って' },
  { kind: 'look', words: ['魔法使い', 'ローブ', '紺色'], ownYes: '魔法使いで唱えて' },
  { kind: 'bati', words: ['宇宙飛行士', 'ヘルメット'], ownYes: '宇宙飛行士でおねがい' },
  { kind: 'novel', words: ['冒険', '月の神殿'], ownYes: '月の神殿の冒険で作って' },
  { kind: 'game', words: ['シューティング', '土星'], ownYes: '土星のシューティングで作って' },
];

describe('the answer to 「このスペルで作る？」 (client 2026-12-09)', () => {
  it.each(YES)('yes: %s', (t) => expect(spellReply(t)).toBe('yes'));
  it.each(EDIT)('a change: %s', (t) => expect(spellReply(t)).toBe('edit'));
  it.each(CANCEL)('no: %s', (t) => expect(spellReply(t)).toBe('cancel'));
  it.each(UNCLEAR)('unclear (asked once, then the next no-change answer casts): %s', (t) => expect(spellReply(t)).toBe('unclear'));

  it.each(MAGICS)('$kind: the spell said back is a yes; a change and a no stay what they are', ({ words, ownYes }) => {
    expect(spellReply(ownYes, words)).toBe('yes');
    expect(spellReply('そのスペルで作るから作ってみて', words)).toBe('yes');
    expect(spellReply('もっとかわいくして', words)).toBe('edit');
    expect(spellReply('やめとく', words)).toBe('cancel');
  });

  it('isYes follows the same reading (the voice magic, the tools)', () => {
    expect(isYes('そのスペルで作るから作ってみて。')).toBe(true);
    expect(isYes('ロックで作って')).toBe(false);
    expect(voiceSpellAnswer('唱えてみて', isYes)).toBe('yes');
    expect(voiceSpellAnswer('いいよお願い', isYes)).toBe('yes');
    expect(voiceSpellAnswer('やっぱりいい', isYes)).toBe('no');
  });
});
