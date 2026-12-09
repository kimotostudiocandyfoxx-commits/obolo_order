import { beforeEach, describe, expect, it } from 'vitest';
import type { Api, BatiTalkMessage, RoomBookmark } from '@/lib/api';
import { saveTalk, talks, type Talk } from './shelf';
import { bookmarkOf, flush, hashOf, mergeMsgs, mergeRoom, pendingOf, pull, roomSummary, slimMsg } from './talkSync';
import type { Msg } from './work';

const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
};

/** a server in memory (the API's own rules: by id, marks forward) */
function fakeApi(fail = false) {
  const talksOn = new Map<string, { talkAt: string; msgs: Map<string, BatiTalkMessage> }>();
  const rooms = new Map<string, RoomBookmark>();
  const a = {
    pushBatiTalk: async (id: string, b: { talkAt: string; msgs: BatiTalkMessage[] }) => {
      if (fail) throw new Error('offline');
      const t = talksOn.get(id) ?? { talkAt: b.talkAt, msgs: new Map() };
      for (const m of b.msgs) t.msgs.set(m.id, m);
      talksOn.set(id, t);
      return { saved: b.msgs.length };
    },
    batiTalks: async () => [...talksOn.entries()].map(([talkId, t]) => ({ talkId, talkAt: t.talkAt, count: t.msgs.size, lastAt: t.talkAt })),
    batiTalkMessages: async (id: string) => [...(talksOn.get(id)?.msgs.values() ?? [])],
    roomBookmarks: async () => [...rooms.values()],
    saveRoomBookmark: async (id: string, b: Partial<RoomBookmark> & { kind: string }) => {
      if (fail) throw new Error('offline');
      const r = { id, title: null, workId: null, thumb: null, spell: [], summary: null, status: 'making', doneAt: null, seenAt: null, toldAt: null, createdAt: '', updatedAt: '', ...b } as RoomBookmark;
      rooms.set(id, r);
      return r;
    },
  } as unknown as Api;
  return { a, talksOn, rooms };
}

const me = (id: string, text: string): Msg => ({ id, who: 'me', text });
const bati = (id: string, text: string): Msg => ({ id, who: 'bati', text });

beforeEach(() => mem.clear());

describe('Bati talks follow the account (client 2026-12-09)', () => {
  it('a message is cut to what is worth keeping (no data: URLs; a work is its identity)', () => {
    expect(slimMsg({ id: 'm', who: 'me', text: 'x', file: { name: 'a.png', url: 'data:image/png;base64,AA' } } as unknown as Msg)).toEqual({ id: 'm', who: 'me', text: 'x', file: { name: 'a.png' } });
    const w = slimMsg({ id: 'w', who: 'work', work: { id: 'w1', kind: 'novel', status: 'ready', title: '本', book: { chapters: ['…'] } } } as unknown as Msg)!;
    expect(w.work).toEqual({ id: 'w1', kind: 'novel', status: 'ready', title: '本' });
    expect(slimMsg({ id: 'w', who: 'work', work: { id: 'w2', kind: 'art', status: 'making' } } as unknown as Msg)).toBeNull();
  });

  it('sends only what changed; a failed send stays pending (offline)', async () => {
    saveTalk({ id: 'talk-1', at: '2026-12-09T10:00:00.000Z', msgs: [me('m1', 'やっほー'), bati('b1', 'やっほー！')] });
    const off = fakeApi(true);
    await flush(off.a);
    expect(off.talksOn.size).toBe(0);
    const on = fakeApi();
    await flush(on.a);
    expect(on.talksOn.get('talk-1')!.msgs.size).toBe(2);
    expect(pendingOf(talks()[0], { m1: hashOf(slimMsg(me('m1', 'やっほー'))), b1: hashOf(slimMsg(bati('b1', 'やっほー！'))) })).toEqual([]);
  });

  it('merges by id: the device keeps its order, the server-only ones go in by place, a finished card wins', () => {
    const local: Msg[] = [me('m1', 'a'), { id: 'w', who: 'work', work: { id: 'w1', kind: 'art', status: 'making', job: { id: 'j' } } } as unknown as Msg];
    const remote: BatiTalkMessage[] = [
      { id: 'm1', pos: 0, msg: { who: 'me', text: 'a' } },
      { id: 'w', pos: 1, msg: { who: 'work', work: { id: 'w1', kind: 'art', status: 'ready', title: '月の猫' } } },
      { id: 'b9', pos: 2, msg: { who: 'bati', text: 'できたよ' } },
    ];
    const got = mergeMsgs(local, remote);
    expect(got.map((m) => m.id)).toEqual(['m1', 'w', 'b9']);
    expect((got[1] as Extract<Msg, { who: 'work' }>).work.status).toBe('ready');
  });

  it('a room on another device comes in from its bookmark (no talk text needed)', async () => {
    const { a, rooms } = fakeApi();
    rooms.set('room-abc1', { id: 'room-abc1', kind: 'song', title: 'よるのステップ', workId: 'w1', thumb: null, spell: ['夜', 'ポップ'], summary: '曲の部屋。スペル：夜・ポップ。', status: 'done', doneAt: '2026-12-09T10:00:00.000Z', seenAt: null, toldAt: null, createdAt: '2026-12-09T09:00:00.000Z', updatedAt: '' });
    await pull(a);
    const r = talks().find((t) => t.id === 'room-abc1')!;
    expect(r.room?.title).toBe('よるのステップ');
    expect(r.room?.summary).toContain('スペル');
    expect(r.msgs).toEqual([]);
  });

  it('a room’s bookmark: rule-made summary with spell, asks and works; marks only move forward', () => {
    const t: Talk = {
      id: 'room-abc1',
      at: '2026-12-09T09:00:00.000Z',
      room: { kind: 'song', title: 'よるのステップ', doneAt: '2026-12-09T10:00:00.000Z' },
      msgs: [me('m1', '夜っぽい曲を作って'), { id: 'p', who: 'bati', text: 'スペル', plan: { kind: 'song', tags: [{ ja: '夜', en: 'night' }, { ja: 'ポップ', en: 'pop' }], price: 3, have: 88 } } as unknown as Msg, { id: 'w', who: 'work', work: { id: 'w1', kind: 'song', status: 'ready', title: 'よるのステップ' } } as unknown as Msg],
    };
    const s = roomSummary(t);
    expect(s).toContain('スペル：夜・ポップ');
    expect(s).toContain('「夜っぽい曲を作って」');
    expect(s.length).toBeLessThanOrEqual(600);
    expect(bookmarkOf(t)?.status).toBe('done');
    const merged = mergeRoom({ kind: 'song', seenAt: '2026-12-09T12:00:00.000Z' }, { id: 'room-abc1', kind: 'song', title: null, workId: null, thumb: null, spell: [], summary: null, status: 'done', doneAt: '2026-12-09T10:00:00.000Z', seenAt: '2026-12-09T11:00:00.000Z', toldAt: null, createdAt: '', updatedAt: '' });
    expect(merged.seenAt).toBe('2026-12-09T12:00:00.000Z');
    expect(merged.doneAt).toBe('2026-12-09T10:00:00.000Z');
  });
});
