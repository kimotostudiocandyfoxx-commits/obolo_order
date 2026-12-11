import { describe, expect, it } from 'vitest';
import { deleteSeedVoices, seedVoiceName } from './elevenlabs';

const json = (b: unknown, ok = true) => ({ ok, json: async () => b }) as Response;

describe('deleteSeedVoices (client 2026-12-11: a deleted account takes its ElevenLabs voice with it)', () => {
  it('no key: nothing is asked, 0', async () => {
    let called = false;
    expect(await deleteSeedVoices(undefined, 'u-1', (async () => ((called = true), json({}))) as unknown as typeof fetch)).toBe(0);
    expect(called).toBe(false);
  });
  it('deletes only the voices named exactly for this member', async () => {
    const calls: string[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.includes('/v2/voices')) return json({ voices: [{ voice_id: 'a', name: seedVoiceName('u-1') }, { voice_id: 'b', name: seedVoiceName('u-10') }, { voice_id: 'c', name: 'other' }] });
      return json({});
    }) as unknown as typeof fetch;
    expect(await deleteSeedVoices('k', 'u-1', f)).toBe(1);
    expect(calls.filter((c) => c.startsWith('DELETE'))).toEqual(['DELETE https://api.elevenlabs.io/v1/voices/a']);
  });
  it('a failing service never throws', async () => {
    const f = (async () => {
      throw new Error('down');
    }) as unknown as typeof fetch;
    expect(await deleteSeedVoices('k', 'u-1', f)).toBe(0);
  });
});
