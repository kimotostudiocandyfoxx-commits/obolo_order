import { describe, expect, it } from 'vitest';
import { spellFrom, type SpellTag } from '@obolo/shared';
import { canRemoveTag, removeSaid, spellWithout } from './spellRemove';

describe('the × on a spell charm (client 2026-12-09)', () => {
  const song = spellFrom('song', '夜っぽいポップな曲 ピアノ やさしい歌声 明るい');
  it('takes exactly that charm off — 「声」 does not take 「やさしい歌声」 with it', () => {
    const voice = song.find((t) => t.ja === '声') ?? song[0];
    const v = spellWithout(song, voice)!;
    expect(v.tags).toHaveLength(song.length - 1);
    expect(v.tags.some((t) => t.en === voice.en)).toBe(false);
    expect(v.removed).toEqual([voice]);
    expect(v.added).toEqual([]);
    // every other charm stays, in order
    expect(v.tags.map((t) => t.en)).toEqual(song.filter((t) => t.en !== voice.en).map((t) => t.en));
  });
  it('works for every kind of spell', () => {
    for (const [kind, said] of [
      ['art', 'マレーシア料理 ナシレマ ラクサ 水彩 正方形'],
      ['video', '夏の海 ドローン スローモーション 夕焼け'],
      ['game', '月で宝探し かんたん'],
      ['novel', '魔法学校 主人公は猫 短編'],
    ] as const) {
      const tags = spellFrom(kind, said);
      for (const t of tags) expect(spellWithout(tags, t)?.tags).toHaveLength(tags.length - 1);
    }
  });
  it('the last charm has no ×, and a charm not in the spell changes nothing', () => {
    const one: SpellTag[] = [song[0]];
    expect(canRemoveTag(one)).toBe(false);
    expect(spellWithout(one, song[0])).toBeNull();
    expect(spellWithout(song, { ja: 'なし', en: 'none-here', group: 'theme' })).toBeNull();
  });
  it('shows as the member saying 「〇〇を外して」', () => {
    expect(removeSaid(song[0])).toBe(`${song[0].ja}を外して`);
  });
});
