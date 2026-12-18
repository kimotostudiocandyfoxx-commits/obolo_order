import { describe, expect, it } from 'vitest';
import { buildRound, createShowQueue, eligible, mixSources, orderSource, HOUR_MS, type QueueEntry, type SeenMap } from './queue';
import { jupiterMockPools, jupiterMockProvider, labTreeFlyers, SELF_ID } from './jupiterProvider';
import type { ShowItem, ShowPools, ShowSource } from './types';

const NOW = 1_800_000_000_000;
const mk = (source: ShowSource, n: number, hAgo = (i: number) => i + 1, author = (i: number) => `${source}-a${i}`): ShowItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${source}-${i}`, authorId: author(i), authorName: `n${i}`, title: 't', image: '/x.webp', createdAt: NOW - hAgo(i) * HOUR_MS, kind: 'art', source }));
const seq = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const items = (q: readonly QueueEntry[]) => q.filter((e): e is Extract<QueueEntry, { kind: 'item' }> => e.kind === 'item');

describe('eligible', () => {
  it('keeps only posts younger than 88 h and never the viewer\'s own', () => {
    const pools: ShowPools = { dachi: [...mk('dachi', 3, (i) => [1, 87.9, 88][i]), ...mk('dachi', 1, () => 1, () => SELF_ID).map((x) => ({ ...x, id: 'mine' }))], oshi: [], oshiTree: [] };
    const e = eligible(pools, NOW, SELF_ID);
    expect(e.dachi.map((x) => x.id)).toEqual(['dachi-0', 'dachi-1']);
  });
  it('dedupes across sources: the earlier source keeps the post', () => {
    const a = mk('dachi', 2);
    const pools: ShowPools = { dachi: a, oshi: [{ ...a[1], source: 'oshi' }, ...mk('oshi', 1)], oshiTree: [{ ...a[0], source: 'oshiTree' }] };
    const e = eligible(pools, NOW, SELF_ID);
    expect(e.dachi).toHaveLength(2);
    expect(e.oshi.map((x) => x.id)).toEqual(['oshi-0']);
    expect(e.oshiTree).toHaveLength(0);
  });
  it('drops posts from the future (clock skew > 5 min)', () => {
    const p = mk('oshi', 1, () => -1);
    expect(eligible({ oshi: p }, NOW, SELF_ID).oshi).toHaveLength(0);
  });
});

describe('order and mix', () => {
  it('unseen first, newest first; then seen, least recently seen first (round 0)', () => {
    const it0 = mk('dachi', 4, (i) => [5, 1, 3, 2][i]);
    const seen: SeenMap = { 'dachi-1': 200, 'dachi-3': 100 };
    expect(orderSource(it0, seen, 0, seq()).map((x) => x.id)).toEqual(['dachi-2', 'dachi-0', 'dachi-3', 'dachi-1']);
  });
  it('mixes 3 dachi : 1 oshi : 1 oshi-tree while dachi lasts, then the next source leads', () => {
    const m = mixSources({ dachi: mk('dachi', 6), oshi: mk('oshi', 4), oshiTree: mk('oshiTree', 5) });
    expect(m.map((e) => e.item.source[0] + (e.item.source === 'oshiTree' ? 'T' : ''))).toEqual([
      'd', 'd', 'd', 'o', 'oT', 'd', 'd', 'd',
      // dachi is out: oshi leads (3), with 1 tree post
      'o', 'o', 'o', 'oT',
      // the last tree posts
      'oT', 'oT', 'oT',
    ]);
    expect(m.length).toBe(15);
  });
  it('a custom ratio', () => {
    const m = mixSources({ dachi: mk('dachi', 2), oshi: mk('oshi', 2), oshiTree: [] }, { primary: 1, minor: 1 });
    expect(m.map((e) => e.item.id)).toEqual(['dachi-0', 'oshi-0', 'dachi-1', 'oshi-1']);
  });
});

describe('rounds and bumpers', () => {
  it('a bumper at each change of the leading source', () => {
    const r = buildRound({ dachi: mk('dachi', 3), oshi: mk('oshi', 2), oshiTree: mk('oshiTree', 2) }, { seen: {}, round: 0, rand: seq() });
    const b = r.filter((e) => e.kind === 'bumper').map((e) => (e.kind === 'bumper' ? e.text : ''));
    expect(b).toEqual(['ダチの投稿', 'ここから推しの投稿', 'ここから推しの木の投稿']);
    expect(r[0].kind).toBe('bumper');
  });
  it('no dachi: falls through to oshi with a gentle note', () => {
    const r = buildRound({ dachi: [], oshi: mk('oshi', 2), oshiTree: [] }, { seen: {}, round: 0, rand: seq() });
    expect(r[0]).toMatchObject({ kind: 'bumper', bumper: 'skip', source: 'oshi' });
  });
  it('nothing at all: an empty round (the empty state)', () => {
    expect(buildRound({ dachi: [], oshi: [], oshiTree: [] }, { seen: {}, round: 0, rand: seq() })).toEqual([]);
  });
});

describe('the endless queue', () => {
  const src = { dachi: mk('dachi', 4), oshi: mk('oshi', 2), oshiTree: mk('oshiTree', 3) };
  it('plays every post once per round, then reshuffles (never repeating the last post first)', () => {
    const seen: SeenMap = {};
    const q = createShowQueue(src, { now: () => NOW, selfId: SELF_ID, seen: () => seen, rand: seq(3) });
    expect(q.size()).toBe(9);
    const played: string[] = [];
    let e = q.current();
    for (let k = 0; k < 40 && played.length < 27; k++) {
      if (e?.kind === 'item') (played.push(e.item.id), (seen[e.item.id] = k));
      e = q.next();
    }
    const r1 = played.slice(0, 9), r2 = played.slice(9, 18), r3 = played.slice(18, 27);
    for (const r of [r1, r2, r3]) expect(new Set(r).size).toBe(9);
    expect(r2[0]).not.toBe(r1[8]);
    expect(r3[0]).not.toBe(r2[8]);
    expect(r2.join()).not.toBe(r1.join());
    // the second round opens with the 'again' bumper
    expect(q.entries().filter((x) => x.kind === 'bumper' && x.bumper === 'again').length).toBeGreaterThanOrEqual(2);
  });
  it('unseen posts (from earlier sessions) come first', () => {
    const seen: SeenMap = { 'dachi-0': 5, 'dachi-1': 6 };
    const q = createShowQueue(src, { now: () => NOW, selfId: SELF_ID, seen: () => seen, rand: seq() });
    const first = items(q.entries()).filter((e) => e.item.source === 'dachi').map((e) => e.item.id);
    expect(first).toEqual(['dachi-2', 'dachi-3', 'dachi-0', 'dachi-1']);
  });
  it('prev goes back over posts only; next past the end appends a round', () => {
    const q = createShowQueue(src, { now: () => NOW, selfId: SELF_ID, seen: () => ({}), rand: seq() });
    expect(q.current()?.kind).toBe('bumper');
    q.next();
    const a = q.current();
    q.next();
    expect(q.prev()).toBe(a);
    expect(q.prev()).toBe(a); // nothing before the first post
    const n0 = q.entries().length;
    for (let k = 0; k < n0 + 2; k++) q.next();
    expect(q.entries().length).toBeGreaterThan(n0);
  });
  it('the 88 h window is read again each round (a post that ages out leaves)', () => {
    let now = NOW;
    const q = createShowQueue({ dachi: mk('dachi', 2, (i) => [1, 87][i]) }, { now: () => now, selfId: SELF_ID, seen: () => ({}), rand: seq() });
    expect(q.size()).toBe(2);
    now += 2 * HOUR_MS;
    for (let k = 0; k < 6; k++) q.next();
    expect(q.size()).toBe(1);
  });
  it('empty: no posts, current is null', () => {
    const q = createShowQueue({}, { now: () => NOW, selfId: SELF_ID, seen: () => ({}) });
    expect(q.size()).toBe(0);
    expect(q.current()).toBeNull();
    expect(q.next()).toBeNull();
  });
});

describe('the Jupiter mock provider', () => {
  const ctx = { planet: 'jupiter', selfId: SELF_ID, now: NOW, pushed: ['ramen', 'kpop', 'game', 'cat', 'music', 'anime', 'travel', 'sports'], treeFlyers: labTreeFlyers(['ramen', 'kpop', 'game', 'cat', 'music', 'anime', 'travel', 'sports']) };
  it('implements the ContentProvider interface with the three pools', async () => {
    expect(jupiterMockProvider.planet).toBe('jupiter');
    const p = await jupiterMockProvider.load(ctx);
    expect(Object.keys(p).sort()).toEqual(['dachi', 'oshi', 'oshiTree']);
    for (const s of ['dachi', 'oshi', 'oshiTree'] as const) for (const it of p[s]) {
      expect(it.source).toBe(s);
      expect(it.kind).toBe('art');
      expect(it.image).toMatch(/^\/planets\/cast\/\w+\/art\.webp$/);
      expect(it.authorName.length).toBeGreaterThan(0);
    }
    expect(p.oshiTree).toHaveLength(24);
  });
  it('carries old and own posts that the queue then removes', () => {
    const p = jupiterMockPools(ctx);
    expect(p.dachi.some((x) => x.authorId === SELF_ID)).toBe(true);
    expect(p.dachi.some((x) => NOW - x.createdAt >= 88 * HOUR_MS)).toBe(true);
    const e = eligible(p, NOW, SELF_ID);
    expect(e.dachi.some((x) => x.authorId === SELF_ID)).toBe(false);
    expect([...e.dachi, ...e.oshi, ...e.oshiTree].every((x) => NOW - x.createdAt < 88 * HOUR_MS)).toBe(true);
    expect(e.dachi.length).toBeGreaterThan(10);
    expect(e.oshi.length).toBe(16);
  });
  it('ミオ and ソラ carry their garden key', () => {
    const p = jupiterMockPools(ctx);
    expect(p.dachi.find((x) => x.authorName === 'ミオ')?.gardenKey).toBe('friend1');
    expect(p.dachi.find((x) => x.authorName === 'ハル')?.gardenKey).toBeUndefined();
  });
  it('a ctx.dachi list replaces the default friends', () => {
    const p = jupiterMockPools({ ...ctx, dachi: [{ id: 'x', name: 'エマ', seed: 9 }] });
    expect(new Set(p.dachi.filter((x) => x.authorId !== SELF_ID).map((x) => x.authorName))).toEqual(new Set(['エマ']));
  });
});
