import { describe, expect, it } from 'vitest';
import { songOfCover } from './songPlayer';

describe('song planet player (audit r2 12/19): a lab jacket cover maps to its song', () => {
  it('jacket-2 / jacket-3 are the cast member\'s songs 2 / 3, with a chorus start', async () => {
    const a = await songOfCover('/planets/cast/sapon/jacket-2.webp');
    expect(a?.title).toBe('若返りサーモン・レイヴ');
    expect(a?.url).toMatch(/sapon\/song-2\.mp3$/);
    expect(a!.lyrics.length).toBeGreaterThan(0);
    const b = await songOfCover('/planets/cast/shari/jacket-3.webp');
    expect(b?.title).toBe('にぎって、ほどけて');
    expect(b?.url).toMatch(/shari\/song-3\.mp3$/);
  });
  it('a picture that is not a song cover has no song', async () => {
    expect(await songOfCover('/planets/cast/sapon/art.webp')).toBeNull();
    expect(await songOfCover(null)).toBeNull();
  });
});
