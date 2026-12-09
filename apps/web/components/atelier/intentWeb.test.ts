import { describe, expect, it } from 'vitest';
import { detect } from './intent';

/** client 2026-12-09: asking for pictures from the web started the art magic every time */
describe('pictures from the web are seeing, never the art magic', () => {
  it.each([
    'ネットから画像を引っ張ってきてほしい。マレーシアで有名な食べ物。',
    '画像を作るんではなくて、食べ物の画像を見たい。',
    '画像を作るんじゃなくて食べ物の写真を見たい',
    'マレーシアの食べ物の画像を見たい',
    'ナシレマの写真見せて',
    'ネットから画像を出して',
    'ラクサの本物の写真を探して',
    'ネットで猫の画像見つけて',
  ])('%s → pictures', (t) => {
    const it = detect(t, false);
    expect(it.kind === 'make' && it.what).toBe('image');
  });
  it.each(['猫の絵を描いて', '画像を作って', 'イラストほしい', '魔法で絵を作って', 'マレーシア料理の絵を描いて'])('%s → still the art magic', (t) => {
    const it = detect(t, false);
    expect(it.kind === 'make' && it.what).toBe('art');
  });
});
