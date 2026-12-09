import { describe, expect, it } from 'vitest';
import { looksLikeLookup, SEARCH_DANCE_LINE } from './searchDance';

describe('{bati}\'s search-magic dance (client 2026-12-09)', () => {
  it('lookups start it at once', () => {
    for (const t of ['マレーシアで有名な食べ物を調べて', 'ねえバティ、明日の天気は', 'ジョホールバルのおすすめのご飯', 'ナシレマ ネットで探して', '駅前のカフェ何時まで営業してる']) expect(looksLikeLookup(t), t).toBe(true);
  });
  it('talk, greetings and feelings do not', () => {
    for (const t of ['おはよう！今日はいい天気', 'つかれた〜', 'ありがとう', 'それで作って', 'ナシレマのレマってどういう意味？']) expect(looksLikeLookup(t), t).toBe(false);
  });
  it('its line has no emoji', () => {
    expect(SEARCH_DANCE_LINE).toBe('サーチ魔法ダンス♪');
  });
});
