import { describe, expect, it } from 'vitest';
import { dayLabel, groupByDay, mockThreads, railReducer, threadTitle, type RailState } from './threads';
import { blobPath, tailGeometry, tailPathTo } from '../moonchat/bubble';

const NOW = new Date(2026, 11, 21, 12, 0).getTime();
describe('grouping', () => {
  it('groups by day, newest first, with きょう / きのう / M/D', () => {
    const g = groupByDay(mockThreads(NOW), NOW);
    expect(g.map((x) => x.label)).toEqual(['きょう', 'きのう', '12/18', '12/16']);
    expect(g[0].threads.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(g.flatMap((x) => x.threads).length).toBe(6);
  });
  it('labels', () => { expect(dayLabel(NOW, NOW)).toBe('きょう'); expect(dayLabel(NOW - 86_400_000, NOW)).toBe('きのう'); });
  it('titles', () => { expect(threadTitle({ ...mockThreads(NOW)[0], title: '' })).toContain('うみ'); });
});
describe('switching', () => {
  const base = (): RailState => ({ current: 't1', drawer: true, wipe: 0, threads: mockThreads(NOW) });
  it('select switches, closes the drawer, clears unread, restarts the wipe', () => {
    const s = railReducer({ ...base(), current: 't2' }, { t: 'select', id: 't1' });
    expect(s.current).toBe('t1'); expect(s.drawer).toBe(false); expect(s.wipe).toBe(1); expect(s.threads.find((t) => t.id === 't1')?.unread).toBe(false);
  });
  it('re-selecting the open one only closes the drawer', () => {
    const s = railReducer(base(), { t: 'select', id: 't1' });
    expect(s.drawer).toBe(false); expect(s.wipe).toBe(0);
  });
  it('unknown ids are ignored; new puts a thread first', () => {
    expect(railReducer(base(), { t: 'select', id: 'zz' })).toEqual(base());
    const n = railReducer(base(), { t: 'new', id: 'n1', at: NOW });
    expect(n.threads[0].id).toBe('n1'); expect(n.current).toBe('n1'); expect(n.wipe).toBe(1);
  });
  it('new conversations get distinct titles', () => {
    let s = base();
    for (let i = 0; i < 3; i++) s = railReducer(s, { t: 'new', id: `n${i}`, at: NOW + i });
    const titles = s.threads.map((t) => t.title);
    expect(new Set(titles).size).toBe(titles.length);
    expect(titles.slice(0, 3)).toEqual(['おはなし 3', 'おはなし 2', 'おはなし 1']);
  });
  it('drawer toggles', () => { expect(railReducer({ ...base(), drawer: false }, { t: 'drawer', open: true }).drawer).toBe(true); });
});
describe('bubble geometry', () => {
  it('tail leaves the side nearest the tip', () => {
    expect(tailGeometry(400, 200, { x: 200, y: 300 }).side).toBe('bottom');
    expect(tailGeometry(400, 200, { x: -80, y: 100 }).side).toBe('left');
    expect(tailGeometry(400, 200, { x: 200, y: -60 }).side).toBe('top');
    expect(tailGeometry(400, 200, { x: 500, y: 100 }).side).toBe('right');
  });
  it('the foot stays clear of the corners', () => {
    const g = tailGeometry(400, 200, { x: 5, y: 300 });
    expect(g.from.x).toBeGreaterThanOrEqual(30);
  });
  it('paths are closed', () => { expect(tailPathTo({ x: 0, y: 0 }, { x: 0, y: 50 }, 30).endsWith('Z')).toBe(true); expect(blobPath(200, 100).endsWith('Z')).toBe(true); });
});
