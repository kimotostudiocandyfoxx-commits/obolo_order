import { describe, expect, it } from 'vitest';
import { canFly, cardOf, entriesOf, flyTarget, flyVerdict, listBluena, openItem, sendToFriend, sendToFriendId, type BluenaEntry } from './api';
import { fromShelf } from './shelfSync';
import { setBluenaStore, createMockBluenaStore } from './store';
import type { CoreBluena, CoreBluenaItem } from './coreTypes';
import { DOCK_SCREENS, dockBox, dockOnPath } from './dock';

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const mk = (n: number, o: Partial<CoreBluenaItem> = {}): CoreBluenaItem => ({ id: U(n), source: 'made', kind: 'art', title: `t${n}`, imageUrl: `/i${n}.webp`, author: 'me', authorId: U(900), planet: 'jupiter', bytes: 10, at: 1000 + n, fromMessage: null, fly: 'ready', ...o });
const shelf = (o: Partial<CoreBluena> = {}): CoreBluena => ({ made: [mk(1), mk(2, { kind: 'song', audioUrl: '/a.m4a', planet: 'mercury', fly: 'posted' }), mk(3, { fly: 'back' })], collected: [mk(4, { source: 'collected', author: 'friend', authorId: U(901), planet: 'moon', fly: undefined })], folders: [], listVersion: 1, bagFull: false, savedCount: 1, ...o });

describe('the shelf as a flat list (what the furniture lane reads)', () => {
  const list = entriesOf(fromShelf(shelf()));
  it('keeps work id, kind, owner, created_at and the flight state', () => {
    expect(list.map((e) => e.id)).toEqual([U(1), U(2), U(3), U(4)]);
    expect(list[0]).toMatchObject({ id: U(1), kind: 'art', source: 'made', ownerId: U(900), createdAt: 1001, fly: 'ready' });
    expect(list[3]).toMatchObject({ source: 'collected', ownerId: U(901), author: 'friend' });
  });
  it('D3: only an own work that was never flown can fly; a kept one, a flown one and a taken-back one cannot', () => {
    expect(list.map((e) => canFly(e))).toEqual([true, false, false, false]);
    expect(flyVerdict(list[1])).toEqual({ ok: false, reason: 'already_posted' });
    expect(flyVerdict(list[2])).toEqual({ ok: false, reason: 'taken_back' });
    expect(flyVerdict(list[3])).toEqual({ ok: false, reason: 'not_mine' });
  });
  it('a picture flies to Jupiter, a song to Mercury; anything else does not fly', () => {
    expect(flyTarget({ kind: 'art' })).toBe('jupiter');
    expect(flyTarget({ kind: 'song' })).toBe('mercury');
    expect(flyTarget({ kind: 'voice' as never })).toBeNull();
    expect(canFly({ source: 'made', kind: 'voice' as never, fly: 'ready' })).toBe(false);
  });
  it('openItem gives the viewer what it needs, and nothing when the file is gone', () => {
    expect(openItem(list[0])).toMatchObject({ kind: 'art', imageUrl: '/i1.webp', mine: true });
    expect(openItem(list[1])).toMatchObject({ kind: 'song', audioUrl: '/a.m4a' });
    const broken: BluenaEntry = { ...list[0], imageUrl: undefined };
    expect(openItem(broken)).toBeNull();
  });
  it('listBluena reads the store; an empty shelf is an empty list (Bluena starts empty)', async () => {
    setBluenaStore(createMockBluenaStore(fromShelf(shelf({ made: [], collected: [] }))));
    expect(await listBluena()).toEqual({ ok: true, value: [] });
    setBluenaStore(createMockBluenaStore(fromShelf(shelf())));
    const r = await listBluena();
    expect(r.ok && r.value.length).toBe(4);
    setBluenaStore(null);
  });
});

describe('sendToFriend: one work card into a chat', () => {
  const list = entriesOf(fromShelf(shelf()));
  const sent: unknown[] = [];
  const api = { send: async (id: string, body: unknown, key?: string) => { sent.push({ id, body, key }); return { message: { id: 'm1' } as never, replay: false }; }, openDm: async (f: string) => ({ id: `dm-${f}` }) as never };
  it('sends kind work with the first item as workId and the card in meta.wc; max 4 items', async () => {
    const r = await sendToFriend(api, 't1', list.slice(0, 2), 'k1');
    expect(r).toEqual({ ok: true, messageId: 'm1', replay: false });
    const b = (sent[0] as { body: { kind: string; workId: string; meta: { wc: { v: number; items: { id: string }[] } } } }).body;
    expect(b).toMatchObject({ kind: 'work', workId: U(1) });
    expect(b.meta.wc.items.map((i) => i.id)).toEqual([U(1), U(2)]);
    expect((sent[0] as { key: string }).key).toBe('k1');
  });
  it('by friend id: opens the one-to-one chat first', async () => {
    await sendToFriendId(api, 'fr1', [list[0]]);
    expect((sent[1] as { id: string }).id).toBe('dm-fr1');
  });
  it('nothing sendable = a calm refusal, nothing is sent; a failing line answers NETWORK', async () => {
    const n = sent.length;
    expect(await sendToFriend(api, 't1', [])).toEqual({ ok: false, error: { code: 'NOT_SENDABLE' } });
    expect(sent.length).toBe(n);
    expect(cardOf({ ...list[0], kind: 'voice' as never })).toBeNull();
    const bad = { send: async () => { throw new Error('x'); } };
    expect(await sendToFriend(bad, 't1', [list[0]])).toMatchObject({ ok: false, error: { code: 'NETWORK' } });
  });
});

describe('the shared Bluena icon: where it shows and that it keeps clear of the back button row', () => {
  it('main screens only (and their sub-paths)', () => {
    for (const p of DOCK_SCREENS) expect(dockOnPath(p)).toBe(true);
    expect(dockOnPath('/friends/new')).toBe(true);
    expect(dockOnPath('/')).toBe(false);
    expect(dockOnPath('/bluena')).toBe(false);
    expect(dockOnPath('/entering')).toBe(false);
    expect(dockOnPath(null)).toBe(false);
  });
  it('the box is 44 px, starts below the 12..56 back-button row and inside iPhone portrait 360/390/430 and iPad 820', () => {
    const b = dockBox({ top: 47, left: 0 }); // a notch
    expect(b.right - b.left).toBe(44);
    expect(b.top).toBeGreaterThanOrEqual(56 + 47);
    for (const w of [360, 390, 430, 820]) expect(b.right).toBeLessThan(w * 0.2); // far from the right-hand menu / sound buttons
  });
});
