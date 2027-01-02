import { describe, expect, it, vi } from 'vitest';
import { bestAndRotating } from '@/lib/oshi/gallery';
import { createMyPlace } from './myPlace';
import { createPushed } from './pushed';
import { memoryKv } from './kv';
import { FRESH_MS, isFresh, oshi88, outsideOf, type PlazaWork } from './rules';

const H = 3600_000, NOW = 1_800_000_000_000;
type W = { key: string; at: number; likes?: number };
const read = (w: W): PlazaWork => ({ id: w.key, title: w.key, cover: '', postedAt: w.at, authorId: 'a', authorName: 'a', keeps: w.likes });
const w = (key: string, hours: number, likes?: number): W => ({ key, at: NOW - hours * H, likes });
const keys = (l: readonly W[]) => l.map((x) => x.key);
const place = (kv = memoryKv(), o: { owner?: boolean } = {}) => { const p = createMyPlace<W>({ planet: 'uranus', read, kv, now: () => NOW, ...o }); return p; };

describe('88 h', () => {
  it('87:59 floats, 88:00 is inside', () => { expect(isFresh(NOW - FRESH_MS + 1, NOW)).toBe(true); expect(isFresh(NOW - FRESH_MS, NOW)).toBe(false); });
  it('outside = the young ones, newest first', () => expect(keys(outsideOf([w('a', 50), w('b', 1), w('c', 88)], read, NOW))).toEqual(['b', 'a']));
});
describe('the 88 of a 推しの〜', () => {
  it('is bestAndRotating over the planet\'s own works, without fresh ones or doubles', () => {
    const list = Array.from({ length: 200 }, (_, i) => w(`w${i}`, 10 + i * 3, (i * 37) % 101)); const got = oshi88([...list, list[150]], read, NOW);
    const want = bestAndRotating(list.map((x) => ({ id: x.key, title: '', image: '', authorName: '', createdAt: x.at, keeps: x.likes! })), 88, NOW).map((x) => x.id);
    expect(got).toHaveLength(88); expect(keys(got)).toEqual(want); expect(got.every((x) => !isFresh(x.at, NOW))).toBe(true);
  });
});
describe('my place', () => {
  it('shows only works past 88 h, newest first, at most 88; the stage follows the count', () => {
    const p = place(); p.setWorks([w('young', 5), w('old', 200), w('mid', 90)]); expect(keys(p.works())).toEqual(['mid', 'old']); expect(p.stage()).toBe(1);
    p.setWorks(Array.from({ length: 100 }, (_, i) => w(`w${i}`, 100 + i))); expect(p.total()).toBe(88); expect(p.stage()).toBe(8);
  });
  it('the owner orders, pins, groups, names; it is stored per planet', () => {
    const kv = memoryKv(), all = [w('a', 100), w('b', 110), w('c', 120)]; const p = place(kv); p.setWorks(all);
    expect(p.step('c', -1)).toBe(true); expect(keys(p.works())).toEqual(['a', 'c', 'b']); expect(p.step('a', -1)).toBe(false);
    p.togglePin('b'); expect(keys(p.works())).toEqual(['b', 'a', 'c']); expect(p.isPinned('b')).toBe(true);
    expect(p.place('c', 'new')).toBe(true); const g = p.groups()[1]; p.rename(g.id, 'たからもの'); expect(p.groups().map((x) => [x.name, keys(x.works)])).toEqual([['', ['b', 'a']], ['たからもの', ['c']]]);
    const again = place(kv); again.setWorks([...all, w('new', 89)]); expect(again.groups().map((x) => keys(x.works))).toEqual([['b', 'new', 'a'], ['c']]);
    const other = createMyPlace<W>({ planet: 'mars', read, kv, now: () => NOW }); other.setWorks(all); expect(other.groups()).toHaveLength(1);
  });
  it('月へもどす takes it out and one undo brings it back to its place; nothing is deleted', () => {
    const onMoon = vi.fn(), p = createMyPlace<W>({ planet: 'uranus', read, kv: memoryKv(), now: () => NOW, onMoon }); p.setWorks([w('a', 100), w('b', 110), w('c', 120)]); p.step('c', -1); p.togglePin('b');
    const before = keys(p.works()); expect(p.toMoon('b')).toBe(true); expect(keys(p.works())).toEqual(['a', 'c']); expect(onMoon).toHaveBeenCalledWith('b'); expect(p.undo()).toBe(true); expect(keys(p.works())).toEqual(before); expect(p.isPinned('b')).toBe(true); expect(p.undo()).toBe(false);
  });
  it('a change while part of the list is missing keeps what was arranged for the missing works', () => {
    const kv = memoryKv(), p = place(kv); p.setWorks([w('a', 100), w('b', 110), w('c', 120)]); p.place('c', 'new'); p.togglePin('b'); p.setWorks([w('a', 100)]); p.togglePin('a');
    const q = place(kv); q.setWorks([w('a', 100), w('b', 110), w('c', 120)]); expect(q.groups().map((x) => keys(x.works))).toEqual([['a', 'b'], ['c']]); expect(q.isPinned('b')).toBe(true);
  });
  it('a guest can change nothing', () => {
    const kv = memoryKv(), p = place(kv, { owner: false }); p.setWorks([w('a', 100), w('b', 110)]); expect([p.step('b', -1), p.togglePin('a'), p.toMoon('a'), p.place('a', 'new'), p.undo()]).toEqual([false, false, false, false, false]); expect(keys(p.works())).toEqual(['a', 'b']); expect(kv.getItem('obolo.plaza.place.v1.uranus')).toBeNull();
  });
  it('moving in: what passed 88 h since the last visit, once', () => {
    const p = place(); p.setWorks([w('a', 89), w('b', 95), w('c', 300), w('d', 10)]); expect(keys(p.arrivals().show)).toEqual(['b', 'a']); expect(p.arrivals().show).toEqual([]);
  });
});
describe('推す', () => {
  it('at most 8, stored, off again', () => { const kv = memoryKv(), p = createPushed('mars', { kv }); for (let i = 0; i < 8; i++) expect(p.toggle(`g${i}`)).toBe(true); expect(p.toggle('g8')).toBe(false); p.toggle('g0'); expect(p.toggle('g8')).toBe(true); expect(createPushed('mars', { kv }).list()).toHaveLength(8); });
  it('the server\'s answer wins; an old answer never beats a newer tap', async () => {
    let giveGet: (v: string[]) => void = () => undefined; const remote = { get: () => new Promise<string[]>((r) => { giveGet = r; }), put: async (ids: string[]) => ids }; const p = createPushed('saturn', { kv: memoryKv(), remote }); p.toggle('pet'); giveGet(['food']); await new Promise((r) => setTimeout(r, 5)); expect(p.list()).toEqual(['pet']);
  });
});
