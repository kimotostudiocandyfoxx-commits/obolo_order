import { describe, expect, it } from 'vitest';
import { CAST_WORKS, castMercuryWorks, castSong } from './castWorks';

/**
 * Client 2026-12-05 (production R48): サーぽん's first song showed 「（歌詞のない曲）」 in the ship player — every cast
 * member's every Mercury song must carry its words.
 */
describe('cast Mercury songs all have lyrics', () => {
  it.each(CAST_WORKS.map((c) => [c.key, c] as const))('%s', (_k, c) => {
    for (const w of castMercuryWorks(c, 'stranger', '2026-12-05T00:00:00Z')) {
      const s = castSong(w);
      expect(s, w.id).not.toBeNull();
      expect(s!.lyrics.length, `${w.id} ${s!.title}`).toBeGreaterThan(0);
    }
  });
});
