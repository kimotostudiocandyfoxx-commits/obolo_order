import { describe, expect, it } from 'vitest';
import { hostShowItems, hostShowSource } from './hostShow';
import { mockPlazaProvider as P } from './plazas';
import { hasFresh } from '@/lib/showtime/source';

describe('the sofa in a visited plaza plays the host\'s works', () => {
  const now = Date.UTC(2026, 11, 20);
  it('their own posts, all within 88 h, from their works count (1..12), deterministic', () => {
    const haru = P.get('haru', 'jupiter')!, mina = P.get('mina', 'jupiter')!;
    const a = hostShowItems(haru, now);
    expect(a).toHaveLength(12);
    expect(hostShowItems(mina, now)).toHaveLength(3);
    expect(a.every((x) => x.authorName === 'ハル' && now - x.createdAt < 88 * 3600e3 && x.gardenKey === 'haru')).toBe(true);
    expect(hostShowItems(haru, now)).toEqual(a);
  });
  it('a Showtime source that has something to play, named ＜名前＞の＜惑星名＞', () => {
    const src = hostShowSource(P.get('mio', 'mercury')!, now);
    expect(src).toMatchObject({ kind: 'tree', word: 'ミオのマーキュリー' });
    expect(hasFresh(src, { dachi: [], oshi: [], oshiTree: [] }, now, 'me')).toBe(true);
  });
});
