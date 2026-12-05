import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAST_SONGS_MORE, CAST_WORKS, castMercuryWorks, castSong, castSongId, castWorkById } from './castWorks';

const file = (url: string) => `public${url}`;

describe('the cast’s further Mercury songs (client 2026-12-05)', () => {
  it('each cast member has 2 more songs, each with its sound, jacket and timed words; the player reads them by id', () => {
    for (const c of CAST_WORKS) {
      const more = CAST_SONGS_MORE[c.key] ?? [];
      expect(more.length, c.key).toBe(2);
      const ws = castMercuryWorks(c, 'oshi', '2026-12-05T00:00:00Z');
      expect(ws.map((w) => w.id)).toEqual([`cast-${c.key}-mercury`, castSongId(c.key, 2), castSongId(c.key, 3)]);
      for (const w of ws.slice(1)) {
        for (const url of [w.url, w.thumbUrl]) expect(!!url && existsSync(file(url)), `${w.id} ${url}`).toBe(true);
        const s = castSong(w)!;
        expect(s.title).toBe(w.title);
        expect(s.lyrics.length).toBeGreaterThan(4);
        expect(s.lyrics.some((l) => l.chorus)).toBe(true);
        expect(castWorkById(w.id, 'oshi', '2026-12-05T00:00:00Z')?.title).toBe(w.title);
      }
    }
  });
});
