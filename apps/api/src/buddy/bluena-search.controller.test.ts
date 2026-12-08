import { describe, expect, it } from 'vitest';
import { MemoryKv } from '../infra/kv';
import { BluenaSearchController, parseBluenaQuery } from './bluena-search.controller';

describe('ask Bati in Bluena (client 2026-12-08)', () => {
  it('reads the model\'s JSON, checked', () => {
    expect(parseBluenaQuery('```json\n{"kinds":["song"],"moods":["night"]}\n```')).toEqual({ kinds: ['song'], moods: ['night'] });
    expect(parseBluenaQuery('{"kinds":["movie"]}')).toBeNull();
    expect(parseBluenaQuery('no')).toBeNull();
  });
  it('the model first, the rules when it fails or is missing', async () => {
    const ok = new BluenaSearchController(new MemoryKv(), { name: 'x', chat: async () => '{"kinds":["art"],"colours":["blue"]}' } as never);
    expect(await ok.query('u1', { text: '青い絵' })).toEqual({ query: { kinds: ['art'], colours: ['blue'] }, by: 'model' });
    const down = new BluenaSearchController(new MemoryKv(), { name: 'x', chat: async () => { throw new Error('down'); } } as never);
    expect((await down.query('u1', { text: 'この前の夜っぽい曲' })).by).toBe('rules');
    const none = new BluenaSearchController(new MemoryKv());
    expect((await none.query('u1', { text: '青い絵' })).query.kinds).toEqual(['art']);
  });
});
