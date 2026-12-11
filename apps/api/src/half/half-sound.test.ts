import { describe, expect, it } from 'vitest';
import { deleteSeedVoices } from '../voice/elevenlabs';
import { halfLyricsFallback, readHalfLyrics, readHalfSeeds, seedsView, tmpVoiceAge, tmpVoiceName, TMP_VOICE_MAX_AGE_MS } from './half-sound.service';

const ID = '0f6a2b4c-1111-4222-8333-944455556666';

describe('半月編 H3/H4 helpers', () => {
  it('a temporary voice carries the whole id and when it was made', () => {
    const name = tmpVoiceName(ID, 1_000_000);
    expect(name.startsWith(`obolo-${ID}-tmp-`)).toBe(true);
    expect(tmpVoiceAge(name, 1_000_000 + TMP_VOICE_MAX_AGE_MS + 1)).toBe(TMP_VOICE_MAX_AGE_MS + 1);
    expect(tmpVoiceAge(`obolo-${ID}-seed`)).toBeNull();
    expect(tmpVoiceAge('someone-else')).toBeNull();
  });
  it('reads the kept seeds (cards per colour)', () => {
    const s = readHalfSeeds(JSON.stringify({ red: [{ card: 1, id: 'a' }, { card: 2, id: 'b' }], blue: [{ card: 1 }], yellow: 'x' }));
    expect(seedsView(s)).toEqual({ red: 2, blue: 0, yellow: 0 });
    expect(seedsView(readHalfSeeds(undefined))).toEqual({ red: 0, blue: 0, yellow: 0 });
  });
  it('the lyrics: the chorus always carries the place', () => {
    expect(readHalfLyrics('{"title":"夜","verse":["a","b"],"chorus":["夜の遊園地で","まわる"]}', '夜の遊園地')?.chorus[0]).toBe('夜の遊園地で');
    expect(readHalfLyrics('{"verse":["a"],"chorus":["まわる"]}', '海の底の街')?.chorus[0]).toBe('海の底の街へ');
    expect(readHalfLyrics('nope', 'x')).toBeNull();
    expect(halfLyricsFallback('雪山').chorus.join()).toContain('雪山');
  });
  it('account deletion removes the seed voice and any temporary one left — never anyone else’s', async () => {
    const deleted: string[] = [];
    const f = (async (u: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        deleted.push(u.split('/').pop()!);
        return new Response('', { status: 200 });
      }
      return new Response(JSON.stringify({ voices: [{ voice_id: 'v1', name: `obolo-${ID}-seed` }, { voice_id: 'v2', name: `obolo-${ID}-tmp-abc` }, { voice_id: 'v3', name: `obolo-${ID}x-tmp-abc` }, { voice_id: 'v4', name: 'other' }] }), { status: 200 });
    }) as unknown as typeof fetch;
    expect(await deleteSeedVoices('k', ID, f)).toBe(2);
    expect(deleted).toEqual(['v1', 'v2']);
  });
});
