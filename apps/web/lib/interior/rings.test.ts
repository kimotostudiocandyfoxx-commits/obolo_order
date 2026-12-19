import { describe, expect, it } from 'vitest';
import { HOUR, type InteriorWork, type RoomState } from './model';
import { AUTO_RING, RINGS_CONFIG, fromStored, oneRing, placeInRing, recallFromRing, renameRing, ringsView, syncRings, toStored } from './rings';

const NOW = 1_800_000_000_000;
const w = (i: number, hoursAgo: number | null, pinned = false): InteriorWork => ({ id: `w${i}`, title: `t${i}`, image: `/i${i}.webp`, createdAt: 0, planetId: hoursAgo == null ? null : 'jupiter', publishedAt: hoursAgo == null ? null : NOW - hoursAgo * HOUR, pinned });
const sync = (s: RoomState) => syncRings(s, 'jupiter', NOW);
const ids = (s: RoomState) => s.floors.map((f) => f.workIds);

describe('rings: the default room', () => {
  it('a new user has ONE ring, blank plate, and every work past 88 h flows into it (newest first)', () => {
    const s = sync(oneRing({ works: [w(1, 100), w(2, 300), w(3, 10), w(4, null), w(5, 90)], floors: [] }));
    expect(s.floors).toHaveLength(1);
    expect(s.floors[0]).toMatchObject({ id: AUTO_RING, name: RINGS_CONFIG.defaultPlateText });
    expect(RINGS_CONFIG.defaultPlateText).toBe('');
    expect(ids(s)[0]).toEqual(['w5', 'w1', 'w2']);
  });
  it('the auto-fill ring exists even when empty, and stays the bottom ring', () => {
    expect(sync({ works: [], floors: [] }).floors).toEqual([{ id: AUTO_RING, name: '', workIds: [] }]);
    const s = sync({ works: [w(1, 100), w(2, 200)], floors: [{ id: 'r1', name: 'すき', workIds: ['w2'] }] });
    expect(s.floors.map((f) => f.id)).toEqual([AUTO_RING, 'r1']);
    expect(ids(s)).toEqual([['w1'], ['w2']]);
  });
  it('works moved by hand stay put; new arrivals only go to the auto-fill ring', () => {
    let s = sync({ works: [w(1, 200), w(2, 300)], floors: [] });
    s = sync(placeInRing(s, 'w2', 'above').state);
    const top = s.floors[1].id;
    s = sync({ ...s, works: [...s.works, w(3, 89)] });
    expect(ids(s)).toEqual([['w3', 'w1'], ['w2']]);
    expect(s.floors[1].id).toBe(top);
  });
});

describe('rings: drag', () => {
  const base = () => sync({ works: [w(1, 100), w(2, 200), w(3, 300)], floors: [] });
  it('lifting a work above the top ring makes a new blank ring there', () => {
    const r = placeInRing(base(), 'w1', 'above');
    expect(r.ok).toBe(true);
    const s = sync(r.state);
    expect(s.floors).toHaveLength(2);
    expect(s.floors[1]).toMatchObject({ name: '', workIds: ['w1'] });
  });
  it('moves between rings, both ways, at the index under the finger', () => {
    let s = sync(placeInRing(base(), 'w1', 'above').state);
    const top = s.floors[1].id;
    s = sync(placeInRing(s, 'w3', top, 0).state);
    expect(ids(s)).toEqual([['w2'], ['w3', 'w1']]);
    s = sync(placeInRing(s, 'w1', AUTO_RING, 1).state);
    expect(ids(s)).toEqual([['w2', 'w1'], ['w3']]);
  });
  it('an emptied blank ring disappears; a named one stays; the auto-fill ring always stays', () => {
    let s = sync(placeInRing(base(), 'w1', 'above').state);
    const top = s.floors[1].id;
    expect(sync(placeInRing(s, 'w1', AUTO_RING).state).floors).toHaveLength(1);
    s = renameRing(s, top, 'すき');
    expect(sync(placeInRing(s, 'w1', AUTO_RING).state).floors.map((f) => f.name)).toEqual(['', 'すき']);
    // emptying the auto-fill ring keeps it
    let t = sync({ works: [w(1, 100)], floors: [] });
    t = sync(placeInRing(t, 'w1', 'above').state);
    expect(t.floors.map((f) => f.workIds.length)).toEqual([0, 1]);
  });
  it('at most 8 rings', () => {
    let s = sync({ works: Array.from({ length: 10 }, (_, i) => w(i, 100 + i)), floors: [] });
    for (let i = 0; i < 7; i++) s = sync(placeInRing(s, `w${i}`, 'above').state);
    expect(s.floors).toHaveLength(8);
    const r = placeInRing(s, 'w9', 'above');
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.reason).toBe('max-rings');
  });
  it('the room still shows at most 88 works in all', () => {
    const s = sync({ works: Array.from({ length: 95 }, (_, i) => w(i, 100 + i)), floors: [] });
    expect(ringsView(s, 'jupiter', NOW).total).toBe(88);
  });
});

describe('rings: names and storage', () => {
  it('any name up to 8 characters, one line; empty is allowed (blank plate)', () => {
    const s = sync({ works: [w(1, 100)], floors: [] });
    expect(renameRing(s, AUTO_RING, '  とても ながい なまえです  ').floors[0].name).toBe('とても ながい ');
    expect(renameRing(renameRing(s, AUTO_RING, 'すき'), AUTO_RING, '').floors[0].name).toBe('');
  });
  it('recall: off its ring; an emptied blank ring goes', () => {
    let s = sync(placeInRing(sync({ works: [w(1, 100), w(2, 200)], floors: [] }), 'w1', 'above').state);
    s = sync(recallFromRing(s, 'w1'));
    expect(s.floors).toHaveLength(1);
    expect(s.works.find((x) => x.id === 'w1')?.planetId).toBeNull();
  });
  it('stores as { rings: [{ id, name, order, workIds }] } and reads it back', () => {
    const s = sync(placeInRing(sync({ works: [w(1, 100), w(2, 200)], floors: [] }), 'w1', 'above').state);
    const st = toStored(s);
    expect(st.rings.map((r) => r.order)).toEqual([0, 1]);
    expect(fromStored(JSON.parse(JSON.stringify(st)))).toEqual(s);
    expect(fromStored({ works: [], floors: [] })).toBeNull();
  });
});
