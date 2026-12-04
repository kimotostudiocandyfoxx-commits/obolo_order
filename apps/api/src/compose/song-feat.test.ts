import 'reflect-metadata';
import { HttpException } from '@nestjs/common';
import { FEAT_KIMORIN, featKimorinTitle, type SongPhrase } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { SongService } from './song.service';

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof HttpException ? `${e.getStatus()} ${(e.getResponse() as { error: { code: string } }).error.code}` : String(e);
  }
};

/** a member's day-5 song (Runware, maybe never split) and the song service around it — the GPU, storage and DB faked */
function world(o: { split?: boolean; engine?: string; had?: boolean; noRef?: boolean } = {}) {
  const phrases: SongPhrase[] = [0, 1, 2].map((i) => ({ index: i, section: 'verse' as const, text: `line ${i}`, slot: 'self' as const, url: 'https://cdn/song.mp3', seconds: 2, startBeat: 8 + i * 4, beats: 4 }));
  const stems = { vocalsUrl: 'https://cdn/voc.m4a', guideUrl: 'https://cdn/guide.m4a', original: { mixUrl: 'https://cdn/song.mp3', seconds: 60, phrases } };
  const row: Record<string, unknown> = {
    id: 's1',
    userId: 'u1',
    title: '水星のうた',
    mixUrl: 'https://cdn/song.mp3',
    instrumentalUrl: o.split ? 'https://cdn/inst.m4a' : 'https://cdn/song.mp3',
    seconds: 60,
    phrasesJson: phrases,
    designJson: { engine: o.engine ?? 'runware', bpm: 120, sourceUrl: 'https://cdn/song.mp3', own: { vocalsUrl: 'x', mixUrl: 'x', seconds: 1, at: 'x' }, sung: 'own', ...(o.split ? stems : {}) },
    mixJson: { m: 1 },
    directionJson: { d: 1 },
    savedAt: null,
  };
  const inserted: Record<string, unknown>[] = [];
  const calls = { split: 0, voice: [] as { vocals: string; instrumental: string; voice: string }[], works: [] as string[] };
  const db = { write: { insert: () => ({ values: (v: Record<string, unknown>) => ({ returning: async () => (inserted.push(v), [{ id: 's2', createdAt: new Date(), updatedAt: new Date(), ...v }]) }) }) } };
  const media = { audioByUrl: async (_u: string, url: string) => Buffer.from(url), storeAudio: async (_u: string, _m: string, data: Buffer) => ({ url: `https://cdn/stored-${data.toString()}.m4a` }) };
  const songs = new SongService({ name: 'mock' } as never, { MUSIC_URL: 'https://gpu' } as never, db as never, media as never, {} as never);
  Object.assign(songs, {
    owned: async () => row,
    featOf: async () => (o.had ? { ...row, id: 's-had', title: featKimorinTitle('水星のうた') } : null),
    view: (r: Record<string, unknown>) => ({ id: r.id, title: r.title, url: r.mixUrl }),
    split: async () => {
      calls.split++;
      Object.assign(row, { instrumentalUrl: 'https://cdn/inst.m4a', designJson: { ...(row.designJson as object), ...stems } });
    },
    kimorinVoice: async () => (o.noRef ? null : Buffer.from('kimorin')),
    gpuVoice: async (b: { vocals: Buffer; instrumental: Buffer; voice: Buffer }) => {
      calls.voice.push({ vocals: b.vocals.toString(), instrumental: b.instrumental.toString(), voice: b.voice.toString() });
      return { seconds: 60, vocals: Buffer.from('kim-voc'), mix: Buffer.from('kim-mix'), voiceNote: 'ok' };
    },
    featWork: async (_u: string, from: string, s: { id: string }) => void calls.works.push(`${from}->${s.id}`),
  });
  return { row, songs, inserted, calls };
}

describe('M-R407: feat. KIMORIN⭐︎ — the day-5 song sung again by KIMORIN, a song of its own', () => {
  it('the title says feat. KIMORIN⭐︎ once', () => {
    expect(featKimorinTitle('水星のうた')).toBe(`水星のうた ${FEAT_KIMORIN}`);
    expect(featKimorinTitle(featKimorinTitle('水星のうた'))).toBe(`水星のうた ${FEAT_KIMORIN}`);
  });
  it('never split: split first, then the studio vocal converted in KIMORIN⭐︎\'s voice; a new song in Bluena, the original untouched', async () => {
    const w = world();
    const before = JSON.stringify(w.row.designJson);
    const v = await w.songs.featKimorin('u1', 's1', 'http://x');
    expect(w.calls.split).toBe(1);
    expect(w.calls.voice).toEqual([{ vocals: 'https://cdn/guide.m4a', instrumental: 'https://cdn/inst.m4a', voice: 'kimorin' }]);
    expect(w.inserted).toHaveLength(1);
    const s = w.inserted[0];
    expect(s.title).toBe(`水星のうた ${FEAT_KIMORIN}`);
    expect(s.mixUrl).toBe('https://cdn/stored-kim-mix.m4a');
    expect(s.instrumentalUrl).toBe('https://cdn/inst.m4a');
    expect(s.savedAt).toBeInstanceOf(Date);
    expect(s.mixJson).toEqual({ m: 1 });
    const d = s.designJson as Record<string, unknown>;
    expect(d).toMatchObject({ featOf: 's1', feat: 'kimorin', vocalsUrl: 'https://cdn/stored-kim-voc.m4a', voiced: false });
    // the member's-voice version of the original is not carried over
    expect(d.own).toBeUndefined();
    expect(d.sung).toBeUndefined();
    expect(w.calls.works).toEqual(['s1->s2']);
    expect(v).toMatchObject({ id: 's2', url: 'https://cdn/stored-kim-mix.m4a' });
    // the original song is as it was (only its stems were added by the split)
    expect(JSON.parse(JSON.stringify(w.row.designJson)).own).toEqual(JSON.parse(before).own);
  });
  it('already split: no second split', async () => {
    const w = world({ split: true });
    await w.songs.featKimorin('u1', 's1', 'http://x');
    expect(w.calls.split).toBe(0);
    expect(w.calls.voice).toHaveLength(1);
  });
  it('asked twice: the version made already, nothing converted again', async () => {
    const w = world({ had: true });
    const v = await w.songs.featKimorin('u1', 's1', 'http://x');
    expect(v).toMatchObject({ id: 's-had' });
    expect(w.calls.voice).toHaveLength(0);
    expect(w.inserted).toHaveLength(0);
  });
  it('a song that is not one take, or no KIMORIN voice: refused, nothing made', async () => {
    expect(await code(world({ engine: 'fish' }).songs.featKimorin('u1', 's1', 'http://x'))).toBe('409 FEAT_UNAVAILABLE');
    const w = world({ split: true, noRef: true });
    expect(await code(w.songs.featKimorin('u1', 's1', 'http://x'))).toBe('503 FEAT_UNAVAILABLE');
    expect(w.inserted).toHaveLength(0);
  });
});
