import { beforeEach, describe, expect, it } from 'vitest';
import { applyAction, countsForOshi, inBluena, initialStatus, loadInbox, recordCollect, resetInbox, resolveWork, runRecords, sortable, toShowItem, type GekiRecord } from './inbox';

const rec = (id: string, run: string, price: number | null = null, t = 1): Parameters<typeof recordCollect>[0] => ({ workId: id, runId: run, friendId: 1, who: 3, authorName: 'ミオ', title: 't', image: '/a.webp', price, collectedAt: t });

describe('gekioshi inbox', () => {
  beforeEach(() => resetInbox());
  it('every record carries viaGekioshi = true (the ranking / oshi statistics flag) and the run id', () => {
    const r = recordCollect(rec('w1', 'runA'));
    expect(r.viaGekioshi).toBe(true);
    expect(r.runId).toBe('runA');
    expect(countsForOshi(r)).toBe(false);
    expect(countsForOshi({})).toBe(true); // a normal collect still counts
    expect(loadInbox().every((x) => x.viaGekioshi)).toBe(true);
  });
  it('works are recorded once per run, in collect order', () => {
    recordCollect(rec('w1', 'A', null, 1)); recordCollect(rec('w1', 'A', null, 2)); recordCollect(rec('w2', 'A', null, 3)); recordCollect(rec('w3', 'B', null, 4));
    expect(runRecords('A').map((r) => r.workId)).toEqual(['w1', 'w2']);
    expect(sortable(loadInbox(), 'A').map((r) => r.workId)).toEqual(['w1', 'w2']);
  });
  it('a for-sale (8 yen) work is pending: not in Bluena, never kept or bought by a tap; buy is explicit', () => {
    const r = recordCollect(rec('s1', 'A', 8));
    expect(r.status).toBe('pending');
    expect(initialStatus(8)).toBe('pending');
    expect(inBluena(r)).toBe(false);
    expect(applyAction(r, 'keep').status).toBe('pending'); // a tap does not buy
    expect(resolveWork('A', 's1', 'keep')?.status).toBe('pending');
    expect(resolveWork('A', 's1', 'buy')?.status).toBe('bought');
    expect(inBluena(runRecords('A')[0])).toBe(true);
  });
  it('a for-sale work can be dropped by a swipe and never enters Bluena', () => {
    recordCollect(rec('s1', 'A', 8));
    expect(resolveWork('A', 's1', 'drop')?.status).toBe('dropped');
    expect(inBluena(runRecords('A')[0])).toBe(false);
  });
  it('keep stays collected, drop discards; a normal work cannot be "bought"', () => {
    recordCollect(rec('a', 'A')); recordCollect(rec('b', 'A'));
    expect(resolveWork('A', 'a', 'keep')?.status).toBe('kept');
    expect(resolveWork('A', 'b', 'drop')?.status).toBe('dropped');
    expect(applyAction({ ...runRecords('A')[0], status: 'inbox' } as GekiRecord, 'buy').status).toBe('inbox');
    expect(sortable(loadInbox(), 'A')).toHaveLength(0); // all decided
  });
  it('the sorting shows exactly this run, as Showtime items (the for-sale one keeps its price)', () => {
    recordCollect(rec('x', 'A')); recordCollect(rec('y', 'A', 8)); recordCollect(rec('z', 'B'));
    const items = sortable(loadInbox(), 'A').map(toShowItem);
    expect(items.map((i) => i.id)).toEqual(['x', 'y']);
    expect(items[1].price).toBe(8);
  });
});
