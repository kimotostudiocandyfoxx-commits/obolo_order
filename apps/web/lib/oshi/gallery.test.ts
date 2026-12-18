import { describe, expect, it } from 'vitest';
import { GALLERY_MAX, HOUR, byKeeps, freshOf, galleryOf, isLongExit, startFloor, tiersOf, type OshiPost, type Selector } from './gallery';
import { mockTreePosts, treeInfo } from './mock';

const NOW = 1_800_000_000_000;
const p = (id: string, keeps: number, hAgo = 200): OshiPost => ({ id, title: id, image: `/${id}.webp`, authorName: 'x', createdAt: NOW - hAgo * HOUR, keeps });

describe('the 88 (most kept to Bluena)', () => {
  it('most kept first, ties by recency, then id; at most 88', () => {
    const list = [p('a', 5), p('b', 9), p('c', 5, 100), p('d', 0), p('e', 5, 100)];
    expect(byKeeps(list, 88, NOW).map((x) => x.id)).toEqual(['b', 'c', 'e', 'a', 'd']);
    expect(byKeeps(mockTreePosts('ramen', NOW), 88, NOW)).toHaveLength(GALLERY_MAX);
  });
  it('the selector is pluggable', () => {
    const newest: Selector = (posts, n) => posts.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, n);
    const t = galleryOf([p('old', 99, 900), p('new', 1, 100)], NOW, newest);
    expect(t[0].posts.map((x) => x.id)).toEqual(['new', 'old']);
  });
});

describe('floors by popularity', () => {
  it('ranks 1-11 on the top floor; the entrance floor holds the lowest ranks', () => {
    const best = Array.from({ length: 88 }, (_, i) => p(`r${i + 1}`, 1000 - i));
    const t = tiersOf(best);
    expect(t).toHaveLength(8);
    expect(t[7]).toMatchObject({ floor: 7, from: 1, to: 11, name: '1〜11位' });
    expect(t[7].posts[0].id).toBe('r1');
    expect(t[0]).toMatchObject({ floor: 0, from: 78, to: 88 });
    expect(startFloor(t)).toBe(7);
  });
  it('a small tree: fewer floors, a short top floor is never empty', () => {
    const t = tiersOf([p('a', 3), p('b', 2), p('c', 1)]);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ floor: 0, from: 1, to: 3, name: '1〜3位' });
    expect(tiersOf([p('a', 1)])[0].name).toBe('1位');
    expect(tiersOf([])).toEqual([]);
    expect(startFloor([])).toBe(0);
    const t2 = tiersOf(Array.from({ length: 15 }, (_, i) => p(`r${i}`, 99 - i)));
    expect(t2.map((x) => x.posts.length)).toEqual([4, 11]);
  });
});

describe('leaving', () => {
  it('a long upward pull (half the screen) leaves from any floor', () => {
    expect(isLongExit(-430, 844)).toBe(true);
    expect(isLongExit(-300, 844)).toBe(false);
    expect(isLongExit(500, 844)).toBe(false);
  });
});

describe('butterflies and the mock', () => {
  it('fresh = younger than 88 h, newest first, a few', () => {
    const list = [p('a', 0, 87), p('b', 0, 1), p('c', 0, 88), p('d', 0, 30)];
    expect(freshOf(list, NOW).map((x) => x.id)).toEqual(['b', 'd', 'a']);
    expect(freshOf(mockTreePosts('kpop', NOW), NOW).length).toBeGreaterThan(3);
  });
  it('the mock is deterministic per tree and the tree info falls back', () => {
    expect(mockTreePosts('ramen', NOW)[5]).toEqual(mockTreePosts('ramen', NOW)[5]);
    expect(mockTreePosts('ramen', NOW)[5].image).not.toBe(mockTreePosts('kpop', NOW)[5].image);
    expect(treeInfo('ramen').word).toBe('ラーメン');
    expect(treeInfo('zz')).toEqual({ word: 'zz', crown: '#8fbf6a' });
  });
});
