import { describe, expect, it } from 'vitest';
import {
  ARRIVALS_ID, HOUR, MAX_FLOORS, MAX_SHOWN, canAddFloor, canMove, cleanName, deleteFloor, isInside, moveFloor, moveToFloor, moveWork, movingIn, nextFloorName, placeWork, outsideWorks, publishedOf, recallWork, renameFloor, roomView,
  sendWork, stageFor, syncRoom, togglePin, visitorView, type InteriorWork, type RoomState,
} from './model';
import { mockRoom } from './mock';
import { frontIndex, layoutFor, ringDelta, scrubIndex, slotPose, snapFloor, snapRot, turnTarget, visibleIndices, wrap } from './ring';

const NOW = 1_800_000_000_000;
const P = 'jupiter';
const w = (id: string, hoursAgo: number | null, pinned = false): InteriorWork => ({
  id, title: id, image: `/${id}.webp`, createdAt: NOW - 5000 * HOUR, planetId: hoursAgo == null ? null : P, publishedAt: hoursAgo == null ? null : NOW - hoursAgo * HOUR, pinned,
});
/** a room with floors of the given sizes, all works inside (older than 88 h) */
function room(...sizes: number[]): RoomState {
  const works: InteriorWork[] = [];
  const floors = sizes.map((n, f) => ({ id: `F${f}`, name: `階${f}`, workIds: Array.from({ length: n }, (_, i) => { const x = w(`w${f}-${i}`, 100 + f * 50 + i); works.push(x); return x.id; }) }));
  return { works, floors };
}
const ids = (s: RoomState) => roomView(s, P, NOW).floors.map((f) => f.works.map((x) => x.id));
const names = (s: RoomState) => roomView(s, P, NOW).floors.map((f) => f.name);

describe('the 88-hour rule', () => {
  it('outside for 88 h after publishing, then inside', () => {
    expect(isInside(w('a', 87.9), P, NOW)).toBe(false);
    expect(isInside(w('a', 88), P, NOW)).toBe(true);
    expect(isInside(w('a', null), P, NOW)).toBe(false);
    expect(isInside({ ...w('a', 300), planetId: 'mercury' }, P, NOW)).toBe(false);
    expect(outsideWorks([w('a', 2), w('b', 100), w('c', 50)], P, NOW).map((x) => x.id)).toEqual(['a', 'c']);
  });
});

describe('floors are folders', () => {
  it('any count per floor; the room shows the floors in order', () => {
    const s = room(2, 7, 20, 40);
    const v = roomView(s, P, NOW);
    expect(v.floors.map((f) => f.works.length)).toEqual([2, 7, 20, 40]);
    expect(v.total).toBe(69);
  });
  it('young, private and duplicate works never show; empty floors disappear', () => {
    const s = room(2, 1);
    s.works.push(w('young', 10), w('priv', null));
    s.floors[0].workIds.push('young', 'priv', 'w0-0');
    s.works.find((x) => x.id === 'w1-0')!.planetId = null; // recalled elsewhere
    expect(ids(s)).toEqual([['w0-0', 'w0-1']]);
  });
  it('new arrivals land on the auto floor ついたばかり at the end, newest first', () => {
    const s = room(3);
    s.works.push(w('old', 120), w('new', 90));
    const v = syncRoom(s, P, NOW);
    expect(v.floors.map((f) => f.id)).toEqual(['F0', ARRIVALS_ID]);
    expect(v.floors[1].name).toBe('ついたばかり');
    expect(v.floors[1].workIds).toEqual(['new', 'old']);
    // later arrivals join that floor (even after the owner moved it) at its front, after its pins
    const moved = moveFloor(v, ARRIVALS_ID, -1);
    const pinned = togglePin(moved, 'old');
    pinned.works.push(w('newer', 89));
    const v2 = syncRoom(pinned, P, NOW);
    expect(v2.floors[0].id).toBe(ARRIVALS_ID);
    expect(v2.floors[0].workIds).toEqual(['old', 'newer', 'new']);
  });
  it('with 8 floors already, arrivals go to the last floor', () => {
    const s = room(1, 1, 1, 1, 1, 1, 1, 1);
    s.works.push(w('new', 90));
    const v = syncRoom(s, P, NOW);
    expect(v.floors).toHaveLength(MAX_FLOORS);
    expect(v.floors[7].workIds).toEqual(['new', 'w7-0']);
  });
  it('total displayed never exceeds 88', () => {
    const s = room(50, 50);
    expect(roomView(s, P, NOW).total).toBe(MAX_SHOWN);
    expect(roomView(s, P, NOW).floors[1].works).toHaveLength(38);
  });
  it('rename (trimmed, max 8 chars), reorder, delete', () => {
    let s = room(2, 3, 1);
    s = renameFloor(s, 'F1', '  とってもすきな絵たちです  ');
    expect(names(s)[1]).toBe('とってもすきな絵');
    expect(cleanName('   ')).toBe('');
    expect(renameFloor(s, 'F1', '   ')).toBe(s);
    s = moveFloor(s, 'F2', -1);
    expect(s.floors.map((f) => f.id)).toEqual(['F0', 'F2', 'F1']);
    expect(moveFloor(s, 'F0', -1)).toBe(s);
    // deleting a floor: its works join the floor before it (floor #1's join the next)
    const d = deleteFloor(s, 'F2');
    expect(d.floors.map((f) => f.id)).toEqual(['F0', 'F1']);
    expect(d.floors[0].workIds).toEqual(['w0-0', 'w0-1', 'w2-0']);
    const d1 = deleteFloor(d, 'F0');
    expect(d1.floors.map((f) => f.id)).toEqual(['F1']);
    expect(d1.floors[0].workIds.slice(-3)).toEqual(['w0-0', 'w0-1', 'w2-0']);
    expect(deleteFloor(d1, 'F1')).toBe(d1);
  });
  it('move a work to another floor or to a new floor (max 8 floors)', () => {
    let s = room(3, 2);
    const r = moveToFloor(s, 'w0-1', 'F1');
    expect(r.ok).toBe(true);
    s = r.state;
    expect(ids(s)).toEqual([['w0-0', 'w0-2'], ['w1-0', 'w1-1', 'w0-1']]);
    const n = moveToFloor(s, 'w1-0', 'new', 'キャラ');
    expect(n.ok && n.state.floors.map((f) => f.name)).toEqual(['階0', '階1', 'キャラ']);
    expect(moveToFloor(s, 'w0-0', 'F0')).toMatchObject({ ok: false, reason: 'same' });
    expect(moveToFloor(s, 'zz', 'F0')).toMatchObject({ ok: false, reason: 'not-found' });
    const full = room(2, 1, 1, 1, 1, 1, 1, 1);
    expect(canAddFloor(full)).toBe(false);
    expect(moveToFloor(full, 'w0-0', 'new')).toMatchObject({ ok: false, reason: 'max-floors' });
    // the last work of a floor may start a new floor (its old floor disappears)
    expect(moveToFloor(full, 'w3-0', 'new').ok).toBe(true);
    // moving the last work away removes the emptied floor
    const e = moveToFloor(room(1, 2), 'w0-0', 'F1');
    expect(e.ok && e.state.floors.map((f) => f.id)).toEqual(['F1']);
  });
});

describe('drag and drop (placeWork)', () => {
  it('reorders on the same floor, pins stay first', () => {
    let s = togglePin(room(5), 'w0-4'); // w0-4 | w0-0 w0-1 w0-2 w0-3
    const r = placeWork(s, 'w0-3', 'F0', 1);
    expect(r.ok && ids(r.state)[0]).toEqual(['w0-4', 'w0-3', 'w0-0', 'w0-1', 'w0-2']);
    s = r.ok ? r.state : s;
    // an unpinned work cannot be dropped before the pins; a pinned one stays among the pins
    const r2 = placeWork(s, 'w0-2', 'F0', 0);
    expect(r2.ok && ids(r2.state)[0][1]).toBe('w0-2');
    const r3 = placeWork(s, 'w0-4', 'F0', 4);
    expect(r3.ok && ids(r3.state)[0][0]).toBe('w0-4');
  });
  it('moves to another floor at the drop place (unpinned); an emptied floor disappears', () => {
    const s = togglePin(room(1, 3), 'w0-0');
    const r = placeWork(s, 'w0-0', 'F1', 1);
    expect(r.ok && ids(r.state)).toEqual([['w1-0', 'w0-0', 'w1-1', 'w1-2']]);
    expect(r.ok && r.state.works.find((x) => x.id === 'w0-0')!.pinned).toBe(false);
  });
  it('a drop on the new-floor slot makes a floor at the top with the next preset name', () => {
    const s = renameFloor(room(2, 2), 'F0', 'お気に入り');
    const r = placeWork(s, 'w1-1', 'new', 0);
    expect(r.ok && names(r.state)).toEqual(['お気に入り', '階1', 'さいしん']);
    expect(nextFloorName({ works: [], floors: [] })).toBe('お気に入り');
    expect(placeWork(room(2, 1, 1, 1, 1, 1, 1, 1), 'w0-0', 'new', 0)).toMatchObject({ ok: false, reason: 'max-floors' });
    expect(placeWork(s, 'zz', 'F0', 0)).toMatchObject({ ok: false, reason: 'not-found' });
  });
});

describe('order on a floor and pins', () => {
  it('pins first in pin order; unpin returns to the first place after the pins', () => {
    let s = room(5);
    s = togglePin(s, 'w0-3');
    s = togglePin(s, 'w0-1');
    expect(ids(s)[0]).toEqual(['w0-3', 'w0-1', 'w0-0', 'w0-2', 'w0-4']);
    s = togglePin(s, 'w0-3');
    expect(ids(s)[0]).toEqual(['w0-1', 'w0-3', 'w0-0', 'w0-2', 'w0-4']);
  });
  it('move toward the front / back within its group', () => {
    let s = togglePin(room(4), 'w0-2'); // w0-2 | w0-0 w0-1 w0-3
    expect(canMove(s, 'w0-0', -1)).toBe(false);
    expect(canMove(s, 'w0-3', 1)).toBe(false);
    s = moveWork(s, 'w0-1', -1);
    expect(ids(s)[0]).toEqual(['w0-2', 'w0-1', 'w0-0', 'w0-3']);
    expect(moveWork(s, 'w0-2', 1)).toBe(s);
  });
  it('a moved work loses its pin', () => {
    const s = togglePin(room(2, 1), 'w0-1');
    const r = moveToFloor(s, 'w0-1', 'F1');
    expect(r.ok && r.state.works.find((x) => x.id === 'w0-1')!.pinned).toBe(false);
  });
});

describe('send / recall / undo', () => {
  const many = (n: number, pins = 0) => Array.from({ length: n }, (_, i) => w(`p${i}`, 5000 - i, i < pins));
  it('send publishes now; never mutates', () => {
    const list = [w('a', null)];
    const r = sendWork(list, 'a', P, NOW);
    expect(r.ok && r.works[0]).toMatchObject({ planetId: P, publishedAt: NOW });
    expect(list[0].planetId).toBe(null);
    expect(sendWork(r.works, 'a', P, NOW)).toMatchObject({ ok: false, reason: 'already' });
  });
  it('the 89th send returns the oldest unpinned to the Moon', () => {
    const list = [...many(88, 2), w('new', null)];
    const r = sendWork(list, 'new', P, NOW);
    expect(r.ok && r.bumped).toBe('p2');
    expect(publishedOf(r.works, P)).toHaveLength(88);
  });
  it('all 88 pinned: blocked', () => {
    expect(sendWork([...many(88, 88), w('new', null)], 'new', P, NOW)).toMatchObject({ ok: false, reason: 'all-pinned' });
  });
  it('recall: private, off its floor, an emptied floor disappears; undo = the previous state', () => {
    const s = room(1, 2);
    const r = recallWork(s, 'w0-0');
    expect(r.works.find((x) => x.id === 'w0-0')).toMatchObject({ planetId: null, publishedAt: null, pinned: false });
    expect(ids(r)).toEqual([['w1-0', 'w1-1']]);
    expect(ids(s)).toEqual([['w0-0'], ['w1-0', 'w1-1']]);
  });
});

describe('visitors, moving in, growth, the mock', () => {
  it('visitors see the same floors and order', () => {
    const s = togglePin(room(3, 2), 'w0-2');
    expect(visitorView(s, P, NOW)).toEqual(roomView(s, P, NOW));
  });
  it('moving in: crossed since the last visit, earliest first, max 3 animated', () => {
    const list = [w('a', 89), w('b', 90), w('c', 91), w('d', 92), w('e', 120), w('f', 80)];
    const m = movingIn(list, P, NOW - 10 * HOUR, NOW);
    expect(m.animated.map((x) => x.id)).toEqual(['d', 'c', 'b']);
    expect(m.silent.map((x) => x.id)).toEqual(['a']);
  });
  it('growth stages follow the total', () => {
    expect([0, 1, 3, 6, 11, 20, 33, 55, 88].map(stageFor)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect([2, 19, 21, 87, 120].map(stageFor)).toEqual([1, 4, 5, 7, 8]);
  });
  it('the mock: 5 floors (2 / 7 / 20 / 40 / 3 arrivals), 5 outside, 3 moving in', () => {
    const me = mockRoom('me', NOW);
    const v = roomView(me, P, NOW);
    expect(v.floors.map((f) => f.works.length)).toEqual([2, 7, 20, 40, 3]);
    expect(v.floors[4].name).toBe('ついたばかり');
    expect(v.total).toBeLessThanOrEqual(MAX_SHOWN);
    expect(outsideWorks(me.works, P, NOW)).toHaveLength(5);
    expect(movingIn(me.works, P, NOW - 12 * HOUR, NOW).animated).toHaveLength(3);
    expect(v.floors[0].works.every((x) => x.pinned)).toBe(true);
    expect(roomView(mockRoom('empty', NOW), P, NOW).total).toBe(0);
    expect(roomView(mockRoom('friend1', NOW), P, NOW).floors.map((f) => f.works.length)).toEqual([5, 9]);
  });
});

describe('the carousel: ring (<= 12) and window (more)', () => {
  it('layouts', () => {
    expect(layoutFor(2)).toMatchObject({ mode: 'ring', S: 6 });
    expect(layoutFor(12)).toMatchObject({ mode: 'ring', S: 12 });
    expect(layoutFor(13)).toMatchObject({ mode: 'window', S: 13 });
  });
  it('front pose biggest; ring back faded; window hides far works', () => {
    const L = layoutFor(11);
    const f = slotPose(0, 0, L);
    expect(f.scale).toBeCloseTo(1.15, 5);
    expect(f.fade).toBe(0);
    expect(slotPose(1, 0, L).scale / f.scale).toBeLessThan(0.92);
    expect(slotPose(5, 0, L).fade).toBeGreaterThan(0.5);
    const W = layoutFor(40);
    expect(slotPose(2, 0, W).show).toBe(1);
    expect(slotPose(5, 0, W).show).toBe(0);
    expect(slotPose(39, 0, W).show).toBe(1); // wraps round
    // the frame size stays the same whatever the count
    expect(slotPose(0, 0, W).scale).toBeCloseTo(slotPose(0, 0, layoutFor(13)).scale, 5);
  });
  it('visible works: all of a ring, the window round the front', () => {
    expect(visibleIndices(0, layoutFor(5))).toEqual([0, 1, 2, 3, 4]);
    const v = visibleIndices(0, layoutFor(40));
    expect(v).toHaveLength(9);
    expect(v).toContain(36);
    expect(v).toContain(4);
    expect(v).not.toContain(5);
    expect(visibleIndices(20.4, layoutFor(40)).sort((a, b) => a - b)).toEqual([16, 17, 18, 19, 20, 21, 22, 23, 24]);
  });
  it('wrap / delta / front', () => {
    expect(wrap(-1, 11)).toBe(10);
    expect(ringDelta(10, 0, 11)).toBe(-1);
    expect(frontIndex(-0.4, layoutFor(11))).toBe(0);
    expect(frontIndex(39.6, layoutFor(40))).toBe(0);
  });
  it('snap: nearest, throws, never an empty place of a partial ring', () => {
    const L = layoutFor(11);
    expect(snapRot(0.3, 0, L)).toBe(0);
    expect(snapRot(0.6, 0, L)).toBe(1);
    expect(snapRot(0.2, 10, L)).toBe(2);
    const P3 = layoutFor(3); // 3 works on 6 places
    expect(wrap(snapRot(3.2, 0, P3), 6)).toBe(2);
    expect(snapRot(-1.4, 0, P3)).toBe(0);
    expect(snapRot(39.7, 0, layoutFor(40))).toBe(40);
    expect(turnTarget(38, 1, layoutFor(40))).toBe(41);
  });
  it('scrubber and floor snap', () => {
    expect(scrubIndex(0, 40)).toBe(0);
    expect(scrubIndex(1, 40)).toBe(39);
    expect(scrubIndex(0.5, 41)).toBe(20);
    expect(scrubIndex(2, 5)).toBe(4);
    expect(snapFloor(0, -90, 0, 3)).toBe(1);
    expect(snapFloor(0, -20, -1, 3)).toBe(1);
    expect(snapFloor(2, -200, -2, 3)).toBe(2);
    expect(snapFloor(1, 80, 0, 3)).toBe(0);
    expect(snapFloor(1, 10, 0, 3)).toBe(1);
  });
});

import { mockRoom as mockRoom2, plazaOwnerKey, plazaRoom } from './mock';
import { ringsView } from './rings';
import { stageOf } from '@/lib/meadow/treeGrowth';
describe('a plaza user room holds exactly their works count (owner 12/19: the tree and the works inside agree)', () => {
  it('for every count 0..100 and ids with colons', () => {
    const now = Date.UTC(2026, 11, 19, 12);
    for (const id of ['mio', 'u:ナギ', 'who:3']) {
      for (let n = 0; n <= 100; n++) {
        const total = ringsView(mockRoom2(plazaOwnerKey(id, n), now), 'jupiter', now).total;
        expect(total).toBe(Math.min(88, n));
        expect(stageOf(total)).toBe(stageOf(n));
      }
      expect(plazaRoom(id, 30, now).works.map((w) => w.id)).toEqual(plazaRoom(id, 30, now).works.map((w) => w.id));
    }
  });
});
