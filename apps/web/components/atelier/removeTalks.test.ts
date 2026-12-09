import { beforeEach, describe, expect, it } from 'vitest';
import { removeTalks, replaceTalks, talks, type Talk } from './shelf';
import { lobbyTalks } from './rooms';

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});

const talk = (id: string, room = false): Talk => ({ id, at: '2026-12-09T10:00:00Z', msgs: [{ id: `${id}-1`, who: 'me', text: 'やっほー' }], ...(room ? { room: { kind: 'song' } as never } : {}) });

describe('deleting rooms and the lobby talk from the ≡ (client 2026-12-09)', () => {
  it('a room goes, the others stay', () => {
    replaceTalks([talk('lobby-1'), talk('room-a', true), talk('room-b', true)]);
    const gone = removeTalks(['room-a']);
    expect(gone.map((t) => t.id)).toEqual(['room-a']);
    expect(talks().map((t) => t.id)).toEqual(['lobby-1', 'room-b']);
  });

  it('clearing the lobby keeps every room', () => {
    replaceTalks([talk('lobby-1'), talk('lobby-2'), talk('room-a', true)]);
    removeTalks(lobbyTalks(talks()).map((t) => t.id));
    expect(talks().map((t) => t.id)).toEqual(['room-a']);
  });
});
