import { describe, expect, it } from 'vitest';
import { asksForPicture } from './batiPicture';
import { BuddyChatBody } from './schemas';

describe('client 2026-11-30: {bati} shows a picture only when the member asks to see one', () => {
  it.each(['パンダの写真見せて', 'パンダの絵を見せて', 'ブラックホールってどんな見た目？', '土星ってどんな色？', '火星を見てみたい', 'ロケットの画像ある？', 'クジラを描いて', 'show me a picture of a whale', 'what does Mars look like?'])(
    'asks: %s',
    (t) => expect(asksForPicture(t)).toBe(true),
  );

  it.each(['パンダってどんな動物？', 'ブラックホールって何？', '宇宙の果てって、あるの？', 'ビッグバンって、いつ起きたの？', '月はどこにあるの？', 'こんにちは', '絵本が好き', '昨日から顎が痛いんだけど病気かなぁ', '怖い夢を見せられた', ''])(
    'words only: %s',
    (t) => expect(asksForPicture(t)).toBe(false),
  );

  it('the chat body takes `pictures: false` (the first talk)', () => {
    expect(BuddyChatBody.parse({ text: 'x', pictures: false })).toMatchObject({ pictures: false });
    expect(BuddyChatBody.parse({ text: 'x' }).pictures).toBeUndefined();
  });
});
