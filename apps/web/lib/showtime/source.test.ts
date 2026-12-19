import { describe, expect, it } from 'vitest';
import { hasFresh, itemsFromPosts, poolsFor } from './source';
import { createShowQueue, HOUR_MS } from './queue';
import { jupiterMockPools, labTreeFlyers, SELF_ID } from './jupiterProvider';
import { pruneSeen } from './seen';

const NOW = 1_800_000_000_000;
const PUSHED = ['ramen', 'kpop', 'game', 'cat', 'music', 'anime', 'travel', 'sports'];
const pools = jupiterMockPools({ planet: 'jupiter', selfId: SELF_ID, now: NOW, pushed: PUSHED, treeFlyers: labTreeFlyers(PUSHED) });

describe('the Showtime source', () => {
  it('mix plays the three pools as before', () => {
    expect(poolsFor({ kind: 'mix' }, pools)).toBe(pools);
  });
  it('a tree seat plays ONLY its category, in one pool, without bumpers', () => {
    const p = poolsFor({ kind: 'tree', id: 't1', word: 'ラーメン', category: 'ramen' }, pools);
    expect(p.dachi).toHaveLength(0);
    expect(p.oshi).toHaveLength(0);
    expect(p.oshiTree.length).toBeGreaterThan(2);
    expect(p.oshiTree.every((i) => i.category === 'ramen')).toBe(true);
    const q = createShowQueue(p, { now: () => NOW, selfId: SELF_ID, seen: () => ({}), bumpers: false });
    expect(q.entries().every((e) => e.kind === 'item')).toBe(true);
    expect(q.current()?.kind).toBe('item');
  });
  it('only posts <= 88 h: a tree with only old posts is empty (the calm empty state, no sitting)', () => {
    const old = itemsFromPosts([{ id: 'a', title: 't', src: '/x.webp', createdAt: NOW - 100 * HOUR_MS, who: 1, name: 'n' }]);
    expect(hasFresh({ kind: 'tree', id: 'x', word: 'w', items: old }, pools, NOW, SELF_ID)).toBe(false);
    const fresh = itemsFromPosts([{ id: 'b', title: 't', src: '/x.webp', createdAt: NOW - 3 * HOUR_MS, who: 1, name: 'n' }]);
    expect(hasFresh({ kind: 'tree', id: 'x', word: 'w', items: [...old, ...fresh] }, pools, NOW, SELF_ID)).toBe(true);
    expect(hasFresh({ kind: 'tree', id: 'x', word: 'w', category: 'nothing' }, pools, NOW, SELF_ID)).toBe(false);
  });
  it('inbox is a typed hook (empty for now)', () => {
    expect(hasFresh({ kind: 'inbox' }, pools, NOW, SELF_ID)).toBe(false);
  });
  it('the seen memory lasts 7 days', () => {
    const m = pruneSeen({ a: NOW - 6 * 24 * HOUR_MS, b: NOW - 8 * 24 * HOUR_MS }, NOW);
    expect(Object.keys(m)).toEqual(['a']);
  });
});
