import { describe, expect, it } from 'vitest';
import { TALK_REACTIONS_KEPT, TALK_REACTIONS_PER_MINUTE } from '@obolo/shared';
import { MemoryKv } from '../infra/kv';
import { addReaction, listReactions, reactionKey } from './talk-reactions';

describe('talk reactions (client 2026-12-09)', () => {
  it('a talk of two shares one key for both; a story character is per member', () => {
    expect(reactionKey('pair', 'b', 'a')).toBe(reactionKey('pair', 'a', 'b'));
    expect(reactionKey('character', 'a', 'kimorin')).not.toBe(reactionKey('character', 'b', 'kimorin'));
  });

  it('adds, lists since a time, caps the kept list', async () => {
    const kv = new MemoryKv();
    const key = reactionKey('group', 'me', 'g1');
    const t0 = 1_700_000_000_000;
    for (let k = 0; k < TALK_REACTIONS_KEPT + 3; k++) await addReaction(kv, key, `u${k}`, { r: 'clap' }, t0 + k * 61_000);
    const all = await listReactions(kv, key);
    expect(all).toHaveLength(TALK_REACTIONS_KEPT);
    const later = await listReactions(kv, key, all[all.length - 2].at);
    expect(later).toHaveLength(1);
  });

  it('refuses unknown kinds and too many a minute', async () => {
    const kv = new MemoryKv();
    const key = reactionKey('pair', 'a', 'b');
    await expect(addReaction(kv, key, 'a', { r: 'boom' })).rejects.toThrow();
    const t = 1_700_000_000_000;
    for (let k = 0; k < TALK_REACTIONS_PER_MINUTE; k++) await addReaction(kv, key, 'a', { r: 'lol' }, t);
    await expect(addReaction(kv, key, 'a', { r: 'lol' }, t)).rejects.toThrow();
  });
});
